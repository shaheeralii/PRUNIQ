# Changelog

All notable changes to **PRUNIQ** will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0] - Unreleased

First stable release. Versions follow a simple `major.minor` scheme: 1.0, 1.1, 1.2, 2.0, and so on (Cargo and installers use the equivalent `1.0.0` form).

### Added
- ADB discovery (custom path, `PATH`, or the app-managed download), timeout-enforced async process runner, opaque serial validation, multi-device state parsing, structured errors.
- Read-only device identification, hardware specs, capability and multi-user probing.
- Bulk `pm list packages` scanner with embedded offline app-label catalog, multi-signal categorization, and targeted single-package inspection.
- Offline recommendation engine: JSON rule schema, evidence-enforcing loader, deterministic specificity precedence, conservative `unknown_unverified` fallback.
- Guarded reversible package management (`disable-user`, `enable`, `default-state`, `disable-until-used`) with per-device locks, immutable and live launcher/keyboard protections, baseline and pre-operation snapshots, preview/confirmation dialog, post-operation verification.
- SQLite persistence (settings, sanitized history, snapshots), timeout reconciliation, privacy-redacted diagnostic export.
- Read-only memory and storage diagnostics with before/after RAM comparison.
- Desktop GUI (Tauri 2 + React + TypeScript) with sidebar navigation and master-detail package inspector.
- Dual-license governance (`Apache-2.0` code, `CC-BY-4.0` original dataset), Vitest frontend tests, Windows NSIS/MSI bundle configuration, GitHub Actions CI.

### Changed
- Detailed device specs: chipset, CPU clusters and speeds, GPU, swap, refresh rates, battery health/voltage/cycles, device marketing name, Android skin (One UI, HyperOS, MIUI, ColorOS, EMUI and others), first API level, bootloader lock state, verified boot, encryption, SELinux and Treble, with a "Copy specs" report. All read-only.
- In-app Help page (getting started, ADB setup and manual install, phone preparation, troubleshooting) and a Restart ADB action; error messages offer a Troubleshoot shortcut.
- ADB server start-up is now explicit with automatic retries, which fixes the first-launch "cannot connect to daemon" error.
- Test tooling updated to Vitest 5 (clears npm audit findings in dev dependencies).
- Final UI pass: official PRUNIQ logo as app icon and header mark, a single "ADB ready" status pill, no duplicate device badges, no empty count badges, no footer bar, and shorter Settings text.
- README and usage guide rewritten for end users; the release workflow now publishes a GitHub Release with installers and `SHA256SUMS.txt` when a version tag is pushed.
- First-run ADB setup: one click downloads Google's official Platform-Tools into PRUNIQ's own folder (HTTPS from `dl.google.com`, safe extraction, verified with `adb version`). An ADB you already have, on `PATH` or at a custom path, always takes priority. PRUNIQ does not redistribute Google's binaries.
- Recommendation database populated: 154 original, community-reported rules (31 recommended to disable, 90 caution, 33 do not disable) and friendly names for 139 more well-known packages. The UI states plainly that they are community-reported and not device-tested.
- Apps view redesigned: search box with keyboard shortcut (`/`), recommendation chips with live counts, state toggle, filters popover, select-all, and a slimmer app inspector.
- Connect flow simplified: masked serials, auto-scan, compact device overview with collapsed technical details.
- Theme tokens now cover every colour, and button, card and select spacing is consistent across panels.
- Product identity unified as **PRUNIQ**: crate `pruniq`, library `pruniq_lib`, bundle identifier `io.github.shaheeralii.pruniq`, database `pruniq.db`, single version source in `package.json`.
- Repository cleaned of stray files; integration tests renamed by domain.

### Known Scope & Limitations
- Windows 10/11 (64-bit) is the initial target OS; Linux and macOS are deferred.
- Android SDK Platform-Tools (`adb.exe`) are not bundled: PRUNIQ downloads them from Google on request. The download is not pinned to a checksum, because Google publishes only a moving "latest" link; it relies on HTTPS to `dl.google.com`, safe extraction and an `adb version` check.
- The offline rule database ships 154 community-reported rules (general, Samsung, Xiaomi/Redmi/POCO) and `0` verified rules. Verification needs real device evidence, so no rule claims it yet.
- Physical hardware verification across OEM skins and legacy API 19-20 devices is incomplete.
