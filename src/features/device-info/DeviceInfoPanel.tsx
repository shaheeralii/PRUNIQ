import { useState } from "react";
import { AlertBanner } from "../../components/feedback/AlertBanner";
import { IconCheck, IconRefresh } from "../../components/shared/Icons";
import { StatusBadge, type BadgeTone } from "../../components/shared/StatusBadge";
import { copyText } from "../../lib/clipboard";
import { formatCommandSupport, formatSupportTier } from "../../lib/format";
import type {
  CommandSupport,
  DeviceCapabilities,
  DeviceSpecs,
} from "../../types/device";
import { buildSpecSections, deviceDisplayName, specsToText } from "./specSections";
import styles from "./DeviceInfoPanel.module.css";

interface DeviceInfoPanelProps {
  selectedSerial: string | null;
  specs: DeviceSpecs | null;
  capabilities: DeviceCapabilities | null;
  selectedUserId: number | null;
  onSelectUserId: (userId: number | null) => void;
  busy: boolean;
  onRefresh: () => void;
  onGoToDevices: () => void;
}

function supportTone(support: CommandSupport): BadgeTone {
  switch (support) {
    case "supported":
      return "ok";
    case "unsupported":
      return "warn";
    case "unknown":
      return "neutral";
  }
}

export function DeviceInfoPanel({
  selectedSerial,
  specs,
  capabilities,
  selectedUserId,
  onSelectUserId,
  busy,
  onRefresh,
  onGoToDevices,
}: DeviceInfoPanelProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  if (!selectedSerial) {
    return (
      <section className={styles.card}>
        <h2 className={styles.heading}>Device</h2>
        <p className={styles.muted}>No device selected.</p>
        <div>
          <button type="button" className={styles.button} onClick={onGoToDevices}>
            Go to Devices
          </button>
        </div>
      </section>
    );
  }

  const allWarnings = [...(specs?.warnings ?? []), ...(capabilities?.warnings ?? [])];
  const sections = specs ? buildSpecSections(specs) : [];
  const showUserPicker =
    capabilities !== null &&
    (capabilities.users.length > 1 || capabilities.activeUserId === null);

  const handleCopy = async () => {
    if (!specs) {
      return;
    }
    const ok = await copyText(specsToText(specs));
    setCopyState(ok ? "copied" : "failed");
    window.setTimeout(() => setCopyState("idle"), 2500);
  };

  const id = specs?.identification;
  const subtitle = id
    ? [
        [id.brand ?? id.manufacturer, id.model].filter(Boolean).join(" "),
        id.codename ? `codename ${id.codename}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <div className={styles.stack}>
      {capabilities?.userDetectionWarning && (
        <AlertBanner
          tone="warn"
          title="Android user profile detection notice"
          detail={capabilities.userDetectionWarning}
        />
      )}

      {specs && id && (
        <section className={styles.hero}>
          <div className={styles.heroText}>
            <h2 className={styles.heroTitle}>{deviceDisplayName(specs)}</h2>
            {subtitle && <p className={styles.muted}>{subtitle}</p>}
            <div className={styles.chipRow}>
              {id.androidVersion && (
                <StatusBadge tone="accent">
                  Android {id.androidVersion}
                  {id.apiLevel !== null ? ` · API ${id.apiLevel}` : ""}
                </StatusBadge>
              )}
              {id.osSkin && <StatusBadge tone="neutral">{id.osSkin}</StatusBadge>}
              {id.securityPatch && (
                <StatusBadge tone="neutral">Patch {id.securityPatch}</StatusBadge>
              )}
              {id.bootloaderLocked === false && (
                <StatusBadge tone="warn">Bootloader unlocked</StatusBadge>
              )}
            </div>
          </div>
          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.button}
              onClick={() => void handleCopy()}
              aria-live="polite"
            >
              {copyState === "copied" ? <IconCheck size={13} /> : null}
              <span>
                {copyState === "copied"
                  ? "Copied"
                  : copyState === "failed"
                    ? "Copy failed"
                    : "Copy specs"}
              </span>
            </button>
            <button
              type="button"
              className={styles.button}
              disabled={busy}
              onClick={onRefresh}
            >
              <IconRefresh size={13} />
              <span>Refresh</span>
            </button>
          </div>
        </section>
      )}

      {!specs && (
        <section className={styles.card}>
          <p className={styles.muted}>
            Device details are not loaded yet.
          </p>
          <div>
            <button
              type="button"
              className={styles.button}
              disabled={busy}
              onClick={onRefresh}
            >
              <IconRefresh size={13} />
              <span>Load device details</span>
            </button>
          </div>
        </section>
      )}

      {showUserPicker && capabilities && (
        <section className={styles.card}>
          <h2 className={styles.heading}>Android user profile</h2>
          <p className={styles.muted}>
            Choose which profile PRUNIQ scans and changes. Required before any
            disable or enable action.
          </p>
          <select
            className={styles.select}
            aria-label="Android user profile scope for package operations"
            value={selectedUserId === null ? "unscoped" : String(selectedUserId)}
            onChange={(e) => {
              const val = e.target.value;
              onSelectUserId(val === "unscoped" ? null : Number(val));
            }}
          >
            <option value="unscoped">Not selected (read-only scan only)</option>
            {capabilities.users.map((u) => (
              <option key={u.id} value={String(u.id)}>
                User {u.id}: {u.name} {u.running ? "(running)" : ""}
              </option>
            ))}
          </select>
        </section>
      )}

      {sections.length > 0 && (
        <div className={styles.grid}>
          {sections.map((section) => (
            <section key={section.id} className={styles.card}>
              <h3 className={styles.heading}>{section.title}</h3>
              {section.meter && (
                <div className={styles.usageBlock}>
                  <div className={styles.usageRow}>
                    <span>{section.meter.label}</span>
                  </div>
                  <div className={styles.usageTrack}>
                    <div
                      className={styles.usageFill}
                      style={{ width: `${section.meter.pct}%` }}
                    />
                  </div>
                </div>
              )}
              <dl className={styles.kvGrid}>
                {section.rows.map((r) => (
                  <div key={r.label} className={styles.kvRow}>
                    <dt>{r.label}</dt>
                    <dd>{r.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}

      {(specs || capabilities) && (
        <details className={styles.details}>
          <summary className={styles.detailsSummary}>Technical details</summary>

          {specs && (
            <section className={styles.card}>
              <h3 className={styles.heading}>Identifiers</h3>
              <dl className={styles.kvGrid}>
                {[
                  ["Product", specs.identification.product],
                  ["Codename", specs.identification.codename],
                  ["Build fingerprint", specs.identification.buildFingerprint],
                ]
                  .filter(([, v]) => v)
                  .map(([label, value]) => (
                    <div key={label} className={styles.kvRow}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
              </dl>
            </section>
          )}

          {capabilities && (
            <section className={styles.card}>
              <h3 className={styles.heading}>
                Command support ({formatSupportTier(capabilities.supportTier)})
              </h3>
              <div>
                {(
                  [
                    ["pm list packages flags", capabilities.pmListPackagesFlags],
                    ["am get-current-user", capabilities.amGetCurrentUser],
                    ["pm disable-user", capabilities.pmDisableUser],
                    ["pm enable", capabilities.pmEnable],
                    ["pm default-state", capabilities.pmDefaultState],
                    [
                      "cmd package install-existing",
                      capabilities.cmdPackageInstallExisting,
                    ],
                  ] as const
                ).map(([label, support]) => (
                  <div className={styles.capRow} key={label}>
                    <span className={styles.mono}>{label}</span>
                    <StatusBadge tone={supportTone(support)}>
                      {formatCommandSupport(support)}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </section>
          )}

          {allWarnings.length > 0 && (
            <AlertBanner
              tone="warn"
              title="Some read-only probes returned partial data"
              items={allWarnings}
            />
          )}
        </details>
      )}
    </div>
  );
}
