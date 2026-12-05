# Contributing to PRUNIQ

Contributions are welcome. PRUNIQ prioritizes device safety, reversibility, honest Android compatibility reporting, and evidence-backed recommendations.

## Dual-License Contribution Terms

1. **Source Code & General Documentation (`Apache-2.0`):** Contributions to Rust, TypeScript, React, configuration, scripts, and documentation outside `data/` are accepted under the [Apache License, Version 2.0](LICENSE) (Section 5).
2. **Package Rules & App Catalog Data (`CC-BY-4.0`):** Original contributions to `data/package-rules/` and `data/app-catalog/` are accepted under [Creative Commons Attribution 4.0 International](data/LICENSE). See [data/README.md](data/README.md).
3. **Third-Party Dataset Policy:** Do not copy or adapt external debloating lists without prior license review and explicit maintainer approval.

## Local Verification Checklist

Before opening a pull request, run:

```powershell
npm run typecheck
npm run test
npm run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --locked -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --locked
```

Engineering guidelines:
- Keep all ADB invocations inside the closed typed allow-lists (`AdbReadOnlyCommand` and `AdbMutatingCommand`) without shell interpolation.
- Never persist raw hardware ADB serials or raw executed command strings in SQLite, logs, or exports.
- Include unit or mock integration tests for parser, rule-engine, protection, recovery, or storage changes.
- Clearly distinguish mock-tested behavior from physical-device verification in PR descriptions.

## Package Rule Contributions

Every rule in `data/package-rules/rules.json` must match [`data/package-rules/schema.json`](data/package-rules/schema.json) and pass `cargo test`.

- Never mark a rule `verified` without real supporting evidence (`sourceReferences`, `deviceModelOrCodename`, `androidVersion`, `testDate`, `observedBehavior`, `limitations`), `lastVerifiedDate`, and `reviewer`.
- Never fabricate device test claims or mark unknown packages safe by default.
- See [`data/package-rules/README.md`](data/package-rules/README.md).

## Releasing

Versions use a simple `major.minor` scheme (1.0, 1.1, 1.2, 2.0 ...). `package.json` is the only place to change it (use the `x.y.0` form, for example `1.1.0`).

1. Update `version` in `package.json` and `src-tauri/Cargo.toml`, run `cargo test` once so `Cargo.lock` updates, and add a section to `CHANGELOG.md`.
2. Open a pull request from a `release/x.y` branch into `main` and wait for CI to pass.
3. After merging, tag the merge commit and push the tag (`git tag v1.1` then `git push origin v1.1`). The tag must match `package.json` (`1.1.0` becomes `v1.1`).
4. CI builds the NSIS and MSI installers, writes `SHA256SUMS.txt` and publishes the GitHub Release automatically.
