const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { spawnSync } = require("node:child_process");

const isAffirmativeAnswer = (answer) => {
  return /^(y|yes|j|ja)$/i.test(String(answer || "").trim());
};

const createAbortError = (message) => {
  const error = new Error(message);
  error.code = "ABORTED";
  return error;
};

const defaultPrompt = (question) => {
  if (!process.stdin.isTTY) {
    return Promise.resolve("");
  }

  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
};

const runGit = (rootDir, args, stdio = ["ignore", "pipe", "pipe"]) => {
  return spawnSync("git", args, {
    cwd: rootDir,
    encoding: "utf8",
    stdio,
  });
};

const parseBumpType = (answer) => {
  const normalized = String(answer || "")
    .trim()
    .toLowerCase();
  if (
    normalized === "major" ||
    normalized === "minor" ||
    normalized === "patch"
  ) {
    return normalized;
  }
  return null;
};

const bumpSemver = (version, bumpType) => {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version || "").trim());
  if (!match) {
    throw new Error(
      `Cannot bump version "${version}": expected MAJOR.MINOR.PATCH format.`,
    );
  }

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  if (bumpType === "major") {
    return `${major + 1}.0.0`;
  }
  if (bumpType === "minor") {
    return `${major}.${minor + 1}.0`;
  }
  if (bumpType === "patch") {
    return `${major}.${minor}.${patch + 1}`;
  }

  throw new Error(
    `Invalid bump type "${bumpType}": expected "major", "minor", or "patch".`,
  );
};

const validateTagRefFormat = (rootDir, tag) => {
  const refCheck = runGit(rootDir, ["check-ref-format", `refs/tags/${tag}`]);
  if (refCheck.error || refCheck.status !== 0) {
    throw new Error(
      `Version "${tag}" in extension/manifest.json is not a valid git tag name.`,
    );
  }
};

