import { IconCheck, IconRefresh } from "../../components/shared/Icons";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { formatAdbSource, maskSerial } from "../../lib/format";
import type { AdbDevice, AdbStatus } from "../../types/adb";
import styles from "./AdbDevicePanel.module.css";

interface AdbDevicePanelProps {
  customAdbPath: string;
  onCustomAdbPathChange: (value: string) => void;
  adbStatus: AdbStatus | null;
  devices: AdbDevice[];
  selectedSerial: string | null;
  busy: boolean;
  adbChecked: boolean;
  onInstallAdb: () => void;
  onCheckAdb: () => void;
  onRefreshDevices: () => void;
  onSelectDevice: (device: AdbDevice) => void;
}

export function AdbDevicePanel({
  customAdbPath,
  onCustomAdbPathChange,
  adbStatus,
  devices,
  selectedSerial,
  busy,
  adbChecked,
  onInstallAdb,
  onCheckAdb,
  onRefreshDevices,
  onSelectDevice,
}: AdbDevicePanelProps) {
  const adbReady = adbStatus?.available === true;

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.heading}>ADB</h2>
          <div className={styles.row}>
            {adbStatus && (
              <StatusBadge
                tone={adbReady ? "ok" : "warn"}
                icon={adbReady ? <IconCheck size={12} /> : undefined}
              >
                {adbReady ? `Ready · ${adbStatus.adbVersion ?? "version unknown"}` : "Not found"}
              </StatusBadge>
            )}
            <button
              type="button"
              className={styles.button}
              disabled={busy}
              onClick={onCheckAdb}
            >
              <IconRefresh size={13} />
              <span>Check ADB</span>
            </button>
          </div>
        </div>

        {adbChecked && !adbReady && (
          <div className={styles.setupCard}>
            <h3 className={styles.onboardingTitle}>Set up ADB to get started</h3>
            <p className={styles.muted}>
              PRUNIQ talks to your phone through Google's Android platform-tools
              (ADB). One click downloads the official package from Google into
              PRUNIQ's own folder. Nothing is installed system-wide.
            </p>
            <div className={styles.row}>
              <button
                type="button"
                className={`${styles.button} ${styles.buttonPrimary}`}
                disabled={busy}
                onClick={onInstallAdb}
              >
                <IconRefresh size={13} />
                <span>Download &amp; set up ADB</span>
              </button>
            </div>
            <p className={styles.fineprint}>
              Downloaded from dl.google.com. This is the only time PRUNIQ uses the
              internet. By continuing you agree to Google's Android Software
              Development Kit License Agreement (developer.android.com/studio/terms).
            </p>
            <details className={styles.details}>
              <summary className={styles.detailsSummary}>
                I already have adb.exe
              </summary>
              <div className={styles.row}>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Full path to adb.exe"
                  value={customAdbPath}
                  onChange={(e) => onCustomAdbPathChange(e.target.value)}
                  aria-label="Custom ADB executable path"
                />
              </div>
            </details>
          </div>
        )}

        {adbReady && (
          <details className={styles.details}>
            <summary className={styles.detailsSummary}>ADB details</summary>
            <dl className={styles.kvGrid}>
              <dt>Executable</dt>
              <dd>{adbStatus.executablePath ?? "Unavailable"}</dd>
              <dt>Source</dt>
              <dd>{formatAdbSource(adbStatus.source)}</dd>
              <dt>Platform-Tools</dt>
              <dd>{adbStatus.platformToolsVersion ?? "Unavailable"}</dd>
            </dl>
          </details>
        )}
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.heading}>Devices ({devices.length})</h2>
          <button
            type="button"
            className={`${styles.button} ${styles.buttonPrimary}`}
            disabled={busy || !adbReady}
            onClick={onRefreshDevices}
          >
            <IconRefresh size={13} />
            <span>Refresh</span>
          </button>
        </div>

        {devices.length === 0 ? (
          <div className={styles.onboarding}>
            <h3 className={styles.onboardingTitle}>Connect an Android device</h3>
            <ol className={styles.checklist}>
              <li>
                Enable <strong>Developer options</strong> and{" "}
                <strong>USB debugging</strong> in Android Settings.
              </li>
              <li>Connect with a data-capable USB cable.</li>
              <li>
                Unlock the phone and tap <strong>Allow</strong> on the USB
                debugging prompt.
              </li>
              <li>
                Click <strong>Refresh</strong>, then select your device.
              </li>
            </ol>
          </div>
        ) : (
          <ul className={styles.deviceList}>
            {devices.map((device) => {
              const isSelected = device.serial === selectedSerial;
              const isAuthorized = device.state === "authorized";
              const title = device.model ?? device.device ?? "Android device";

              return (
                <li
                  key={device.serial}
                  className={`${styles.deviceItem} ${
                    isSelected ? styles.deviceSelected : ""
                  }`}
                >
                  <div className={styles.deviceMeta}>
                    <span className={styles.deviceName}>{title}</span>
                    <span className={styles.muted}>
                      {maskSerial(device.serial)}
                    </span>
                    {!isAuthorized && device.guidance && (
                      <span className={styles.muted}>{device.guidance}</span>
                    )}
                  </div>

                  <div className={styles.row}>
                    {!isAuthorized && (
                      <StatusBadge tone="warn">{device.rawState}</StatusBadge>
                    )}
                    <button
                      type="button"
                      className={`${styles.button} ${
                        isSelected ? styles.buttonPrimary : ""
                      }`}
                      disabled={busy || !isAuthorized}
                      onClick={() => onSelectDevice(device)}
                    >
                      {isSelected ? "Selected" : "Select"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
