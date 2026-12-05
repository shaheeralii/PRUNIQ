# Windows 10/11 (64-bit) Installation Guide

## System Requirements

- **Operating System:** Windows 10 (64-bit) or Windows 11 (64-bit)
- **WebView2 Runtime:** Microsoft Edge WebView2 Runtime (preinstalled on Windows 11 and most updated Windows 10 systems)
- **ADB:** Google's Android SDK Platform-Tools (`adb.exe`). PRUNIQ downloads them for you on first launch (one click, from Google), or uses an ADB you already have. PRUNIQ does **not** ship Google's binaries inside its installer.

## 1. Install PRUNIQ (Prebuilt Installers)

Download the installer from the [Releases page](https://github.com/shaheeralii/PRUNIQ/releases):
- **NSIS installer (`*x64-setup.exe`):** standard Windows setup, recommended.
- **MSI installer (`*x64*.msi`):** Windows Installer package, for managed or scripted installs.

> **Unsigned build:** the installers are not code-signed, so Windows SmartScreen may show "Windows protected your PC". Choose **More info**, then **Run anyway**. To confirm the file is the one published on GitHub, compare its hash with `SHA256SUMS.txt` from the same release:
> ```powershell
> Get-FileHash .\PRUNIQ_*_x64-setup.exe -Algorithm SHA256
> ```
> Only run installers obtained from `https://github.com/shaheeralii/PRUNIQ`.

## 2. Set Up ADB

- **Recommended — one click in PRUNIQ:** open **Devices** and click **Download & set up ADB**. PRUNIQ downloads Google's official `platform-tools-latest-windows.zip` from `dl.google.com` over HTTPS, unpacks it into its own data folder (`%APPDATA%\io.github.shaheeralii.pruniq\platform-tools`), and checks that `adb version` runs. Clicking the button means you accept the [Android SDK License Agreement](https://developer.android.com/studio/terms). This is the only time PRUNIQ uses the internet. To remove the download, delete that folder.
- **Already have ADB?** PRUNIQ uses it automatically if it is on your `PATH`, or you can enter the full path to `adb.exe` under **I already have adb.exe** or in **Settings**. Your own ADB always takes priority over the downloaded one.
- **Manual install (optional):**
  ```powershell
  winget install -e --id Google.PlatformTools
  ```
  or download Platform-Tools from `https://developer.android.com/tools/releases/platform-tools`, extract it (for example to `C:\Tools\platform-tools`), and add that folder to your Windows User `PATH`.

Verify ADB in a new PowerShell window:

```powershell
adb version
```

## 3. Building Windows Installers From Source

Build prerequisites on Windows 10/11 (64-bit):
- Rust (`stable-msvc`) and Cargo (`rustfmt`, `clippy`)
- Node.js (v24) and npm
- Microsoft Visual Studio C++ Build Tools ("Desktop development with C++")
- Configured PRUNIQ icon assets present at every path in `src-tauri/tauri.conf.json` (`icons/32x32.png`, `icons/128x128.png`, `icons/icon.ico`)
- **For MSI packaging only:** Windows `VBSCRIPT` optional feature (required by Tauri 2's WiX MSI bundler). Check locally without modifying Windows:
  ```powershell
  Get-WindowsCapability -Online -Name "VBSCRIPT*"
  ```

Reproducible build commands (using the locally installed locked `@tauri-apps/cli`):

```powershell
npm ci

# Debug binary validation (no installer)
npm run tauri -- build --debug --no-bundle -- --locked

# NSIS installer only
npm run tauri -- build --bundles nsis -- --locked

# MSI installer only (requires VBSCRIPT)
npm run tauri -- build --bundles msi -- --locked
```

Outputs are written under `src-tauri/target/release/bundle/nsis/` and `src-tauri/target/release/bundle/msi/`.
