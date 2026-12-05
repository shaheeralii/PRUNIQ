import {
  formatBatteryHealth,
  formatBatteryStatus,
  formatChargingSource,
  formatClusters,
  formatKb,
  formatMarketedRam,
  formatMarketedStorage,
  formatRefreshRates,
} from "../../lib/format";
import type { DeviceSpecs } from "../../types/device";

export interface SpecRow {
  label: string;
  value: string;
}

export interface SpecSection {
  id: string;
  title: string;
  rows: SpecRow[];
  /** Optional usage meter (0-100) shown above the rows. */
  meter?: { label: string; pct: number };
}

type Cell = string | number | null | undefined | false;

function row(label: string, value: Cell): SpecRow | null {
  if (value === null || value === undefined || value === false || value === "") {
    return null;
  }
  return { label, value: String(value) };
}

function compact(rows: (SpecRow | null)[]): SpecRow[] {
  return rows.filter((r): r is SpecRow => r !== null);
}

function yesNo(value: boolean | null | undefined): string | null {
  return value === null || value === undefined ? null : value ? "Yes" : "No";
}

function capitalize(value: string | null | undefined): string | null {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : null;
}

export function deviceDisplayName(specs: DeviceSpecs): string {
  const id = specs.identification;
  if (id.marketingName) {
    return id.marketingName;
  }
  const parts = [id.manufacturer, id.model].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : "Connected device";
}

function usedPct(total: number | null, free: number | null): number | null {
  if (!total || total <= 0 || free === null) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(((total - free) / total) * 100)));
}

/** Turns the raw specs into labelled rows, leaving out anything the phone did not report. */
export function buildSpecSections(specs: DeviceSpecs): SpecSection[] {
  const id = specs.identification;
  const hw = specs.hardware;
  const cpu = hw.cpu;
  const clusters = cpu.clusters ?? [];
  const sections: SpecSection[] = [];

  const coreText =
    cpu.coreCount !== null
      ? clusters.length > 0
        ? `${cpu.coreCount} (${formatClusters(clusters)})`
        : String(cpu.coreCount)
      : null;
  sections.push({
    id: "processor",
    title: "Processor & graphics",
    rows: compact([
      row("Chipset", cpu.soc ?? cpu.model),
      row("CPU cores", coreText),
      row("GPU", cpu.gpu),
      row("Architecture", cpu.architecture),
      row("Supported ABIs", cpu.supportedAbis.length > 0 && cpu.supportedAbis.join(", ")),
      row("Board", cpu.board),
    ]),
  });

  const ramPct = usedPct(hw.memory.totalKb, hw.memory.availableKb);
  sections.push({
    id: "memory",
    title: "Memory",
    meter:
      ramPct !== null
        ? {
            label: `${ramPct}% in use (estimated)`,
            pct: ramPct,
          }
        : undefined,
    rows: compact([
      row("Total RAM", hw.memory.totalKb !== null && formatKb(hw.memory.totalKb)),
      row("Sold as", formatMarketedRam(hw.memory.totalKb)),
      row("Available now", hw.memory.availableKb !== null && formatKb(hw.memory.availableKb)),
      row(
        "Swap (virtual RAM)",
        hw.memory.swapTotalKb ? formatKb(hw.memory.swapTotalKb) : null,
      ),
    ]),
  });

  const store = hw.internalStorage;
  const storePct = usedPct(store.totalKb, store.availableKb);
  sections.push({
    id: "storage",
    title: "Storage",
    meter:
      storePct !== null
        ? { label: `${storePct}% used`, pct: storePct }
        : undefined,
    rows: compact([
      row("Usable capacity", store.totalKb !== null && formatKb(store.totalKb)),
      row("Sold as", formatMarketedStorage(store.totalKb)),
      row("Used", store.usedKb !== null && formatKb(store.usedKb)),
      row("Free", store.availableKb !== null && formatKb(store.availableKb)),
    ]),
  });

  const display = hw.display;
  const rates = display.refreshRatesHz ?? [];
  sections.push({
    id: "display",
    title: "Display",
    rows: compact([
      row("Resolution", display.overrideSize ?? display.physicalSize),
      row(
        "Native resolution",
        display.overrideSize && display.physicalSize !== display.overrideSize
          ? display.physicalSize
          : null,
      ),
      row(
        "Density",
        (display.overrideDensity ?? display.physicalDensity) !== null
          ? `${display.overrideDensity ?? display.physicalDensity} dpi`
          : null,
      ),
      row("Refresh rates", rates.length > 0 && formatRefreshRates(rates)),
    ]),
  });

  const batt = hw.battery;
  sections.push({
    id: "battery",
    title: "Battery",
    meter:
      batt.level !== null ? { label: `${batt.level}%`, pct: batt.level } : undefined,
    rows: compact([
      row("Status", batt.status && formatBatteryStatus(batt.status)),
      row("Power source", batt.chargingSource && formatChargingSource(batt.chargingSource)),
      row("Health", batt.health && formatBatteryHealth(batt.health)),
      row("Temperature", batt.temperatureC !== null && `${batt.temperatureC.toFixed(1)} °C`),
      row(
        "Voltage",
        batt.voltageMv ? `${(batt.voltageMv / 1000).toFixed(2)} V` : null,
      ),
      row("Technology", batt.technology),
      row("Charge cycles", batt.cycleCount),
    ]),
  });

  sections.push({
    id: "software",
    title: "Software",
    rows: compact([
      row(
        "Android",
        id.androidVersion &&
          `${id.androidVersion}${id.apiLevel !== null ? ` (API ${id.apiLevel})` : ""}`,
      ),
      row("Skin", id.osSkin),
      row("Shipped with", id.firstApiLevel ? `API ${id.firstApiLevel}` : null),
      row("Security patch", id.securityPatch),
      row("Build number", id.buildNumber),
      row("Build date", id.buildDate),
      row("Kernel", id.kernelVersion),
      row("Bootloader version", id.bootloader),
      row("Baseband", id.baseband),
    ]),
  });

  sections.push({
    id: "security",
    title: "Security",
    rows: compact([
      row(
        "Bootloader",
        id.bootloaderLocked === null || id.bootloaderLocked === undefined
          ? null
          : id.bootloaderLocked
            ? "Locked"
            : "Unlocked",
      ),
      row("Verified boot", capitalize(id.verifiedBootState)),
      row("Encryption", id.encryption),
      row("SELinux", id.selinux),
      row("Project Treble", yesNo(id.trebleEnabled)),
    ]),
  });

  return sections.filter((s) => s.rows.length > 0);
}

/** Plain-text report for sharing. Never includes the serial number. */
export function specsToText(specs: DeviceSpecs): string {
  const id = specs.identification;
  const lines: string[] = [deviceDisplayName(specs)];
  const model = [id.brand ?? id.manufacturer, id.model].filter(Boolean).join(" ");
  if (model) {
    lines.push(model + (id.codename ? ` (${id.codename})` : ""));
  }
  for (const section of buildSpecSections(specs)) {
    lines.push("", section.title.toUpperCase());
    for (const r of section.rows) {
      lines.push(`${r.label}: ${r.value}`);
    }
  }
  return lines.join("\n");
}
