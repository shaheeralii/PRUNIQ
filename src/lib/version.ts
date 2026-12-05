/** Release version from package.json, e.g. "1.0.0". */
export const APP_VERSION: string = __APP_VERSION__;

/** Display form following the PRUNIQ naming scheme: "v1.0", "v1.1", "v2.5". */
export function formatAppVersion(version: string = APP_VERSION): string {
  const [major = "0", minor = "0", patch = "0"] = version.split(".");
  return patch === "0" ? `v${major}.${minor}` : `v${major}.${minor}.${patch}`;
}
