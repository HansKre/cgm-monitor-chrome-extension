const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Writable } = require("node:stream");
const { spawnSync } = require("node:child_process");

const {
  runRelease,
  isAffirmativeAnswer,
  buildArchiveFileName,
} = require("../scripts/release.js");

const execOk = (cmd, args, cwd) => {
  const result = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  if (result.error || result.status !== 0) {
    throw new Error(
      `Command failed: ${cmd} ${args.join(" ")}\nstdout: ${result.stdout}\nstderr: ${result.stderr}\nerror: ${result.error?.message || ""}`,
    );
  }
  return result.stdout.trim();
};

const createOutputBuffer = () => {
  let text = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      text += chunk.toString("utf8");
      callback();
    },
  });
  return {
    stream,
    getText: () => text,
  };
};

const writeManifest = (repoDir, version) => {
  const manifestDir = path.join(repoDir, "extension");
  fs.mkdirSync(manifestDir, { recursive: true });
  fs.writeFileSync(
    path.join(manifestDir, "manifest.json"),
    JSON.stringify({ name: "Test Extension", version }, null, 2),
    "utf8",
  );
};

const setupTempRepo = (version = "1.4.0") => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cgm-release-test-"));
  const remoteDir = path.join(tmpDir, "origin.git");
  const repoDir = path.join(tmpDir, "repo");

  fs.mkdirSync(remoteDir, { recursive: true });
  fs.mkdirSync(repoDir, { recursive: true });

  execOk("git", ["init", "--bare", remoteDir], tmpDir);
  execOk("git", ["init", "-b", "main", repoDir], tmpDir);
  execOk("git", ["config", "user.name", "Test User"], repoDir);
  execOk("git", ["config", "user.email", "test@example.com"], repoDir);
  execOk("git", ["remote", "add", "origin", remoteDir], repoDir);

  writeManifest(repoDir, version);
  execOk("git", ["add", "."], repoDir);
  execOk("git", ["commit", "-m", "Initial commit"], repoDir);
  execOk("git", ["push", "-u", "origin", "main"], repoDir);

  return {
    tmpDir,
    remoteDir,
    repoDir,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
};

test("isAffirmativeAnswer accepts English and German yes variants", () => {
  for (const val of ["y", "Y", "yes", "YES", "j", "J", "ja", "Ja", " y "]) {
    assert.equal(isAffirmativeAnswer(val), true, `expected ${val} to be true`);
  }
  for (const val of ["", " ", "n", "no", "nein", "maybe", "yep"]) {
    assert.equal(
      isAffirmativeAnswer(val),
      false,
      `expected ${val} to be false`,
    );
  }
});

test("buildArchiveFileName includes version tag and rejects path separators", () => {
  assert.equal(buildArchiveFileName("1.4.0"), "dist-1.4.0.zip");
  assert.throws(
    () => buildArchiveFileName("1.4/0"),
    /contains path separators/,
  );
  assert.throws(
    () => buildArchiveFileName("1.4\\0"),
    /contains path separators/,
  );
});

test("fresh release removes stale zip, builds, zips dist, creates tag, and prints archive name", async () => {
  const { repoDir, cleanup } = setupTempRepo("1.4.0");
  try {
    // Create a stale dist-1.4.0.zip with an old file
    const staleDir = path.join(repoDir, "dist");
    fs.mkdirSync(staleDir, { recursive: true });
    fs.writeFileSync(path.join(staleDir, "stale.txt"), "old content", "utf8");
    execOk("zip", ["-r", "dist-1.4.0.zip", "dist"], repoDir);
    fs.rmSync(staleDir, { recursive: true, force: true });

    const out = createOutputBuffer();
    let promptCalled = false;
    let buildCalled = false;

    const result = await runRelease({
      rootDir: repoDir,
      stdout: out.stream,
      prompt: async () => {
        promptCalled = true;
        return "y";
      },
      runBuild: ({ rootDir }) => {
        buildCalled = true;
        const distDir = path.join(rootDir, "dist");
        fs.mkdirSync(distDir, { recursive: true });
        fs.writeFileSync(
          path.join(distDir, "background.js"),
          "console.log('built');",
          "utf8",
        );
      },
    });

    assert.equal(promptCalled, false);
    assert.equal(buildCalled, true);
    assert.deepEqual(result, {
      tag: "1.4.0",
      zipFileName: "dist-1.4.0.zip",
      overwritten: false,
    });

    const head = execOk("git", ["rev-parse", "HEAD"], repoDir);
    const shortHead = execOk("git", ["rev-parse", "--short", "HEAD"], repoDir);
    const tagCommit = execOk("git", ["rev-parse", "refs/tags/1.4.0"], repoDir);
    assert.equal(tagCommit, head);

    const outputText = out.getText();
    assert.match(
      outputText,
      /Preparing release 1\.4\.0 \(archive: dist-1\.4\.0\.zip\)/,
    );
    assert.match(outputText, /Checking remote "origin"/);
    assert.match(outputText, /read-only via git ls-remote/);
    assert.match(outputText, /SSH passphrase\/credentials/);
    assert.match(
      outputText,
      /Remote check passed: tag "1\.4\.0" is not pushed to "origin"\./,
    );
    assert.match(
      outputText,
      /Local check passed: tag "1\.4\.0" does not exist locally yet\./,
    );
    assert.match(outputText, /Building extension \(pnpm run build\)\.\.\./);
    assert.match(outputText, /Build succeeded\./);
    assert.match(
      outputText,
      /Creating release archive "dist-1\.4\.0\.zip" from dist\/\.\.\./,
    );
    assert.match(
      outputText,
      /Replacing existing archive "dist-1\.4\.0\.zip"\.\.\./,
    );
    assert.match(outputText, /Archive created: dist-1\.4\.0\.zip/);
    assert.ok(outputText.includes(`Created git tag: 1.4.0 (${shortHead})`));
    assert.match(outputText, /Release archive: dist-1\.4\.0\.zip/);
    assert.match(
      outputText,
      /Note: tag "1\.4\.0" has not been pushed yet\. Run "git push origin 1\.4\.0" when ready\./,
    );

    const zipListing = execOk("unzip", ["-l", "dist-1.4.0.zip"], repoDir);
    assert.match(zipListing, /dist\/background\.js/);
    assert.doesNotMatch(zipListing, /stale\.txt/);
  } finally {
    cleanup();
  }
});

