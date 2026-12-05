import { useState, type ReactNode } from "react";
import { IconCheck, IconRefresh } from "../../components/shared/Icons";
import { StatusBadge } from "../../components/shared/StatusBadge";
import { copyText } from "../../lib/clipboard";
import { formatAdbSource } from "../../lib/format";
import type { AdbStatus } from "../../types/adb";
import styles from "./HelpPanel.module.css";

interface HelpPanelProps {
  adbStatus: AdbStatus | null;
  busy: boolean;
  onInstallAdb: () => void;
  onCheckAdb: () => void;
  onRestartAdb: () => void;
  onGoTo: (tab: "devices" | "settings" | "history") => void;
}

function CommandBox({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.command}>
      <code>{text}</code>
      <button
        type="button"
        className={styles.copyButton}
        onClick={() => {
          void copyText(text).then((ok) => {
            setCopied(ok);
            window.setTimeout(() => setCopied(false), 2000);
          });
        }}
      >
        {copied ? <IconCheck size={12} /> : null}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.topic}>
      <summary className={styles.topicTitle}>{title}</summary>
      <div className={styles.topicBody}>{children}</div>
    </details>
  );
}

export function HelpPanel({
  adbStatus,
  busy,
  onInstallAdb,
  onCheckAdb,
  onRestartAdb,
  onGoTo,
}: HelpPanelProps) {
  const adbReady = adbStatus?.available === true;

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <h2 className={styles.heading}>Getting started</h2>
        <ol className={styles.steps}>
          <li>
            <strong>Set up ADB</strong>, the tool PRUNIQ uses to talk to your phone. It takes one click (see below).
          </li>
          <li>
            <strong>Prepare your phone:</strong> turn on Developer options and USB debugging.
          </li>
          <li>
            <strong>Connect it with a USB cable</strong>, unlock it and tap <strong>Allow</strong>.
          </li>
          <li>
            Open <strong>Devices</strong>, pick your phone, then review and disable apps from{" "}
            <strong>Applications</strong>. Everything can be undone.
          </li>
        </ol>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2 className={styles.heading}>ADB setup</h2>
          <StatusBadge tone={adbReady ? "ok" : "warn"}>
            {adbReady ? "ADB ready" : "ADB not set up"}
          </StatusBadge>
        </div>

        {adbReady ? (
          <p className={styles.muted}>
            ADB is working{adbStatus ? ` (${formatAdbSource(adbStatus.source)})` : ""}. If your phone is
            not showing up or says offline, try restarting ADB.
          </p>
        ) : (
          <p className={styles.muted}>
            PRUNIQ needs Google's Android platform-tools (ADB). The easiest way is to let PRUNIQ download
            Google's official package for you. It is saved in PRUNIQ's own folder and nothing is installed
            system-wide.
          </p>
        )}

        <div className={styles.actions}>
          {!adbReady && (
            <button
              type="button"
              className={`${styles.button} ${styles.buttonPrimary}`}
              disabled={busy}
              onClick={onInstallAdb}
            >
              <IconRefresh size={13} />
              <span>Download &amp; set up ADB</span>
            </button>
          )}
          {adbReady && (
            <button type="button" className={styles.button} disabled={busy} onClick={onRestartAdb}>
              <IconRefresh size={13} />
              <span>Restart ADB</span>
            </button>
          )}
          <button type="button" className={styles.button} disabled={busy} onClick={onCheckAdb}>
            Check again
          </button>
        </div>

        {!adbReady && (
          <p className={styles.fineprint}>
            Downloaded from dl.google.com. This is the only time PRUNIQ uses the internet. By downloading you
            agree to Google's Android Software Development Kit License Agreement
            (developer.android.com/studio/terms).
          </p>
        )}

        <Topic title="Install ADB yourself instead">
          <p>Use this if the download is blocked on your network or you prefer to manage ADB yourself.</p>
          <ol>
            <li>
              Open PowerShell and run:
              <CommandBox text="winget install -e --id Google.PlatformTools" />
            </li>
            <li>
              Or download <em>SDK Platform-Tools for Windows</em> from developer.android.com/tools/releases/platform-tools,
              extract the zip, and note the full path to <code>adb.exe</code>.
            </li>
            <li>
              Either add the extracted folder to your Windows <code>PATH</code>, or paste the full path to{" "}
              <code>adb.exe</code> into <strong>Settings</strong> (Custom ADB executable path).
            </li>
            <li>
              Come back and click <strong>Check again</strong>. If you already have ADB, PRUNIQ always uses yours
              before its own download.
            </li>
          </ol>
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={() => onGoTo("settings")}>
              Open Settings
            </button>
          </div>
        </Topic>
      </section>

      <section className={styles.card}>
        <h2 className={styles.heading}>Prepare your phone</h2>
        <ol className={styles.steps}>
          <li>
            Open <strong>Settings → About phone</strong> and tap <strong>Build number</strong> seven times
            (on some phones it is under <em>Software information</em>). Enter your PIN if asked.
          </li>
          <li>
            Open <strong>Settings → System → Developer options</strong> (or search for it) and turn on{" "}
            <strong>USB debugging</strong>.
          </li>
          <li>
            Connect the phone with a data-capable USB cable. Pull down the notification shade and set the USB mode
            to <strong>File transfer</strong>, not "Charging only".
          </li>
          <li>
            Unlock the phone and tap <strong>Allow</strong> on the "Allow USB debugging?" prompt. Tick{" "}
            <em>Always allow from this computer</em> so you are not asked again.
          </li>
        </ol>
      </section>

      <section className={styles.card}>
        <h2 className={styles.heading}>Troubleshooting</h2>

        <Topic title="My phone does not appear in the list">
          <ul>
            <li>Use a different USB cable. Many cables only charge. Try another USB port, ideally directly on the PC.</li>
            <li>Set the USB mode to <strong>File transfer</strong> and make sure <strong>USB debugging</strong> is on.</li>
            <li>Unlock the phone and look for the "Allow USB debugging?" prompt.</li>
            <li>
              In Developer options, choose <strong>Revoke USB debugging authorisations</strong>, unplug, replug and
              allow again.
            </li>
            <li>
              Install your phone maker's USB driver on Windows (Samsung USB Driver, Xiaomi USB driver, or the Google USB
              Driver for Pixel and other phones). In Windows Device Manager the phone should appear as an
              "Android" or "ADB" interface without a yellow warning icon.
            </li>
            <li>Click <strong>Restart ADB</strong> in the ADB setup section above, then <strong>Refresh</strong> on Devices.</li>
          </ul>
        </Topic>

        <Topic title='The phone says "unauthorized"'>
          <p>
            The phone has not approved this computer yet. Unlock it and tap <strong>Allow</strong> on the USB
            debugging prompt. If no prompt appears, revoke USB debugging authorisations in Developer options and
            reconnect the cable.
          </p>
        </Topic>

        <Topic title='The phone says "offline"'>
          <p>
            Unplug and replug the cable, then click <strong>Restart ADB</strong>. If it persists, turn USB debugging
            off and on again on the phone.
          </p>
        </Topic>

        <Topic title='"Cannot connect to daemon" or "failed to start daemon"'>
          <ul>
            <li>PRUNIQ starts ADB for you and retries automatically, so this usually clears up on its own. Click <strong>Refresh</strong> once.</li>
            <li>
              If it keeps happening, another program may be using ADB's port (5037): close Android Studio, phone
              manager software such as Smart Switch or Mi PC Suite, and any other tool that uses ADB. Then click{" "}
              <strong>Restart ADB</strong>.
            </li>
            <li>
              If Windows Firewall or your antivirus asks about <code>adb.exe</code>, allow it. It only talks to your
              own computer.
            </li>
          </ul>
        </Topic>

        <Topic title="The ADB download failed">
          <ul>
            <li>Check your internet connection. Some company or school networks and antivirus tools block the download.</li>
            <li>Try again in a minute, then use <strong>Install ADB yourself instead</strong> above if it keeps failing.</li>
          </ul>
        </Topic>

        <Topic title="An app would not disable, or the result is uncertain">
          <ul>
            <li>Core Android components, your launcher and your keyboard are protected on purpose.</li>
            <li>Some phone makers block disabling certain system apps. Those apps simply stay enabled.</li>
            <li>
              If the cable was unplugged mid-change, open <strong>History &amp; Undo</strong> and choose{" "}
              <strong>Verify Live State</strong> on that entry.
            </li>
          </ul>
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={() => onGoTo("history")}>
              Open History &amp; Undo
            </button>
          </div>
        </Topic>

        <Topic title="I disabled something and my phone behaves oddly">
          <ul>
            <li>
              Open <strong>History &amp; Undo</strong> and use <strong>Undo last</strong>, or select the app in{" "}
              <strong>Applications</strong> and choose <strong>Restore original</strong>.
            </li>
            <li>
              Or enable it on the phone: Settings → Apps → show disabled apps → pick the app → <strong>Enable</strong>.
            </li>
          </ul>
        </Topic>

        <Topic title="There is more than one user or a work profile">
          <p>
            Open <strong>Device</strong> and choose which Android user profile PRUNIQ should manage. Changes only
            affect the profile you choose.
          </p>
        </Topic>

        <Topic title="Windows warned me when installing PRUNIQ">
          <p>
            PRUNIQ's installer is not code-signed yet, so SmartScreen may show "Windows protected your PC". Choose{" "}
            <strong>More info</strong> then <strong>Run anyway</strong>. You can compare the file's SHA-256 hash with{" "}
            <code>SHA256SUMS.txt</code> on the GitHub release page.
          </p>
        </Topic>

        <Topic title="Where does PRUNIQ keep its files?">
          <p>
            Settings, history and snapshots live in <code>%APPDATA%\io.github.shaheeralii.pruniq</code>, together with
            the ADB download (<code>platform-tools</code>). Deleting that folder removes everything PRUNIQ stored.
            Nothing is sent anywhere.
          </p>
        </Topic>
      </section>

      <section className={styles.card}>
        <h2 className={styles.heading}>Still stuck?</h2>
        <p className={styles.muted}>
          Open <strong>Settings</strong> and create a redacted diagnostic report. Device serials and your Windows user
          name are removed. You can attach it to a report at github.com/shaheeralii/PRUNIQ/issues.
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={() => onGoTo("settings")}>
            Open Settings
          </button>
          <button type="button" className={styles.button} onClick={() => onGoTo("devices")}>
            Back to Devices
          </button>
        </div>
      </section>
    </div>
  );
}
