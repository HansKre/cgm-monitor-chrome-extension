# CGM Glucose Monitor Chrome Extension

**CGM Glucose Monitor** – A Chrome extension for CGM users that provides real-time blood glucose monitoring with interactive visualizations and intelligent trend analysis directly in your browser. [Install it from the Chrome Web Store](https://chromewebstore.google.com/detail/cgm-glucose-monitor/nghmneelpfkkcbocodchphejoljeloko).

---

## ⚠️ Important Disclaimer

This project is **not affiliated with any CGM device manufacturer**.
**Use at your own risk.** Data accuracy may vary. Always follow guidance from your healthcare provider. This extension is for informational purposes only and should not replace professional medical advice, diagnosis, or treatment.

---

## ✨ Key Features

### 🎯 Real-Time Monitoring

- **Dynamic browser icon** displaying current glucose value with color-coded ranges
- **Automatic updates** every minute via Chrome's alarm system
- **Persistent background monitoring** across browser sessions

### 📊 Interactive Visualizations

- **Advanced glucose charts** powered by Recharts with smooth animations
- **60-minute trend projections** using linear regression analysis
- **Color-coded glucose zones** with medical range indicators:
  - 🟢 Normal (100-155 mg/dL)
  - 🟠 Elevated (156-189 mg/dL)
  - 🟠 Low (70-99 mg/dL)
  - 🔴 High (190-249 mg/dL)
  - ⚫ Very Low/Very High (<70, 250+ mg/dL)

### 🔒 Data Management

- **Credential storage** in Chrome extension storage (unencrypted, synced via Chrome Sync – see Privacy below)
- **Delete Credentials** also removes all stored glucose data from the browser
- **Automatic token refresh** to maintain connection
- **HTTPS-only API communication** with CGM servers

### 🎨 Professional Interface

- **Modern React 19 interface** with responsive design
- **Sequential chart animations** (actual data → projections)
- **Centralized configuration system** for consistent styling
- **Dark mode compatibility** with proper theming

---

## 🚀 Installation

### From Chrome Web Store (Recommended)

1. Visit the [Chrome Web Store listing](https://chrome.google.com/webstore) (coming soon)
2. Click "Add to Chrome"
3. Follow the installation prompts

### Manual Installation (Development)

1. **Clone the repository:**

   ```bash
   git clone https://github.com/HansKre/cgm-monitor-chrome-extension.git
   cd cgm-monitor-chrome-extension
   pnpm install
   ```

2. **Build the extension:**

   ```bash
   pnpm run build
   ```

3. **Load in Chrome:**
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top right)
   - Click "Load unpacked"
   - Select the `dist` folder from your project

4. **Initial Setup:**
   - Click the extension icon in your browser toolbar
   - Enter your CGM credentials
   - Click "Save" and wait for initial data sync
   - The browser icon will update with your current glucose value

## 🔧 Development

### Build Commands

```bash
# Build extension for production
pnpm run build:extension

# Build extension with development mode and file watching
pnpm run build:extension:dev

# Lint TypeScript/TSX files
pnpm run lint

# Auto-fix linting issues
pnpm run lint:fix
```

### Architecture Overview

- **Service Worker** (`background.ts`) - Handles API calls, data persistence, and icon updates
- **React Popup** (`popup.tsx`) - Interactive chart interface with glucose projections
- **Type Safety** - Full TypeScript coverage with shared interfaces
- **Chrome APIs** - Storage, Alarms, and Action APIs for reliable functionality

### Technical Stack

- **Frontend**: React 19, TypeScript, Recharts
- **Build**: Webpack 5 with Chrome Extension optimization
- **APIs**: CGM REST API integration
- **Storage**: Chrome Storage API (`sync` for credentials, `local` for glucose data)

## 🔐 Privacy & Security

- **No data collection**: Your glucose data stays on your device and goes directly to the CGM platform
- **Credential storage**: Credentials are stored **unencrypted** in Chrome extension storage (`chrome.storage.sync`) and synced to your Google account via Chrome Sync. Anyone with access to your Chrome profile can read them. Glucose readings are stored only in this browser (`chrome.storage.local`)
- **HTTPS only**: All API communications use secure connections
- **No tracking**: Extension doesn't track usage or personal information
- **Open source**: Full source code available for security review

## 🤝 Contributing

Contributions are welcome! Please feel free to:

1. **Report Issues**: Open GitHub issues for bugs or feature requests
2. **Submit PRs**: Fork the repo and submit pull requests
3. **Improve Documentation**: Help make setup and usage clearer
4. **Add Features**: Enhance the glucose monitoring experience

### Development Setup

```bash
git clone https://github.com/HansKre/cgm-monitor-chrome-extension.git
cd cgm-monitor-chrome-extension
pnpm install
pnpm run watch  # Builds with file watching
```

## 📊 How It Works

### Data Flow

1. **Authentication**: Secure login to CGM API using your credentials
2. **Data Fetching**: Background service worker fetches glucose data every minute
3. **Icon Updates**: Browser icon updates with current glucose value and color coding
4. **Trend Analysis**: Linear regression calculates 60-minute glucose projections
5. **Visualization**: Interactive charts display actual and projected glucose trends

### Glucose Projection Algorithm

- Analyzes the last 30 minutes of glucose data
- Uses simple linear regression for trend calculation
- Generates 5-minute interval projections up to 60 minutes ahead
- Applies conservative bounds (40-400 mg/dL) for medical safety

## 🆘 Support & FAQ

**Q: My glucose data isn't updating**

- Verify your CGM credentials are correct
- Check that you have an active CGM sensor
- Ensure the extension has permission to access the CGM API

**Q: The browser icon shows "?" or is blank**

- This indicates no recent glucose data or connection issues
- Try refreshing your credentials in the extension settings
- Check your internet connection

**Q: Are my credentials safe?**

- Credentials are stored **unencrypted** in Chrome extension storage (`chrome.storage.sync`) and synced to your Google account via Chrome Sync. They are not encrypted, so protect your Chrome profile and Google account
- "Delete Credentials" removes the credentials and all stored glucose data
- The extension only communicates with official CGM servers
- No third-party services have access to your data

## Releasing

### Prepare extension

- run `pnpm run release`
  - optionally prompts to bump the version in `extension/manifest.json` (`major`, `minor`, or `patch`, without auto-committing)
  - checks remotes read-only via `git ls-remote` (aborts if the target tag is already pushed) and prompts before overwriting an unpushed local tag
  - builds the extension, creates `dist-<version>.zip`, creates/updates the local git tag `<version>`, and prints the archive name
- if the version was bumped, review and commit `extension/manifest.json`
- push commits and the new tag when ready: `git push && git push origin <version>`

### Upload to Chrome Web Store

- Login to [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
- Click the CGM Glucose Monitor extension
- Go to Build > Package
- Click "Upload new package"
- Drag and drop `dist-<version>.zip` into the dialog
- Click "Submit for review"

### Update screenshot

- take screenshot and right-click > Open with > GIMP
- CMD+A, CMD+C
- CMD + N to create a new file
- dimensions: 1280x800
- SHIFT+B, choose black and colorize the layer in black
- CMD+V
- SHIFT+S for the Resize Tool
- CMD+two-fingers to zoom out
- resize the pasted image as needed
- SHIFT+CMD+E to export

## 📖 API References

- [LibreView API Documentation](https://gist.github.com/khskekec/6c13ba01b10d3018d816706a32ae8ab2)
- [Unofficial LibreView API Guide](https://libreview-unofficial.stoplight.io/docs/libreview-unofficial/4503bd234db99-get-logbook)

## 📄 License

ISC License - see [LICENSE](LICENSE) for details.

---

**Made with ❤️ for the diabetes community**

_Remember: This tool is meant to complement, not replace, your regular glucose monitoring routine and medical care._