test("aborts when tag is already pushed (local and remote) without prompting or building", async () => {
  const { repoDir, cleanup } = setupTempRepo("1.4.0");
  try {
    execOk("git", ["tag", "1.4.0"], repoDir);
    execOk("git", ["push", "origin", "1.4.0"], repoDir);

    let promptCalled = false;
    let buildCalled = false;
    let zipCalled = false;

    await assert.rejects(
      () =>
        runRelease({
          rootDir: repoDir,
          prompt: async () => {
            promptCalled = true;
            return "y";
          },
          runBuild: () => {
            buildCalled = true;
          },
          runZip: () => {
            zipCalled = true;
          },
        }),
      /already pushed to remote "origin"/,
    );

    assert.equal(promptCalled, false);
    assert.equal(buildCalled, false);
    assert.equal(zipCalled, false);
  } finally {
    cleanup();
  }
});

test("aborts when tag is already pushed (remote-only, missing locally) without prompting or building", async () => {
  const { repoDir, cleanup } = setupTempRepo("1.4.0");
  try {
    execOk("git", ["tag", "1.4.0"], repoDir);
    execOk("git", ["push", "origin", "1.4.0"], repoDir);
    execOk("git", ["tag", "-d", "1.4.0"], repoDir);

    let promptCalled = false;
    let buildCalled = false;
    let zipCalled = false;

    await assert.rejects(
      () =>
        runRelease({
          rootDir: repoDir,
          prompt: async () => {
            promptCalled = true;
            return "y";
          },
          runBuild: () => {
            buildCalled = true;
          },
          runZip: () => {
            zipCalled = true;
          },
        }),
      /already pushed to remote "origin"/,
    );

    assert.equal(promptCalled, false);
    assert.equal(buildCalled, false);
    assert.equal(zipCalled, false);
  } finally {
    cleanup();
  }
});

test("local unpushed tag: aborts and keeps original tag when user declines", async () => {
  const { repoDir, cleanup } = setupTempRepo("1.4.0");
  try {
    const initialCommit = execOk("git", ["rev-parse", "HEAD"], repoDir);
    execOk("git", ["tag", "1.4.0"], repoDir);

    fs.writeFileSync(path.join(repoDir, "extra.txt"), "new work", "utf8");
    execOk("git", ["add", "extra.txt"], repoDir);
    execOk("git", ["commit", "-m", "Second commit"], repoDir);

    for (const answer of ["", "n"]) {
      let promptCalled = false;
      let buildCalled = false;
      let zipCalled = false;

      await assert.rejects(
        () =>
          runRelease({
            rootDir: repoDir,
            prompt: async () => {
              promptCalled = true;
              return answer;
            },
            runBuild: () => {
              buildCalled = true;
            },
            runZip: () => {
              zipCalled = true;
            },
          }),
        (err) => {
          assert.equal(err.code, "ABORTED");
          assert.match(err.message, /not overwritten/);
          return true;
        },
      );

      assert.equal(promptCalled, true);
      assert.equal(buildCalled, false);
      assert.equal(zipCalled, false);
      assert.equal(
        execOk("git", ["rev-parse", "refs/tags/1.4.0"], repoDir),
        initialCommit,
      );
    }
  } finally {
    cleanup();
  }
});

