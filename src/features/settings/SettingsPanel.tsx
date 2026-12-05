import { useEffect, useState } from "react";
import { AlertBanner } from "../../components/feedback/AlertBanner";
import { IconDownload } from "../../components/shared/Icons";
import type { AppSettings, DiagnosticBundle } from "../../types/history";
import type { RuleDatabaseSummary } from "../../types/rules";
import { formatAppVersion } from "../../lib/version";
import styles from "./SettingsPanel.module.css";

interface SettingsPanelProps {
  settings: AppSettings;
  ruleDbSummary: RuleDatabaseSummary | null;
  diagnosticBundle: DiagnosticBundle | null;
  busy: boolean;
  onSaveSettings: (next: AppSettings) => void;
  onGenerateDiagnostics: () => void;
}

export function SettingsPanel({
  settings,
  ruleDbSummary,
  diagnosticBundle,
  busy,
  onSaveSettings,
  onGenerateDiagnostics,
}: SettingsPanelProps) {
  const [adbPath, setAdbPath] = useState(settings.customAdbPath ?? "");
  const [autoScan, setAutoScan] = useState(settings.autoScanOnSelect);
  const [logLevel, setLogLevel] = useState<"minimal" | "standard">(
    settings.logLevel,
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [showJsonPreview, setShowJsonPreview] = useState(true);

  useEffect(() => {
    setAdbPath(settings.customAdbPath ?? "");
    setAutoScan(settings.autoScanOnSelect);
    setLogLevel(settings.logLevel);
  }, [settings]);

  const handleSave = () => {
    setSavedNotice(false);
    onSaveSettings({
      customAdbPath: adbPath.trim() ? adbPath.trim() : null,
      autoScanOnSelect: autoScan,
      logLevel,
    });
    setSavedNotice(true);
  };

  const handleDownloadDiagnostics = () => {
    if (!diagnosticBundle) {
      return;
    }
    const json = JSON.stringify(diagnosticBundle, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pruniq-diagnostics-redacted-${diagnosticBundle.exportedAtMs}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <h2 className={styles.heading}>PRUNIQ {formatAppVersion()}</h2>
        <p className={styles.muted}>
          Offline-first Android package manager over ADB. Changes are reversible and nothing leaves this computer.
        </p>
      </section>

      <section className={styles.card}>
        <h2 className={styles.heading}>Local Application Settings</h2>
        <p className={styles.muted}>
          Settings are saved locally on this computer.
        </p>

        {savedNotice && (
          <AlertBanner
            tone="info"
            title="Settings saved locally."
            onDismiss={() => setSavedNotice(false)}
          />
        )}

        <div className={styles.field}>
          <label htmlFor="settings-adb-path" className={styles.label}>
            Custom ADB executable path (optional)
          </label>
          <input
            id="settings-adb-path"
            type="text"
            className={styles.input}
            placeholder="Leave empty to use ADB from PATH or the copy PRUNIQ downloaded"
            value={adbPath}
            onChange={(e) => setAdbPath(e.target.value)}
          />
        </div>

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={autoScan}
            onChange={(e) => setAutoScan(e.target.checked)}
          />
          Automatically scan installed packages after selecting an authorized device
        </label>

        <div className={styles.field}>
          <label htmlFor="settings-log-level" className={styles.label}>
            Diagnostic verbosity
          </label>
          <select
            id="settings-log-level"
            className={styles.select}
            value={logLevel}
            onChange={(e) =>
              setLogLevel(e.target.value === "minimal" ? "minimal" : "standard")
            }
          >
            <option value="standard">Standard (recommended)</option>
            <option value="minimal">Minimal</option>
          </select>
        </div>

        <p className={styles.muted}>
          Confirmation policy: Explicit preview and confirmation before package mutations is always enforced.
        </p>

        <div className={styles.row}>
          <button
            type="button"
            className={`${styles.button} ${styles.buttonPrimary}`}
            disabled={busy}
            onClick={handleSave}
          >
            Save Settings
          </button>
        </div>
      </section>

      {ruleDbSummary && (
        <section className={styles.card}>
          <h2 className={styles.heading}>Recommendation database</h2>
          <p className={styles.muted}>
            Version <strong>{ruleDbSummary.databaseVersion}</strong> ·{" "}
            <strong>{ruleDbSummary.activeRules}</strong> rules
            {ruleDbSummary.verifiedRules > 0 && (
              <>
                {" "}
                · <strong>{ruleDbSummary.verifiedRules}</strong> verified
              </>
            )}
            {ruleDbSummary.communityReportedRules > 0 && (
              <>
                {" "}
                · <strong>{ruleDbSummary.communityReportedRules}</strong> community-reported
              </>
            )}
            . Bundled with the app and works offline.
          </p>
        </section>
      )}

      <section className={styles.card}>
        <h2 className={styles.heading}>Diagnostic export</h2>
        <p className={styles.muted}>
          Creates a local report for troubleshooting. Device serials and your
          Windows user name are redacted, and nothing is sent anywhere.
        </p>

        <div className={styles.row}>
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={onGenerateDiagnostics}
          >
            Generate Redacted Diagnostic Bundle
          </button>
          {diagnosticBundle && (
            <>
              <button
                type="button"
                className={`${styles.button} ${styles.buttonPrimary}`}
                onClick={handleDownloadDiagnostics}
              >
                <IconDownload size={13} />
                <span>Download JSON</span>
              </button>
              <button
                type="button"
                className={styles.button}
                onClick={() => setShowJsonPreview((prev) => !prev)}
              >
                {showJsonPreview ? "Hide Preview" : "Show Preview"}
              </button>
            </>
          )}
        </div>

        {diagnosticBundle && showJsonPreview && (
          <pre className={styles.pre}>
            {JSON.stringify(diagnosticBundle, null, 2)}
          </pre>
        )}
      </section>
    </div>
  );
}