const readReleaseVersion = (rootDir) => {
  const manifestPath = path.join(rootDir, "extension", "manifest.json");
  let rawManifest;
  try {
    rawManifest = fs.readFileSync(manifestPath, "utf8");
  } catch (error) {
    throw new Error(
      `Failed to read ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let manifest;
  try {
    manifest = JSON.parse(rawManifest);
  } catch (error) {
    throw new Error(
      `Failed to parse ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const version =
    typeof manifest?.version === "string" ? manifest.version.trim() : "";
  if (!version) {
    throw new Error('Missing or invalid "version" in extension/manifest.json.');
  }

  validateTagRefFormat(rootDir, version);

  return version;
};

const writeManifestVersion = (rootDir, nextVersion) => {
  const manifestPath = path.join(rootDir, "extension", "manifest.json");
  const rawManifest = fs.readFileSync(manifestPath, "utf8");
  const versionPattern = /("version"\s*:\s*")([^"]*)(")/;

  if (!versionPattern.test(rawManifest)) {
    throw new Error(
      `Could not locate "version" field in ${manifestPath} to update.`,
    );
  }

  const updatedManifest = rawManifest.replace(
    versionPattern,
    `$1${nextVersion}$3`,
  );

  let parsed;
  try {
    parsed = JSON.parse(updatedManifest);
  } catch (error) {
    throw new Error(
      `Updated ${manifestPath} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (parsed?.version !== nextVersion) {
    throw new Error(
      `Failed to verify updated version "${nextVersion}" in ${manifestPath}.`,
    );
  }

  fs.writeFileSync(manifestPath, updatedManifest, "utf8");
};

const assertInsideGitWorkTree = (rootDir) => {
  const result = runGit(rootDir, ["rev-parse", "--is-inside-work-tree"]);
  if (result.error || result.status !== 0 || result.stdout.trim() !== "true") {
    throw new Error(`Not inside a git work tree: ${rootDir}`);
  }
};

const getRemoteUrl = (rootDir, remote) => {
  const result = runGit(rootDir, ["remote", "get-url", remote]);
  if (result.error || result.status !== 0) {
    return null;
  }
  const url = (result.stdout || "").trim();
  return url || null;
};

const getShortCommit = (rootDir, ref) => {
  const result = runGit(rootDir, ["rev-parse", "--short", ref]);
  if (result.error || result.status !== 0) {
    return null;
  }
  const sha = (result.stdout || "").trim();
  return sha || null;
};

const assertTagNotPushedToRemotes = (rootDir, tag, stdout) => {
  const remotesResult = runGit(rootDir, ["remote"]);
  if (remotesResult.error || remotesResult.status !== 0) {
    throw new Error(
      `Failed to list git remotes: ${(remotesResult.stderr || "").trim() || remotesResult.error?.message || "unknown error"}`,
    );
  }

  const remotes = remotesResult.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (remotes.length === 0) {
    stdout.write("No git remotes configured; skipping remote tag check.\n");
    return [];
  }

  const expectedRef = `refs/tags/${tag}`;
  for (const remote of remotes) {
    const remoteUrl = getRemoteUrl(rootDir, remote);
    const remoteLabel = remoteUrl
      ? `"${remote}" (${remoteUrl})`
      : `"${remote}"`;
    stdout.write(
      `Checking remote ${remoteLabel} for existing tag "${tag}" (read-only via git ls-remote — you may be prompted for your SSH passphrase/credentials)...\n`,
    );

    const lsRemote = runGit(
      rootDir,
      ["ls-remote", "--tags", "--refs", remote, expectedRef],
      ["inherit", "pipe", "inherit"],
    );

    if (lsRemote.error || lsRemote.status !== 0) {
      throw new Error(
        `Failed to check remote "${remote}" for tag "${tag}". Aborting release to avoid overwriting a pushed tag.`,
      );
    }

    const lines = (lsRemote.stdout || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const found = lines.some((line) => {
      const parts = line.split(/\s+/);
      return parts[1] === expectedRef;
    });

    if (found) {
      throw new Error(
        `Git tag "${tag}" is already pushed to remote "${remote}". Bump the version in extension/manifest.json before releasing.`,
      );
    }

    stdout.write(
      `Remote check passed: tag "${tag}" is not pushed to "${remote}".\n`,
    );
  }

  return remotes;
};

const hasLocalTag = (rootDir, tag) => {
  const result = runGit(rootDir, [
    "show-ref",
    "--verify",
    "--quiet",
    `refs/tags/${tag}`,
  ]);

  if (result.error) {
    throw new Error(
      `Failed to check local git tag "${tag}": ${result.error.message}`,
    );
  }

  if (result.status === 0) {
    return true;
  }

  if (result.status === 1) {
    return false;
  }

  throw new Error(
    `Unexpected exit code ${result.status} while checking local git tag "${tag}".`,
  );
};

const defaultRunBuild = ({ rootDir }) => {
  const result = spawnSync("pnpm", ["run", "build"], {
    cwd: rootDir,
    stdio: "inherit",
  });

  if (result.error || result.status !== 0) {
    throw new Error(
      `Build failed: ${result.error ? result.error.message : `exit code ${result.status}`}`,
    );
  }
};

const defaultRunZip = ({ rootDir, zipFileName, stdout = process.stdout }) => {
  const zipPath = path.join(rootDir, zipFileName);
  if (fs.existsSync(zipPath)) {
    stdout.write(`Replacing existing archive "${zipFileName}"...\n`);
  }
  fs.rmSync(zipPath, { force: true });

  const result = spawnSync("zip", ["-r", zipFileName, "dist"], {
    cwd: rootDir,
    stdio: "inherit",
  });

  if (result.error || result.status !== 0) {
    throw new Error(
      `Creating zip archive "${zipFileName}" failed: ${result.error ? result.error.message : `exit code ${result.status}`}`,
    );
  }
};

const buildArchiveFileName = (tag) => {
  if (/[\\/]/.test(tag)) {
    throw new Error(
      `Version "${tag}" contains path separators and cannot be used in the archive filename.`,
    );
  }
  return `dist-${tag}.zip`;
};

const runRelease = async (options = {}) => {
  const rootDir = options.rootDir ?? path.resolve(__dirname, "..");
  const stdout = options.stdout ?? process.stdout;
  const prompt = options.prompt ?? defaultPrompt;
  const runBuild = options.runBuild ?? defaultRunBuild;
  const runZip = options.runZip ?? defaultRunZip;

  // 1. Read & validate current version from extension/manifest.json
  const currentVersion = readReleaseVersion(rootDir);

  // 2. Verify git repository
  assertInsideGitWorkTree(rootDir);

  // 3. Optionally bump version (major / minor / patch) before checking target tag
  let tag = currentVersion;
  let versionBumped = false;
  const bumpAnswer = await prompt(
    `Current version in extension/manifest.json is "${currentVersion}". Bump version? [y/N] `,
  );
  if (isAffirmativeAnswer(bumpAnswer)) {
    const majorPreview = bumpSemver(currentVersion, "major");
    const minorPreview = bumpSemver(currentVersion, "minor");
    const patchPreview = bumpSemver(currentVersion, "patch");
    const typeAnswer = await prompt(
      `Which version part to bump? [major (${majorPreview}) / minor (${minorPreview}) / patch (${patchPreview})]: `,
    );
    const bumpType = parseBumpType(typeAnswer);
    if (!bumpType) {
      throw createAbortError(
        'Release aborted: expected "major", "minor", or "patch".',
      );
    }
    tag = bumpSemver(currentVersion, bumpType);
    validateTagRefFormat(rootDir, tag);
    versionBumped = true;
    stdout.write(`Selected ${bumpType} bump: ${currentVersion} -> ${tag}\n`);
  } else {
    stdout.write(`Keeping current version: ${tag}\n`);
  }

  const zipFileName = options.zipFileName ?? buildArchiveFileName(tag);
  stdout.write(`Preparing release ${tag} (archive: ${zipFileName})\n`);

  // 4. Check remotes first so pushed tags abort immediately before modifying manifest/build/zip
  const remotes = assertTagNotPushedToRemotes(rootDir, tag, stdout);

  // 5. Check local tag and prompt if it already exists (confirmed unpushed)
  let overwriteTag = false;
  if (hasLocalTag(rootDir, tag)) {
    const existingShortCommit = getShortCommit(rootDir, `refs/tags/${tag}`);
    const commitSuffix = existingShortCommit
      ? ` at ${existingShortCommit}`
      : "";
    const answer = await prompt(
      `Local git tag "${tag}" already exists${commitSuffix} (not pushed to remote). Overwrite it with HEAD? [y/N] `,
    );
    if (!isAffirmativeAnswer(answer)) {
      throw createAbortError(
        `Release aborted: local tag "${tag}" was not overwritten.`,
      );
    }
    overwriteTag = true;
    stdout.write(
      `Confirmed: local tag "${tag}" will be overwritten after build and packaging succeed.\n`,
    );
  } else {
    stdout.write(
      `Local check passed: tag "${tag}" does not exist locally yet.\n`,
    );
  }

  // 6. Write bumped version to extension/manifest.json only after tag checks succeed (no auto-commit)
  if (versionBumped) {
    writeManifestVersion(rootDir, tag);
    stdout.write(
      `Updated extension/manifest.json version: ${currentVersion} -> ${tag}\n`,
    );
  }

  // 7. Build
  stdout.write("Building extension (pnpm run build)...\n");
  await runBuild({ rootDir, tag, stdout });
  stdout.write("Build succeeded.\n");

  // 8. Zip
  stdout.write(`Creating release archive "${zipFileName}" from dist/...\n`);
  await runZip({ rootDir, zipFileName, tag, stdout });
  stdout.write(`Archive created: ${zipFileName}\n`);

  // 9. Create / update git tag after build & zip succeed
  const tagArgs = overwriteTag ? ["tag", "-f", tag] : ["tag", tag];
  const tagResult = runGit(rootDir, tagArgs);
  if (tagResult.error || tagResult.status !== 0) {
    throw new Error(
      `Failed to ${overwriteTag ? "update" : "create"} git tag "${tag}": ${(tagResult.stderr || "").trim() || tagResult.error?.message || `exit code ${tagResult.status}`}`,
    );
  }

  // 10. Print result
  const taggedCommit = getShortCommit(rootDir, "HEAD");
  stdout.write(
    `${overwriteTag ? "Updated" : "Created"} git tag: ${tag}${taggedCommit ? ` (${taggedCommit})` : ""}\n`,
  );
  stdout.write(`Release archive: ${zipFileName}\n`);
  if (versionBumped) {
    stdout.write(
      `Note: extension/manifest.json was updated to ${tag} (not committed automatically).\n`,
    );
  }
  if (remotes.length > 0) {
    const pushRemote = remotes.includes("origin") ? "origin" : remotes[0];
    stdout.write(
      `Note: tag "${tag}" has not been pushed yet. Run "git push ${pushRemote} ${tag}" when ready.\n`,
    );
  }
  stdout.write(
    `Next step: upload "${zipFileName}" in the Chrome Web Store Developer Dashboard: https://chrome.google.com/webstore/devconsole\n`,
  );

  return {
    tag,
    zipFileName,
    overwritten: overwriteTag,
    versionBumped,
    previousVersion: currentVersion,
  };
};

if (require.main === module) {
  runRelease().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  runRelease,
  isAffirmativeAnswer,
  buildArchiveFileName,
  parseBumpType,
  bumpSemver,
  writeManifestVersion,
};
