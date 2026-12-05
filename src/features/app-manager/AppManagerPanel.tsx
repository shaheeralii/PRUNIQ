import { useEffect, useMemo, useRef, useState } from "react";
import { AlertBanner } from "../../components/feedback/AlertBanner";
import {
  IconAlert,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconFilter,
  IconHelp,
  IconLock,
  IconOctagon,
  IconRefresh,
  IconSearch,
} from "../../components/shared/Icons";
import { StatusBadge, type BadgeTone } from "../../components/shared/StatusBadge";
import {
  filterInstalledPackages,
  formatConfidence,
  formatConfiguredState,
  formatEffectiveState,
  formatMatchScope,
  formatOrigin,
  formatPartition,
  formatRisk,
  formatVerificationStatus,
  riskTone,
  type ClientPackageFilter,
} from "../../lib/format";
import type {
  BulkOperationResult,
  DeviceProtectionProfile,
  OperationStatus,
  PackageAction,
  PackageActionRequest,
  PackageSnapshotStatus,
  RestorationFidelity,
} from "../../types/operations";
import type {
  EffectivePackageState,
  InstallPartition,
  InstalledPackage,
  PackageDetails,
  PackageInventory,
  PackageOrigin,
} from "../../types/packages";
import type {
  PackageRecommendation,
  RiskClassification,
  RuleDatabaseSummary,
} from "../../types/rules";
import styles from "./AppManagerPanel.module.css";

interface AppManagerPanelProps {
  selectedSerial: string | null;
  selectedUserId: number | null;
  defaultStateSupported: boolean;
  inventory: PackageInventory | null;
  ruleDbSummary: RuleDatabaseSummary | null;
  recommendations: Record<string, PackageRecommendation>;
  protections: DeviceProtectionProfile | null;
  snapshots: Record<string, PackageSnapshotStatus>;
  lastOperationResult: BulkOperationResult | null;
  selectedPackageName: string | null;
  packageDetails: PackageDetails | null;
  busy: boolean;
  inspectingPackage: boolean;
  onScanPackages: () => void;
  onSelectPackage: (pkg: InstalledPackage) => void;
  onInspectPackageDetails: (packageName: string) => void;
  onRequestOperations: (items: PackageActionRequest[]) => void;
  onDismissLastResult: () => void;
  onGoToDevices: () => void;
}

const DEFAULT_FILTER: ClientPackageFilter = {
  search: "",
  origin: "all",
  state: "all",
  partition: "all",
  risk: "all",
  updatedSystemOnly: false,
};

const RISK_CHIPS: { value: RiskClassification | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "recommended_to_disable", label: "Recommended" },
  { value: "caution", label: "Caution" },
  { value: "do_not_disable", label: "Do not disable" },
  { value: "unknown_unverified", label: "Unknown" },
];

const STATE_OPTIONS: { value: EffectivePackageState | "all"; label: string }[] = [
  { value: "all", label: "Any" },
  { value: "enabled", label: "Enabled" },
  { value: "disabled", label: "Disabled" },
];

function isProtectedInProfile(
  packageName: string,
  profile: DeviceProtectionProfile | null,
): boolean {
  if (!profile) {
    return false;
  }
  if (profile.immutablePackages.includes(packageName)) {
    return true;
  }
  if (profile.activeLauncher === packageName) {
    return true;
  }
  if (
    profile.usableLaunchers.length === 1 &&
    profile.usableLaunchers[0] === packageName
  ) {
    return true;
  }
  if (profile.activeKeyboard === packageName) {
    return true;
  }
  if (
    profile.enabledKeyboards.length === 1 &&
    profile.enabledKeyboards[0] === packageName
  ) {
    return true;
  }
  return false;
}

function statusTone(status: OperationStatus): BadgeTone {
  switch (status) {
    case "succeeded":
      return "ok";
    case "no_op":
      return "neutral";
    case "uncertain_timeout":
    case "blocked_by_protection":
    case "unsupported":
      return "warn";
    case "failed":
    case "verification_mismatch":
      return "error";
  }
}

function riskIcon(risk: RiskClassification) {
  switch (risk) {
    case "recommended_to_disable":
      return <IconCheck size={12} />;
    case "caution":
      return <IconAlert size={12} />;
    case "do_not_disable":
      return <IconOctagon size={12} />;
    case "unknown_unverified":
      return <IconHelp size={12} />;
  }
}