test("local unpushed tag: overwrites tag when user confirms with y or j", async () => {
  for (const answer of ["y", "j"]) {
    const { repoDir, cleanup } = setupTempRepo("1.4.0");
    try {
      const initialCommit = execOk("git", ["rev-parse", "HEAD"], repoDir);
      const shortInitialCommit = execOk(
        "git",
        ["rev-parse", "--short", "HEAD"],
        repoDir,
      );
      execOk("git", ["tag", "1.4.0"], repoDir);

      fs.writeFileSync(path.join(repoDir, "extra.txt"), "new work", "utf8");
      execOk("git", ["add", "extra.txt"], repoDir);
      execOk("git", ["commit", "-m", "Second commit"], repoDir);
      const secondCommit = execOk("git", ["rev-parse", "HEAD"], repoDir);
      const shortSecondCommit = execOk(
        "git",
        ["rev-parse", "--short", "HEAD"],
        repoDir,
      );
      assert.notEqual(secondCommit, initialCommit);

      const out = createOutputBuffer();
      let promptCalled = false;
      let promptQuestion = "";
      let buildCalled = false;
      let zipCalled = false;
      let receivedZipFileName = null;

      const result = await runRelease({
        rootDir: repoDir,
        stdout: out.stream,
        prompt: async (question) => {
          promptCalled = true;
          promptQuestion = question;
          return answer;
        },
        runBuild: () => {
          buildCalled = true;
        },
        runZip: ({ zipFileName }) => {
          zipCalled = true;
          receivedZipFileName = zipFileName;
        },
      });

      assert.equal(promptCalled, true);
      assert.ok(promptQuestion.includes(shortInitialCommit));
      assert.equal(buildCalled, true);
      assert.equal(zipCalled, true);
      assert.equal(receivedZipFileName, "dist-1.4.0.zip");
      assert.deepEqual(result, {
        tag: "1.4.0",
        zipFileName: "dist-1.4.0.zip",
        overwritten: true,
      });
      assert.equal(
        execOk("git", ["rev-parse", "refs/tags/1.4.0"], repoDir),
        secondCommit,
      );
      const outputText = out.getText();
      assert.match(
        outputText,
        /Confirmed: local tag "1\.4\.0" will be overwritten/,
      );
      assert.ok(
        outputText.includes(`Updated git tag: 1.4.0 (${shortSecondCommit})`),
      );
      assert.match(outputText, /Release archive: dist-1\.4\.0\.zip/);
    } finally {
      cleanup();
    }
  }
});

test("aborts safely when remote is unreachable before prompting or building", async () => {
  const { repoDir, cleanup } = setupTempRepo("1.4.0");
  try {
    execOk(
      "git",
      ["remote", "set-url", "origin", path.join(repoDir, "does-not-exist.git")],
      repoDir,
    );

    let promptCalled = false;
    let buildCalled = false;
    let zipCalled = false;

    await assert.rejects(
      () =>
        runRelease({
          rootDir: repoDir,
          prompt: async () => {
            promptCalled = true;
            return "y";
          },
          runBuild: () => {
            buildCalled = true;
          },
          runZip: () => {
            zipCalled = true;
          },
        }),
      /Failed to check remote "origin"/,
    );

    assert.equal(promptCalled, false);
    assert.equal(buildCalled, false);
    assert.equal(zipCalled, false);
  } finally {
    cleanup();
  }
});

test("does not create git tag when build fails", async () => {
  const { repoDir, cleanup } = setupTempRepo("1.4.0");
  try {
    let zipCalled = false;

    await assert.rejects(
      () =>
        runRelease({
          rootDir: repoDir,
          runBuild: () => {
            throw new Error("Simulated build failure");
          },
          runZip: () => {
            zipCalled = true;
          },
        }),
      /Simulated build failure/,
    );

    assert.equal(zipCalled, false);
    const tags = execOk("git", ["tag", "-l"], repoDir);
    assert.equal(tags, "");
  } finally {
    cleanup();
  }
});

test("skips remote check and omits push hint when no remotes are configured", async () => {
  const { repoDir, cleanup } = setupTempRepo("1.4.0");
  try {
    execOk("git", ["remote", "remove", "origin"], repoDir);

    const out = createOutputBuffer();
    const result = await runRelease({
      rootDir: repoDir,
      stdout: out.stream,
      runBuild: () => {},
      runZip: () => {},
    });

    assert.deepEqual(result, {
      tag: "1.4.0",
      zipFileName: "dist-1.4.0.zip",
      overwritten: false,
    });

    const outputText = out.getText();
    assert.match(
      outputText,
      /No git remotes configured; skipping remote tag check\./,
    );
    assert.doesNotMatch(outputText, /git push/);
  } finally {
    cleanup();
  }
});

test("aborts when extension/manifest.json version is missing or invalid", async () => {
  const { repoDir, cleanup } = setupTempRepo("   ");
  try {
    let buildCalled = false;

    await assert.rejects(
      () =>
        runRelease({
          rootDir: repoDir,
          runBuild: () => {
            buildCalled = true;
          },
        }),
      /Missing or invalid "version"/,
    );

    assert.equal(buildCalled, false);
  } finally {
    cleanup();
  }
});
