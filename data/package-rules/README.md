# PRUNIQ Package Recommendation Rules

This directory holds the offline-first, deterministic package recommendation database for **PRUNIQ**.

## Core Integrity Principles

1. **No fabricated recommendations or test claims.** Every `verified` rule must document real, reproducible evidence from an actual tested device or authoritative AOSP/OEM source.
2. **Conservative by default.** Unknown packages are always classified as `unknown_unverified` and are never treated as safe to disable.
3. **Deterministic precedence.** Rules are resolved in strict specificity order:
   1. Exact device model or codename rule
   2. Manufacturer-specific rule
   3. Android API-range rule
   4. General Android rule
   5. `unknown_unverified` (fallback when no active rule matches)
4. **Restrictive conflict resolution.** When equally specific active rules disagree on risk classification, the more restrictive classification always wins (`do_not_disable` > `caution` > `unknown_unverified` > `recommended_to_disable`).

## Verification Statuses

- `draft` â€” Initial author entry pending community review and device verification.
- `community_reported` â€” Reported from real-world usage, not yet independently reproduced by a maintainer.
- `verified` â€” Independently confirmed with complete `evidence` records, `lastVerifiedDate`, and `reviewer`. The Rust loader enforces this invariant and refuses to load `verified` rules that omit required evidence fields.
- `deprecated` â€” Superseded or invalidated rule retained for auditability; excluded from active recommendations.

## Required Evidence Fields (Mandatory for `verified` Rules)

Every entry in `evidence` must provide non-empty values for:

- `sourceReferences`: Documentation links, AOSP references, or issue/PR references.
- `deviceModelOrCodename`: Exact tested device model and/or codename (e.g., `SM-A528B / a52sxq`).
- `androidVersion`: Tested Android release and API level (e.g., `Android 14 (API 34)`).
- `testDate`: ISO-8601 date (`YYYY-MM-DD`).
- `observedBehavior`: Concrete behavior observed before and after disabling/re-enabling.
- `limitations`: Known caveats, OEM-skin differences, or untested features.

## Seed Data in PRUNIQ 1.0

`rules.json` ships 154 rules, all `community_reported`, with an empty `evidence` list. None are `verified`, because no rule has been tested on a device by a maintainer yet, and the loader refuses `verified` rules without evidence.

- **Authorship:** every `purpose` and `knownConsequences` text was written for PRUNIQ. Package identifiers are factual names and are not copyrightable.
- **Cross-check:** package names and risk tiers were cross-checked against the public Universal Android Debloater Next Generation list (GPL-3.0). No text or data file from that project is included. A rule is only `recommended_to_disable` when that list also rates the package as safe to remove. Anything doubtful, or that many people actively use (YouTube, Maps, messaging, launchers), is graded `caution` or `do_not_disable` instead.
- **Scope:** general rules (partner stubs, Google apps, core Android components), Samsung rules (`manufacturers: ["samsung"]`) and Xiaomi family rules (`xiaomi`, `redmi`, `poco`).
- **Promoting a rule to `verified`:** test on a real device, record an `evidence` entry (`sourceReferences`, `deviceModelOrCodename`, `androidVersion`, `testDate`, `observedBehavior`, `limitations`), then set `verificationStatus`, `lastVerifiedDate` and `reviewer`.
