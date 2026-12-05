# PRUNIQ Usage Guide

## 1. Prepare your phone

1. Open **Settings → About phone** and tap **Build number** seven times to unlock **Developer options**.
2. Open **Settings → Developer options** and turn on **USB debugging**.
3. Connect the phone to your PC with a data-capable USB cable, unlock it, and tap **Allow** on the USB debugging prompt.

> Wireless debugging is not supported. Use a USB cable.

## 2. Set up ADB and select your phone

1. Open **Devices**. If PRUNIQ cannot find ADB, click **Download & set up ADB**. If you already have ADB, PRUNIQ uses it automatically (a path you enter, then `PATH`, then PRUNIQ's own downloaded copy).
2. Click **Refresh** and choose your phone with **Select**. Phones that show `unauthorized` need you to tap **Allow** on the phone first.
3. PRUNIQ opens **Applications** and scans automatically. You can turn this off in **Settings**.

## 3. Review the device

**Device** shows detailed, read-only specs grouped into Processor & graphics, Memory, Storage, Display, Battery, Software and Security. Details a phone does not report are simply left out. **Copy specs** copies a plain-text report (without the serial number). **Technical details** has identifiers and which package commands your phone supports.

If the phone has more than one Android user profile (or none could be detected), pick the profile PRUNIQ should work on. PRUNIQ never assumes User 0.

## 4. Browse and review apps

In **Applications**:

- Search by name or package ID (press `/` to jump to the search box).
- Filter by recommendation (Recommended, Caution, Do not disable, Unknown) and by state (Any, Enabled, Disabled). **Filters** adds origin, partition and updated-system-app filters.
- Select an app to see what it does, what stops working if you disable it, and how reliable the recommendation is.

The recommendations are community-reported and have not been tested on a device by the maintainers, so treat them as guidance and check anything you are unsure about. An app with no recommendation shows as **Unknown** and is never treated as safe to disable.

## 5. Disable, enable and undo

1. Use **Disable** or **Enable** on a single app, or tick several apps and use the bar above the list.
2. A confirmation dialog shows exactly what will change. Core Android components and your active launcher and keyboard are blocked automatically.
3. Before every change PRUNIQ saves the app's original state and a snapshot, then checks on the phone that the change really happened.
4. Use **Undo last** or **Restore original** to go back. Under **Technical details**, **Reset to Android default state** restores an app's factory state where the phone supports it.

PRUNIQ is honest about restoring: it tells you when the original state can only be matched in effect rather than exactly (a limit of using ADB without root).

## 6. Help inside the app

The **Help** page covers ADB setup (including installing ADB yourself), preparing your phone and fixing common problems such as a phone that does not appear, `unauthorized` or `offline` devices and ADB start-up errors. It also has a **Restart ADB** button. Error messages include a **Troubleshoot** button that opens it.

## 7. If something goes wrong

PRUNIQ never retries a change that timed out or was interrupted by a disconnect.

1. Open **History & Undo**. Interrupted entries are marked `uncertain_timeout`.
2. Reconnect and select the phone, then click **Verify Live State** on that entry.
3. PRUNIQ reads the real state from the phone and updates the entry.

## 8. Memory and storage checks

**Memory & Storage** takes read-only RAM snapshots you can compare, and shows how full each partition is. These checks never kill or stop apps.

- Android uses free RAM for caching, so free memory moves around naturally and disabling an app does not guarantee more of it.
- Disabling a preinstalled app does not delete its files from the read-only system partitions, so it frees little or no storage.

## 9. Settings

**Settings** lets you set your own `adb.exe` path, turn automatic scanning on or off, see the rule database version, and create a redacted diagnostic report for troubleshooting (serials and your Windows user name are removed, and nothing is sent anywhere).
