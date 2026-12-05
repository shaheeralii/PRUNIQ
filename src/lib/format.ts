import type { BadgeTone } from "../components/shared/StatusBadge";
import type { CommandSupport, SupportTier } from "../types/device";
import type {
  ConfiguredPackageState,
  EffectivePackageState,
  InstallPartition,
  InstalledPackage,
  PackageOrigin,
} from "../types/packages";
import type {
  ConfidenceLevel,
  MatchScope,
  PackageRecommendation,
  RiskClassification,
  VerificationStatus,
} from "../types/rules";

export function formatKb(kb: number | null | undefined): string {
  if (kb === null || kb === undefined || Number.isNaN(kb)) {
    return "Unavailable";
  }
  if (kb >= 1024 * 1024) {
    return `${(kb / (1024 * 1024)).toFixed(2)} GB`;
  }
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(1)} MB`;
  }
  return `${kb} KB`;
}

export function formatOrigin(origin: PackageOrigin): string {
  switch (origin) {
    case "system":
      return "System";
    case "oem":
      return "OEM";
    case "google":
      return "Google";
    case "third_party":
      return "Third-Party";
    case "unknown":
      return "Unknown";
  }
}

export function formatPartition(partition: InstallPartition): string {
  switch (partition) {
    case "system":
      return "/system";
    case "system_ext":
      return "/system_ext";
    case "product":
      return "/product";
    case "vendor":
      return "/vendor";
    case "odm":
      return "/odm";
    case "apex":
      return "/apex";
    case "data":
      return "/data";
    case "other":
      return "Other";
    case "unknown":
      return "Unknown";
  }
}

export function formatEffectiveState(state: EffectivePackageState): string {
  switch (state) {
    case "enabled":
      return "Enabled";
    case "disabled":
      return "Disabled";
    case "unknown":
      return "Unknown";
  }
}

export function formatConfiguredState(
  state: ConfiguredPackageState,
  code: number | null,
): string {
  const name = (() => {
    switch (state) {
      case "default":
        return "DEFAULT";
      case "enabled":
        return "ENABLED";
      case "disabled":
        return "DISABLED";
      case "disabled_user":
        return "DISABLED_USER";
      case "disabled_until_used":
        return "DISABLED_UNTIL_USED";
      case "unknown":
        return "UNKNOWN";
    }
  })();
  return code !== null ? `${name} (${code})` : name;
}

export function formatSupportTier(tier: SupportTier): string {
  switch (tier) {
    case "primary":
      return "Primary range (API 21+)";
    case "exploratory_legacy":
      return "Exploratory legacy range (API 19-20)";
    case "below_exploratory":
      return "Below exploratory range (< API 19)";
    case "unknown":
      return "Unknown API level";
  }
}

export function formatCommandSupport(support: CommandSupport): string {
  switch (support) {
    case "supported":
      return "Supported";
    case "unsupported":
      return "Not listed";
    case "unknown":
      return "Unknown";
  }
}

export function formatRisk(risk: RiskClassification): string {
  switch (risk) {
    case "recommended_to_disable":
      return "Recommended to Disable";
    case "caution":
      return "Caution";
    case "do_not_disable":
      return "Do Not Disable";
    case "unknown_unverified":
      return "Unknown / Unverified";
  }
}

export function riskTone(risk: RiskClassification): BadgeTone {
  switch (risk) {
    case "recommended_to_disable":
      return "ok";
    case "caution":
      return "warn";
    case "do_not_disable":
      return "error";
    case "unknown_unverified":
      return "neutral";
  }
}

export function formatMatchScope(scope: MatchScope): string {
  switch (scope) {
    case "exact_device":
      return "Exact device rule";
    case "manufacturer":
      return "Manufacturer rule";
    case "android_version":
      return "Android API-range rule";
    case "general":
      return "General Android rule";
    case "unknown":
      return "No matching rule";
  }
}

export function formatVerificationStatus(
  status: VerificationStatus | null,
): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "community_reported":
      return "Community reported";
    case "draft":
      return "Draft";
    case "deprecated":
      return "Deprecated";
    case null:
      return "Unverified";
  }
}

export function formatConfidence(confidence: ConfidenceLevel): string {
  switch (confidence) {
    case "high":
      return "High";
    case "medium":
      return "Medium";
    case "low":
      return "Low";
    case "unverified":
      return "Unverified";
  }
}

export interface ClientPackageFilter {
  search: string;
  origin: PackageOrigin | "all";
  state: EffectivePackageState | "all";
  partition: InstallPartition | "all";
  risk: RiskClassification | "all";
  updatedSystemOnly: boolean;
}

export function filterInstalledPackages(
  packages: InstalledPackage[],
  filter: ClientPackageFilter,
  recommendations: Record<string, PackageRecommendation>,
): InstalledPackage[] {
  const needle = filter.search.trim().toLowerCase();

  return packages.filter((pkg) => {
    if (needle.length > 0) {
      const matchName = pkg.packageName.toLowerCase().includes(needle);
      const matchLabel = pkg.label.toLowerCase().includes(needle);
      if (!matchName && !matchLabel) {
        return false;
      }
    }
    if (filter.origin !== "all" && pkg.origin !== filter.origin) {
      return false;
    }
    if (filter.state !== "all" && pkg.effectiveState !== filter.state) {
      return false;
    }
    if (filter.partition !== "all" && pkg.partition !== filter.partition) {
      return false;
    }
    if (filter.risk !== "all") {
      const pkgRisk: RiskClassification =
        recommendations[pkg.packageName]?.risk ?? "unknown_unverified";
      if (pkgRisk !== filter.risk) {
        return false;
      }
    }
    if (filter.updatedSystemOnly && !pkg.isUpdatedSystem) {
      return false;
    }
    return true;
  });
}

/** Shortens an ADB serial for display so the full identifier is never shown on screen. */
export function maskSerial(serial: string): string {
  if (serial.length <= 4) {
    return "••••";
  }
  return `••••${serial.slice(-4)}`;
}

/** Plain-language label for where the ADB executable came from. */
export function formatAdbSource(source: "custom" | "path" | "app_managed" | "not_found"): string {
  switch (source) {
    case "custom":
      return "Custom path";
    case "path":
      return "System PATH";
    case "app_managed":
      return "Downloaded by PRUNIQ";
    default:
      return "Not found";
  }
}

export function formatMhz(mhz: number): string {
  return mhz >= 1000 ? `${parseFloat((mhz / 1000).toFixed(2))} GHz` : `${mhz} MHz`;
}

/** "2 × 2.4 GHz + 6 × 1.8 GHz" */
export function formatClusters(clusters: { maxMhz: number; cores: number }[]): string {
  return clusters.map((c) => `${c.cores} × ${formatMhz(c.maxMhz)}`).join(" + ");
}

export function formatRefreshRates(rates: number[]): string {
  return `${rates.join(" / ")} Hz`;
}

export function formatBatteryHealth(health: string): string {
  switch (health) {
    case "good":
      return "Good";
    case "overheat":
      return "Overheating";
    case "dead":
      return "Dead";
    case "over_voltage":
      return "Over voltage";
    case "failure":
      return "Failure";
    case "cold":
      return "Cold";
    default:
      return "Unknown";
  }
}

export function formatBatteryStatus(status: string): string {
  switch (status) {
    case "charging":
      return "Charging";
    case "discharging":
      return "Discharging";
    case "not_charging":
      return "Not charging";
    case "full":
      return "Full";
    default:
      return "Unknown";
  }
}

export function formatChargingSource(source: string): string {
  switch (source) {
    case "ac":
      return "AC adapter";
    case "usb":
      return "USB";
    case "wireless":
      return "Wireless";
    default:
      return "Not plugged in";
  }
}

/** Storage as sold, estimated from the usable partition size (for example 106.8 GB -> "128 GB"). */
export function formatMarketedStorage(totalKb: number | null | undefined): string | null {
  if (!totalKb || totalKb <= 0) {
    return null;
  }
  const gb = totalKb / (1024 * 1024);
  const size = [8, 16, 32, 64, 128, 256, 512, 1024, 2048].find((s) => s >= gb);
  if (size === undefined) {
    return null;
  }
  return size >= 1024 ? `${size / 1024} TB` : `${size} GB`;
}

/** RAM as sold, estimated from the usable amount (for example 5.4 GB -> "6 GB"). */
export function formatMarketedRam(totalKb: number | null | undefined): string | null {
  if (!totalKb || totalKb <= 0) {
    return null;
  }
  const gb = totalKb / (1024 * 1024);
  const size = [1, 2, 3, 4, 6, 8, 12, 16, 18, 24, 32].find((s) => s >= gb);
  return size === undefined ? null : `${size} GB`;
}