function formatFidelity(fidelity: RestorationFidelity): string {
  switch (fidelity) {
    case "not_applicable":
      return "N/A";
    case "exact":
      return "Exact restoration";
    case "effective_match_only":
      return "Effective state match only";
    case "unverified":
      return "Unverified";
    case "failed":
      return "Failed";
  }
}

export function AppManagerPanel({
  selectedSerial,
  selectedUserId,
  defaultStateSupported,
  inventory,
  ruleDbSummary,
  recommendations,
  protections,
  snapshots,
  lastOperationResult,
  selectedPackageName,
  packageDetails,
  busy,
  inspectingPackage,
  onScanPackages,
  onSelectPackage,
  onInspectPackageDetails,
  onRequestOperations,
  onDismissLastResult,
  onGoToDevices,
}: AppManagerPanelProps) {
  const [filter, setFilter] = useState<ClientPackageFilter>(DEFAULT_FILTER);
  const [checkedPackages, setCheckedPackages] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [noteDismissed, setNoteDismissed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  // "/" focuses the search box when the user is not typing in a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const el = event.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close the filters popover on outside click or Escape.
  useEffect(() => {
    if (!filtersOpen) {
      return;
    }
    const onDown = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setFiltersOpen(false);
      }
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFiltersOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [filtersOpen]);

  const filteredPackages = useMemo(() => {
    if (!inventory) {
      return [];
    }
    return filterInstalledPackages(inventory.packages, filter, recommendations);
  }, [inventory, filter, recommendations]);

  // Counts for the risk chips respect every other active filter.
  const riskCounts = useMemo(() => {
    const counts: Record<RiskClassification | "all", number> = {
      all: 0,
      recommended_to_disable: 0,
      caution: 0,
      do_not_disable: 0,
      unknown_unverified: 0,
    };
    if (!inventory) {
      return counts;
    }
    const base = filterInstalledPackages(
      inventory.packages,
      { ...filter, risk: "all" },
      recommendations,
    );
    for (const pkg of base) {
      counts.all += 1;
      counts[recommendations[pkg.packageName]?.risk ?? "unknown_unverified"] += 1;
    }
    return counts;
  }, [inventory, filter, recommendations]);

  const checkedSet = useMemo(() => new Set(checkedPackages), [checkedPackages]);

  const selectableVisible = useMemo(
    () =>
      filteredPackages.filter((p) => !isProtectedInProfile(p.packageName, protections)),
    [filteredPackages, protections],
  );
  const allVisibleChecked =
    selectableVisible.length > 0 &&
    selectableVisible.every((p) => checkedSet.has(p.packageName));
  const someVisibleChecked =
    !allVisibleChecked && selectableVisible.some((p) => checkedSet.has(p.packageName));

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleChecked;
    }
  }, [someVisibleChecked]);

  const selectedPackage = useMemo(() => {
    if (!inventory || !selectedPackageName) {
      return null;
    }
    return (
      inventory.packages.find((p) => p.packageName === selectedPackageName) ?? null
    );
  }, [inventory, selectedPackageName]);

  const selectedRecommendation = selectedPackage
    ? (recommendations[selectedPackage.packageName] ?? null)
    : null;
  const selectedSnapshotStatus = selectedPackage
    ? (snapshots[selectedPackage.packageName] ?? null)
    : null;
  const selectedProtected = selectedPackage
    ? isProtectedInProfile(selectedPackage.packageName, protections)
    : false;

  if (!selectedSerial) {
    return (
      <section className={styles.card}>
        <h2 className={styles.heading}>Applications</h2>
        <p className={styles.muted}>No device selected.</p>
        <div>
          <button type="button" className={styles.button} onClick={onGoToDevices}>
            Go to Devices
          </button>
        </div>
      </section>
    );
  }

  const canMutate = selectedUserId !== null && !busy;

  const advancedFilterCount =
    (filter.origin !== "all" ? 1 : 0) +
    (filter.partition !== "all" ? 1 : 0) +
    (filter.updatedSystemOnly ? 1 : 0);
  const hasActiveFilters =
    filter.search.trim().length > 0 ||
    filter.risk !== "all" ||
    filter.state !== "all" ||
    advancedFilterCount > 0;

  const toggleChecked = (packageName: string) => {
    setCheckedPackages((prev) =>
      prev.includes(packageName)
        ? prev.filter((p) => p !== packageName)
        : [...prev, packageName],
    );
  };

  const toggleAllVisible = () => {
    if (allVisibleChecked) {
      const visible = new Set(selectableVisible.map((p) => p.packageName));
      setCheckedPackages((prev) => prev.filter((p) => !visible.has(p)));
    } else {
      setCheckedPackages((prev) => [
        ...new Set([...prev, ...selectableVisible.map((p) => p.packageName)]),
      ]);
    }
  };

  const triggerBulkAction = (action: PackageAction) => {
    if (checkedPackages.length === 0) {
      return;
    }
    onRequestOperations(checkedPackages.map((packageName) => ({ packageName, action })));
  };

  const triggerSingleAction = (packageName: string, action: PackageAction) => {
    onRequestOperations([{ packageName, action }]);
  };

  const showDisable = selectedPackage?.effectiveState !== "disabled";
  const showEnable = selectedPackage?.effectiveState !== "enabled";

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <div className={styles.toolbar}>
          <div>
            <h2 className={styles.heading}>Applications</h2>
            <p className={styles.muted}>
              {inventory
                ? `${inventory.totalCount} apps · ${inventory.enabledCount} enabled · ${inventory.disabledCount} disabled`
                : "Not scanned yet"}
              {selectedUserId !== null ? ` · User ${selectedUserId}` : ""}
            </p>
          </div>
          <button
            type="button"
            className={`${styles.button} ${styles.buttonPrimary}`}
            disabled={busy}
            onClick={() => {
              setCheckedPackages([]);
              onScanPackages();
            }}
          >
            <IconRefresh size={13} />
            <span>{inventory ? "Rescan" : "Scan"}</span>
          </button>
        </div>

        {selectedUserId === null && (
          <AlertBanner
            tone="warn"
            title="Choose an Android user profile to enable changes"
            detail="Open the Device page and select a user profile. PRUNIQ never assumes User 0. Until then you can browse apps but not change them."
          />
        )}

        {inventory && (
          <>
            <div className={styles.searchRow}>
              <div className={styles.searchWrap}>
                <IconSearch size={14} className={styles.searchIcon} />
                <input
                  ref={searchRef}
                  type="text"
                  className={styles.searchField}
                  placeholder="Search apps or package names   ( / )"
                  value={filter.search}
                  onChange={(e) => setFilter((prev) => ({ ...prev, search: e.target.value }))}
                  aria-label="Search installed apps"
                  spellCheck={false}
                />
                {filter.search.length > 0 && (
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label="Clear search"
                    onClick={() => {
                      setFilter((prev) => ({ ...prev, search: "" }));
                      searchRef.current?.focus();
                    }}
                  >
                    <IconClose size={13} />
                  </button>
                )}
              </div>

              <div className={styles.popoverWrap} ref={popoverRef}>
                <button
                  type="button"
                  className={`${styles.button} ${
                    advancedFilterCount > 0 ? styles.buttonActive : ""
                  }`}
                  aria-haspopup="dialog"
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen((open) => !open)}
                >
                  <IconFilter size={13} />
                  <span>Filters</span>
                  {advancedFilterCount > 0 && (
                    <span className={styles.filterBadge}>{advancedFilterCount}</span>
                  )}
                  <IconChevronDown size={12} />
                </button>

                {filtersOpen && (
                  <div className={styles.popover} role="dialog" aria-label="More filters">
                    <label className={styles.popoverField}>
                      <span>Origin</span>
                      <select
                        className={styles.select}
                        value={filter.origin}
                        onChange={(e) =>
                          setFilter((prev) => ({
                            ...prev,
                            origin: e.target.value as PackageOrigin | "all",
                          }))
                        }
                      >
                        <option value="all">Any origin</option>
                        <option value="system">System</option>
                        <option value="oem">OEM</option>
                        <option value="google">Google</option>
                        <option value="third_party">Third-Party</option>
                        <option value="unknown">Unknown</option>
                      </select>
                    </label>

                    <label className={styles.popoverField}>
                      <span>Partition</span>
                      <select
                        className={styles.select}
                        value={filter.partition}
                        onChange={(e) =>
                          setFilter((prev) => ({
                            ...prev,
                            partition: e.target.value as InstallPartition | "all",
                          }))
                        }
                      >
                        <option value="all">Any partition</option>
                        <option value="system">/system</option>
                        <option value="system_ext">/system_ext</option>
                        <option value="product">/product</option>
                        <option value="vendor">/vendor</option>
                        <option value="odm">/odm</option>
                        <option value="apex">/apex</option>
                        <option value="data">/data</option>
                        <option value="other">Other</option>
                        <option value="unknown">Unknown</option>
                      </select>
                    </label>

                    <label className={styles.checkRow}>
                      <input
                        type="checkbox"
                        checked={filter.updatedSystemOnly}
                        onChange={(e) =>
                          setFilter((prev) => ({
                            ...prev,
                            updatedSystemOnly: e.target.checked,
                          }))
                        }
                      />
                      <span>Updated system apps only</span>
                    </label>

                    <div className={styles.popoverFooter}>
                      <button
                        type="button"
                        className={styles.linkButton}
                        disabled={advancedFilterCount === 0}
                        onClick={() =>
                          setFilter((prev) => ({
                            ...prev,
                            origin: "all",
                            partition: "all",
                            updatedSystemOnly: false,
                          }))
                        }
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        className={styles.button}
                        onClick={() => setFiltersOpen(false)}
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className={styles.chipRow}>
              <div className={styles.chips} role="group" aria-label="Filter by recommendation">
                {RISK_CHIPS.filter(
                  (chip) =>
                    chip.value === "all" ||
                    chip.value === filter.risk ||
                    riskCounts[chip.value] > 0,
                ).map((chip) => (
                  <button
                    key={chip.value}
                    type="button"
                    className={`${styles.chip} ${
                      filter.risk === chip.value ? styles.chipActive : ""
                    }`}
                    aria-pressed={filter.risk === chip.value}
                    onClick={() => setFilter((prev) => ({ ...prev, risk: chip.value }))}
                  >
                    {chip.label}
                    <span className={styles.chipCount}>{riskCounts[chip.value]}</span>
                  </button>
                ))}
              </div>

              <div className={styles.segmented} role="group" aria-label="Filter by state">
                {STATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`${styles.segButton} ${
                      filter.state === opt.value ? styles.segActive : ""
                    }`}
                    aria-pressed={filter.state === opt.value}
                    onClick={() => setFilter((prev) => ({ ...prev, state: opt.value }))}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {ruleDbSummary && ruleDbSummary.activeRules === 0 && (
              <div className={styles.infoBar}>
                <IconHelp size={14} />
                <span>
                  No recommendations are loaded, so apps show as Unknown. Core
                  system components, your launcher and keyboard are still protected.
                </span>
              </div>
            )}

            {ruleDbSummary &&
              ruleDbSummary.activeRules > 0 &&
              ruleDbSummary.verifiedRules === 0 &&
              !noteDismissed && (
                <div className={styles.infoBar}>
                  <IconHelp size={14} />
                  <span>
                    Recommendations are community-reported and have not been tested on
                    a device yet. Review each app before disabling it. Core system
                    components, your launcher and keyboard are protected.
                  </span>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label="Dismiss note"
                    onClick={() => setNoteDismissed(true)}
                  >
                    <IconClose size={13} />
                  </button>
                </div>
              )}

            <div className={styles.resultLine}>
              <span>
                Showing <strong>{filteredPackages.length}</strong> of{" "}
                <strong>{inventory.totalCount}</strong>
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => setFilter(DEFAULT_FILTER)}
                >
                  Clear all filters
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {lastOperationResult && (
        <section className={styles.card}>
          <div className={styles.toolbar}>
            <h3 className={styles.heading}>
              Last operation: {lastOperationResult.succeededCount} succeeded,{" "}
              {lastOperationResult.blockedCount} blocked,{" "}
              {lastOperationResult.uncertainCount} uncertain,{" "}
              {lastOperationResult.failedCount} failed
            </h3>
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Dismiss last operation results"
              onClick={onDismissLastResult}
            >
              <IconClose size={14} />
            </button>
          </div>

          {lastOperationResult.abortedEarlyReason && (
            <AlertBanner
              tone="error"
              title="Bulk execution stopped early"
              detail={lastOperationResult.abortedEarlyReason}
            />
          )}

          <details
            className={styles.resultDetails}
            open={
              lastOperationResult.failedCount +
                lastOperationResult.blockedCount +
                lastOperationResult.uncertainCount >
              0
            }
          >
            <summary className={styles.detailsSummary}>
              Details for {lastOperationResult.results.length} app(s)
            </summary>
          <ul className={styles.resultsList}>
            {lastOperationResult.results.map((r) => (
              <li key={r.operationId} className={styles.resultItem}>
                <div className={styles.toolbar}>
                  <strong>{r.packageName}</strong>
                  <div className={styles.actionRow}>
                    <StatusBadge tone={statusTone(r.status)}>{r.status}</StatusBadge>
                    {r.restorationFidelity !== "not_applicable" && (
                      <StatusBadge tone={r.restorationFidelity === "exact" ? "ok" : "warn"}>
                        {formatFidelity(r.restorationFidelity)}
                      </StatusBadge>
                    )}
                  </div>
                </div>
                {r.verifiedState && (
                  <p className={styles.muted}>
                    Verified live state:{" "}
                    {formatEffectiveState(r.verifiedState.effectiveState)} ·{" "}
                    {formatConfiguredState(
                      r.verifiedState.configuredState,
                      r.verifiedState.configuredStateCode,
                    )}
                  </p>
                )}
                {r.limitationNote && <p className={styles.muted}>{r.limitationNote}</p>}
                {r.errorMessage && <p className={styles.muted}>{r.errorMessage}</p>}
              </li>
            ))}
          </ul>
          </details>
        </section>
      )}

      {inventory && inventory.warnings.length > 0 && (
        <AlertBanner tone="warn" title="Scan notices" items={inventory.warnings} />
      )}

      {!inventory ? (
        <section className={styles.emptyState}>
          <p className={styles.muted}>
            {busy
              ? "Scanning this device…"
              : "Scan this device to list its apps and see which ones are safe to review."}
          </p>
          {!busy && (
            <button
              type="button"
              className={`${styles.button} ${styles.buttonPrimary}`}
              onClick={onScanPackages}
            >
              <IconRefresh size={13} />
              <span>Scan device</span>
            </button>
          )}
        </section>
      ) : (
        <div className={styles.splitLayout}>
          <div className={styles.tablePane}>
            {checkedPackages.length > 0 && (
              <div className={styles.selectionBar} role="region" aria-label="Selected apps">
                <span>
                  <strong>{checkedPackages.length}</strong> selected
                </span>
                <div className={styles.actionRow}>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.buttonDanger}`}
                    disabled={!canMutate}
                    onClick={() => triggerBulkAction("disable")}
                  >
                    Disable
                  </button>
                  <button
                    type="button"
                    className={styles.button}
                    disabled={!canMutate}
                    onClick={() => triggerBulkAction("enable")}
                  >
                    Enable
                  </button>
                  <button
                    type="button"
                    className={styles.button}
                    disabled={!canMutate}
                    onClick={() => triggerBulkAction("restore_original_state")}
                  >
                    Restore original
                  </button>
                  {defaultStateSupported && (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={!canMutate}
                      onClick={() => triggerBulkAction("restore_default_state")}
                    >
                      Restore default
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => setCheckedPackages([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th className={styles.checkCol}>
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label="Select all visible apps"
                        checked={allVisibleChecked}
                        disabled={selectableVisible.length === 0}
                        onChange={toggleAllVisible}
                      />
                    </th>
                    <th>App</th>
                    <th>Recommendation</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPackages.length === 0 ? (
                    <tr>
                      <td colSpan={4} className={styles.emptyCell}>
                        No apps match. Try a different search or clear the filters.
                      </td>
                    </tr>
                  ) : (
                    filteredPackages.map((pkg) => {
                      const isSelected = pkg.packageName === selectedPackageName;
                      const risk: RiskClassification =
                        recommendations[pkg.packageName]?.risk ?? "unknown_unverified";
                      const isProtected = isProtectedInProfile(pkg.packageName, protections);
                      return (
                        <tr
                          key={pkg.packageName}
                          className={`${styles.rowSelectable} ${
                            isSelected ? styles.rowActive : ""
                          }`}
                          onClick={() => onSelectPackage(pkg)}
                        >
                          <td className={styles.checkCol} onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${pkg.label}`}
                              checked={checkedSet.has(pkg.packageName)}
                              onChange={() => toggleChecked(pkg.packageName)}
                            />
                          </td>
                          <td>
                            <span className={styles.pkgLabel}>
                              {pkg.label}
                              {isProtected && (
                                <StatusBadge tone="error" icon={<IconLock size={11} />}>
                                  Protected
                                </StatusBadge>
                              )}
                            </span>
                            <span className={styles.pkgId}>{pkg.packageName}</span>
                            <span className={styles.pkgMeta}>
                              {formatOrigin(pkg.origin)} · {formatPartition(pkg.partition)}
                            </span>
                          </td>
                          <td>
                            <StatusBadge tone={riskTone(risk)} icon={riskIcon(risk)}>
                              {formatRisk(risk)}
                            </StatusBadge>
                          </td>
                          <td>
                            <StatusBadge
                              tone={
                                pkg.effectiveState === "enabled"
                                  ? "ok"
                                  : pkg.effectiveState === "disabled"
                                    ? "warn"
                                    : "neutral"
                              }
                            >
                              {formatEffectiveState(pkg.effectiveState)}
                            </StatusBadge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

          </div>

          <aside className={styles.inspectorCard} aria-label="App details">
            {!selectedPackage ? (
              <div className={styles.inspectorEmpty}>
                <p className={styles.muted}>
                  Select an app to see what it does, whether it is safe to
                  disable, and to change it.
                </p>
              </div>
            ) : (
              <>
                <div className={styles.inspectorHeader}>
                  <h3 className={styles.inspectorTitle}>{selectedPackage.label}</h3>
                  <span className={styles.pkgId}>{selectedPackage.packageName}</span>
                  <div className={styles.actionRow}>
                    <StatusBadge
                      tone={riskTone(selectedRecommendation?.risk ?? "unknown_unverified")}
                      icon={riskIcon(selectedRecommendation?.risk ?? "unknown_unverified")}
                    >
                      {formatRisk(selectedRecommendation?.risk ?? "unknown_unverified")}
                    </StatusBadge>
                    <StatusBadge
                      tone={
                        selectedPackage.effectiveState === "enabled"
                          ? "ok"
                          : selectedPackage.effectiveState === "disabled"
                            ? "warn"
                            : "neutral"
                      }
                    >
                      {formatEffectiveState(selectedPackage.effectiveState)}
                    </StatusBadge>
                    {selectedProtected && (
                      <StatusBadge tone="error" icon={<IconLock size={11} />}>
                        Protected
                      </StatusBadge>
                    )}
                  </div>
                </div>

                <div className={styles.actionRow}>
                  {showDisable && (
                    <button
                      type="button"
                      className={`${styles.button} ${styles.buttonDanger}`}
                      disabled={!canMutate || selectedProtected}
                      onClick={() => triggerSingleAction(selectedPackage.packageName, "disable")}
                    >
                      Disable
                    </button>
                  )}
                  {showEnable && (
                    <button
                      type="button"
                      className={`${styles.button} ${styles.buttonPrimary}`}
                      disabled={!canMutate}
                      onClick={() => triggerSingleAction(selectedPackage.packageName, "enable")}
                    >
                      Enable
                    </button>
                  )}
                  {selectedSnapshotStatus?.latestPreOperation && (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={!canMutate}
                      onClick={() => triggerSingleAction(selectedPackage.packageName, "undo_last")}
                    >
                      Undo last
                    </button>
                  )}
                  {selectedSnapshotStatus?.baseline && (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={!canMutate}
                      onClick={() =>
                        triggerSingleAction(selectedPackage.packageName, "restore_original_state")
                      }
                    >
                      Restore original
                    </button>
                  )}
                </div>

                {selectedProtected && (
                  <AlertBanner
                    tone="error"
                    title="Disable blocked by PRUNIQ protection"
                    detail="Immutable core system component or active/sole launcher or keyboard."
                  />
                )}

                {selectedSnapshotStatus?.baseline && (
                  <p className={styles.muted}>
                    Original state:{" "}
                    <strong>
                      {formatConfiguredState(
                        selectedSnapshotStatus.baseline.configuredState,
                        selectedSnapshotStatus.baseline.configuredStateCode,
                      )}
                    </strong>{" "}
                    · {selectedSnapshotStatus.preOperationCount} undo snapshot(s)
                  </p>
                )}

                <h4 className={styles.subHeading}>What it does</h4>
                {selectedRecommendation && selectedRecommendation.risk !== "unknown_unverified" ? (
                  <>
                    <p className={styles.bodyText}>{selectedRecommendation.explanation}</p>
                    <p className={styles.muted}>
                      Status: {formatVerificationStatus(selectedRecommendation.verificationStatus)}
                      {" · "}
                      {formatConfidence(selectedRecommendation.confidence)} confidence
                    </p>
                    {selectedRecommendation.purpose && (
                      <p className={styles.muted}>
                        <strong>Purpose:</strong> {selectedRecommendation.purpose}
                      </p>
                    )}
                    {selectedRecommendation.knownConsequences && (
                      <p className={styles.muted}>
                        <strong>If disabled:</strong> {selectedRecommendation.knownConsequences}
                      </p>
                    )}
                  </>
                ) : (
                  <p className={styles.muted}>
                    No verified recommendation for this app. Treat it as unknown and
                    check what it does before disabling it.
                  </p>
                )}

                {selectedRecommendation && selectedRecommendation.evidence.length > 0 && (
                  <details className={styles.details}>
                    <summary className={styles.detailsSummary}>
                      Test evidence ({selectedRecommendation.evidence.length})
                    </summary>
                    <p className={styles.muted}>
                      Match: {formatMatchScope(selectedRecommendation.matchScope)}
                    </p>
                    <ul className={styles.evidenceList}>
                      {selectedRecommendation.evidence.map((ev, idx) => (
                        <li key={`${idx}-${ev.testDate}`} className={styles.evidenceItem}>
                          <strong>
                            {ev.deviceModelOrCodename} · {ev.androidVersion} ({ev.testDate})
                          </strong>
                          <span>Observed: {ev.observedBehavior}</span>
                          <span>Limitations: {ev.limitations}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <details className={styles.details}>
                  <summary className={styles.detailsSummary}>Technical details</summary>
                  <dl className={styles.kvGrid}>
                    <dt>Origin</dt>
                    <dd>{formatOrigin(selectedPackage.origin)}</dd>
                    <dt>Partition</dt>
                    <dd>{formatPartition(selectedPackage.partition)}</dd>
                    <dt>APK path</dt>
                    <dd>{selectedPackage.apkPath ?? "Unavailable"}</dd>
                    {packageDetails &&
                      packageDetails.packageName === selectedPackage.packageName && (
                        <>
                          <dt>Version</dt>
                          <dd>
                            {packageDetails.versionName ?? "Unavailable"}
                            {packageDetails.versionCode !== null
                              ? ` (${packageDetails.versionCode})`
                              : ""}
                          </dd>
                          <dt>Code path</dt>
                          <dd>{packageDetails.codePath ?? "Unavailable"}</dd>
                          <dt>Configured state</dt>
                          <dd>
                            {formatConfiguredState(
                              packageDetails.configuredState,
                              packageDetails.configuredStateCode,
                            )}
                          </dd>
                        </>
                      )}
                  </dl>
                  <div>
                    <button
                      type="button"
                      className={styles.button}
                      disabled={busy || inspectingPackage}
                      onClick={() => onInspectPackageDetails(selectedPackage.packageName)}
                    >
                      {inspectingPackage
                        ? "Reading from device…"
                        : packageDetails?.packageName === selectedPackage.packageName
                          ? "Refresh from device"
                          : "Read live details from device"}
                    </button>
                  </div>
                  {defaultStateSupported && (
                    <div>
                      <button
                        type="button"
                        className={styles.button}
                        disabled={!canMutate}
                        onClick={() =>
                          triggerSingleAction(selectedPackage.packageName, "restore_default_state")
                        }
                      >
                        Reset to Android default state
                      </button>
                    </div>
                  )}
                </details>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
