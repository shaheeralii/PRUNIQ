import { describe, expect, it } from "vitest";
import {
  formatClusters,
  formatMarketedRam,
  formatMarketedStorage,
  formatMhz,
  formatRefreshRates,
} from "../../lib/format";
import type { DeviceSpecs } from "../../types/device";
import { buildSpecSections, deviceDisplayName, specsToText } from "./specSections";

function sampleSpecs(): DeviceSpecs {
  return {
    serial: "R58M91234AB",
    warnings: [],
    identification: {
      manufacturer: "samsung",
      model: "SM-A528B",
      codename: "a52sxq",
      product: "a52sxqxx",
      androidVersion: "14",
      apiLevel: 34,
      rawApiLevel: "34",
      buildNumber: "UP1A.231005.007",
      buildFingerprint: "samsung/a52sxqxx/a52sxq:14",
      securityPatch: "2026-05-01",
      kernelVersion: "5.4.254",
      brand: "samsung",
      marketingName: "Galaxy A52s 5G",
      osSkin: "One UI 6.1",
      bootloaderLocked: true,
      encryption: "Encrypted (file-based)",
      trebleEnabled: true,
      selinux: "Enforcing",
    },
    hardware: {
      cpu: {
        architecture: "arm64-v8a",
        supportedAbis: ["arm64-v8a", "armeabi-v7a"],
        model: null,
        coreCount: 8,
        soc: "Qualcomm SM7325",
        gpu: "Qualcomm Adreno (TM) 618",
        clusters: [
          { maxMhz: 2400, cores: 2 },
          { maxMhz: 1800, cores: 6 },
        ],
      },
      memory: { totalKb: 5632000, availableKb: 2100000, freeKb: 400000, cachedKb: 1500000, swapTotalKb: 2097148 },
      internalStorage: { mountPoint: "/data", totalKb: 112000000, usedKb: 64000000, availableKb: 48000000, usePercent: 57 },
      display: { physicalSize: "1080x2400", overrideSize: null, physicalDensity: 420, overrideDensity: null, refreshRatesHz: [60, 120] },
      battery: { level: 82, scale: 100, temperatureC: 31, status: "discharging", chargingSource: "none", health: "good", voltageMv: 4123, technology: "Li-ion", cycleCount: 212 },
    },
  };
}

describe("device spec formatting", () => {
  it("formats frequencies, clusters and refresh rates", () => {
    expect(formatMhz(2400)).toBe("2.4 GHz");
    expect(formatMhz(2840)).toBe("2.84 GHz");
    expect(formatMhz(800)).toBe("800 MHz");
    expect(
      formatClusters([
        { maxMhz: 2400, cores: 2 },
        { maxMhz: 1800, cores: 6 },
      ]),
    ).toBe("2 × 2.4 GHz + 6 × 1.8 GHz");
    expect(formatRefreshRates([60, 90, 120])).toBe("60 / 90 / 120 Hz");
  });

  it("estimates the capacity a phone was sold with", () => {
    expect(formatMarketedStorage(112000000)).toBe("128 GB");
    expect(formatMarketedStorage(55000000)).toBe("64 GB");
    expect(formatMarketedStorage(null)).toBeNull();
    expect(formatMarketedRam(5632000)).toBe("6 GB");
    expect(formatMarketedRam(7800000)).toBe("8 GB");
  });
});

describe("buildSpecSections", () => {
  it("builds labelled sections from full specs", () => {
    const sections = buildSpecSections(sampleSpecs());
    const ids = sections.map((s) => s.id);
    expect(ids).toEqual(["processor", "memory", "storage", "display", "battery", "software", "security"]);

    const processor = sections.find((s) => s.id === "processor")!;
    expect(processor.rows.find((r) => r.label === "CPU cores")?.value).toBe("8 (2 × 2.4 GHz + 6 × 1.8 GHz)");
    expect(processor.rows.find((r) => r.label === "GPU")?.value).toBe("Qualcomm Adreno (TM) 618");

    const battery = sections.find((s) => s.id === "battery")!;
    expect(battery.meter?.pct).toBe(82);
    expect(battery.rows.find((r) => r.label === "Voltage")?.value).toBe("4.12 V");
    expect(battery.rows.find((r) => r.label === "Health")?.value).toBe("Good");

    const security = sections.find((s) => s.id === "security")!;
    expect(security.rows.find((r) => r.label === "Bootloader")?.value).toBe("Locked");
    expect(security.rows.find((r) => r.label === "Project Treble")?.value).toBe("Yes");
  });

  it("omits details the phone did not report instead of showing blanks", () => {
    const specs = sampleSpecs();
    specs.hardware.cpu.gpu = null;
    specs.hardware.cpu.clusters = [];
    specs.hardware.battery = { level: null, scale: null, temperatureC: null, status: null, chargingSource: null };
    specs.identification.selinux = null;
    const sections = buildSpecSections(specs);
    expect(sections.find((s) => s.id === "battery")).toBeUndefined();
    const processor = sections.find((s) => s.id === "processor")!;
    expect(processor.rows.find((r) => r.label === "GPU")).toBeUndefined();
    expect(processor.rows.find((r) => r.label === "CPU cores")?.value).toBe("8");
  });

  it("names the device and exports a text report without the serial", () => {
    const specs = sampleSpecs();
    expect(deviceDisplayName(specs)).toBe("Galaxy A52s 5G");
    const text = specsToText(specs);
    expect(text).toContain("Galaxy A52s 5G");
    expect(text).toContain("PROCESSOR & GRAPHICS");
    expect(text).toContain("Chipset: Qualcomm SM7325");
    expect(text).not.toContain("R58M91234AB");
  });
});
