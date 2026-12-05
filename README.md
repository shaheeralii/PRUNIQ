<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="PRUNIQ logo" width="112" />
</p>

<h1 align="center">PRUNIQ</h1>

<p align="center">
  A local-first Windows app for reviewing and safely disabling preinstalled Android apps over ADB. No root, no accounts, no telemetry.
</p>

---

## Features

- **Scan any connected phone:** lists every installed app with where it comes from and whether it is enabled.
- **Know before you disable:** community-reported recommendations (Recommended, Caution, Do not disable) with a plain-language explanation of what stops working.
- **Reversible by design:** disable or enable apps, undo the last change, or restore an app's original state. Every change is previewed, confirmed, saved as a snapshot and verified on the device.
- **Safety guards:** core Android components, your launcher and your keyboard are protected from being disabled.
- **Detailed device specs:** chipset, CPU cores and speeds, GPU, RAM, storage, display refresh rates, battery health, Android version and skin, bootloader and encryption state, with a one-click "Copy specs". Read-only, and serial numbers are never included.
- **Built-in help:** a Help page with ADB setup, phone preparation and troubleshooting, and a Restart ADB button.
- **Private:** everything stays on your computer. The only network use is the optional one-click download of Google's official ADB tools.

## Install (Windows 10/11, 64-bit)

1. Download the latest installer (`.exe` recommended, or `.msi`) from the [Releases page](https://github.com/shaheeralii/PRUNIQ/releases).
2. Run it. The installers are not code-signed, so Windows SmartScreen may warn you. Choose **More info** and **Run anyway**, and optionally check the file against `SHA256SUMS.txt` from the release.
3. Open PRUNIQ and click **Download & set up ADB** (skipped if you already have ADB).
4. On the phone, enable **Developer options** and **USB debugging**, connect it with a USB cable and tap **Allow**.

Details: [Windows installation guide](docs/installation/windows.md) and [usage guide](docs/usage/guide.md).

## ADB tools

PRUNIQ needs Google's Android Platform-Tools (`adb.exe`). It does not ship them: Google's Android SDK License Agreement does not clearly allow redistribution, so PRUNIQ downloads them directly from `dl.google.com` into its own data folder when you click the button. If you already have ADB (on `PATH` or at a custom path), PRUNIQ uses yours and never downloads anything.

## About the recommendations

The built-in rule database contains community-reported rules for common Google, Samsung and Xiaomi/Redmi/POCO apps. They are cross-checked against public community lists but **have not been tested on a device by the maintainers**, so none are marked "verified" yet. Always review an app before disabling it. See [data/package-rules/README.md](data/package-rules/README.md).

## Build from source

Prerequisites on Windows 10/11: Rust (`stable-msvc`), Node.js 24, Microsoft C++ Build Tools and the WebView2 Runtime.

```powershell
npm ci
npm run tauri -- dev      # run the app in development mode
npm run tauri -- build    # build the installers
```

Checks used by CI:

```powershell
npm run typecheck
npm run test
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --locked -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --locked
```

## Project docs

- [Android compatibility](docs/compatibility/matrix.md)
- [Architecture overview](docs/architecture/overview.md)
- [Data governance](data/README.md)
- [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md)

## License

Copyright © 2026 Syed Shaheer Ali.

- **Code, configuration and documentation:** [Apache License 2.0](LICENSE).
- **Package rules and app catalog data (`data/package-rules/`, `data/app-catalog/`):** [Creative Commons Attribution 4.0](data/LICENSE).

Android is a trademark of Google LLC. PRUNIQ is an independent project and is not affiliated with or endorsed by Google.
