//! One-click setup of the official Android SDK Platform-Tools.
//!
//! PRUNIQ does not redistribute Google's binaries. When the user asks for it, the app
//! downloads the official archive directly from Google's servers into its own data
//! folder and unpacks it there. Nothing is installed system-wide and no environment
//! variable is changed.

use std::fs;
use std::io::{self, Cursor, Read};
use std::path::{Component, Path, PathBuf};
use std::time::Duration;

use uuid::Uuid;

use crate::adb::detection::adb_binary_name;
use crate::core::errors::AdtError;

/// Official, stable download link that always points at the latest Platform-Tools.
#[cfg(windows)]
pub const PLATFORM_TOOLS_URL: &str =
    "https://dl.google.com/android/repository/platform-tools-latest-windows.zip";
#[cfg(target_os = "macos")]
pub const PLATFORM_TOOLS_URL: &str =
    "https://dl.google.com/android/repository/platform-tools-latest-darwin.zip";
#[cfg(all(not(windows), not(target_os = "macos")))]
pub const PLATFORM_TOOLS_URL: &str =
    "https://dl.google.com/android/repository/platform-tools-latest-linux.zip";

/// Every entry of the official archive lives under this top-level folder.
const ARCHIVE_ROOT: &str = "platform-tools";
const MAX_DOWNLOAD_BYTES: u64 = 120 * 1024 * 1024;
const MAX_UNPACKED_BYTES: u64 = 400 * 1024 * 1024;
const MAX_ENTRIES: usize = 1_000;

/// Path of the ADB executable inside the app-managed tools folder.
pub fn managed_adb_path(tools_dir: &Path) -> PathBuf {
    tools_dir.join(adb_binary_name())
}

/// Downloads the official archive from Google over HTTPS and installs it into `tools_dir`.
pub fn install_platform_tools(tools_dir: &Path) -> Result<PathBuf, AdtError> {
    install_from_url(PLATFORM_TOOLS_URL, tools_dir, true)
}

pub(crate) fn install_from_url(
    url: &str,
    tools_dir: &Path,
    require_https: bool,
) -> Result<PathBuf, AdtError> {
    let archive = download_archive(url, require_https)?;

    let parent = tools_dir
        .parent()
        .ok_or_else(|| AdtError::ToolInstallFailed {
            message: "the tools folder has no parent directory".to_string(),
        })?;
    fs::create_dir_all(parent).map_err(install_io_error)?;

    // Unpack into a temporary sibling folder first so a failed install never leaves a
    // half-written tools folder behind.
    let staging = parent.join(format!("platform-tools.partial-{}", Uuid::new_v4()));
    fs::create_dir_all(&staging).map_err(install_io_error)?;

    if let Err(err) = extract_archive(&archive, &staging) {
        let _ = fs::remove_dir_all(&staging);
        return Err(err);
    }

    if tools_dir.exists() {
        if let Err(err) = fs::remove_dir_all(tools_dir) {
            let _ = fs::remove_dir_all(&staging);
            return Err(AdtError::ToolInstallFailed {
                message: format!("could not replace the existing tools folder: {err}"),
            });
        }
    }
    if let Err(err) = fs::rename(&staging, tools_dir) {
        let _ = fs::remove_dir_all(&staging);
        return Err(install_io_error(err));
    }

    Ok(managed_adb_path(tools_dir))
}

fn download_archive(url: &str, require_https: bool) -> Result<Vec<u8>, AdtError> {
    let config = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(180)))
        .timeout_connect(Some(Duration::from_secs(20)))
        .https_only(require_https)
        .build();
    let agent: ureq::Agent = config.into();

    let response = agent
        .get(url)
        .call()
        .map_err(|err| AdtError::ToolDownloadFailed {
            message: err.to_string(),
        })?;

    response
        .into_body()
        .into_with_config()
        .limit(MAX_DOWNLOAD_BYTES)
        .read_to_vec()
        .map_err(|err| AdtError::ToolDownloadFailed {
            message: err.to_string(),
        })
}

/// Unpacks the Platform-Tools archive into `dest`, dropping the top-level `platform-tools/`
/// folder. Rejects path traversal, symlinks, oversized archives and layouts without `adb`.
pub(crate) fn extract_archive(bytes: &[u8], dest: &Path) -> Result<(), AdtError> {
    let mut archive =
        zip::ZipArchive::new(Cursor::new(bytes)).map_err(|err| AdtError::ToolInstallFailed {
            message: format!("the download is not a valid zip archive: {err}"),
        })?;

    if archive.len() > MAX_ENTRIES {
        return Err(AdtError::ToolInstallFailed {
            message: "the archive contains an unexpected number of files".to_string(),
        });
    }

    let mut remaining = MAX_UNPACKED_BYTES;
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|err| AdtError::ToolInstallFailed {
                message: format!("could not read the archive: {err}"),
            })?;

        if entry.is_symlink() {
            return Err(AdtError::ToolInstallFailed {
                message: "the archive contains a symbolic link".to_string(),
            });
        }

        // `enclosed_name` is None for absolute paths and `..` traversal.
        let Some(relative) = entry.enclosed_name() else {
            return Err(AdtError::ToolInstallFailed {
                message: "the archive contains an unsafe file path".to_string(),
            });
        };

        let mut components = relative.components();
        match components.next() {
            Some(Component::Normal(first)) if first == ARCHIVE_ROOT => {}
            _ => {
                return Err(AdtError::ToolInstallFailed {
                    message: "the archive does not have the expected platform-tools layout"
                        .to_string(),
                })
            }
        }
        let inner: PathBuf = components.collect();
        if inner.as_os_str().is_empty() {
            continue; // the top-level folder entry itself
        }
        if !inner
            .components()
            .all(|c| matches!(c, Component::Normal(_)))
        {
            return Err(AdtError::ToolInstallFailed {
                message: "the archive contains an unsafe file path".to_string(),
            });
        }

        let target = dest.join(&inner);
        if entry.is_dir() {
            fs::create_dir_all(&target).map_err(install_io_error)?;
            continue;
        }
        if let Some(dir) = target.parent() {
            fs::create_dir_all(dir).map_err(install_io_error)?;
        }

        let mut out = fs::File::create(&target).map_err(install_io_error)?;
        // Limit what a single entry may expand to, regardless of what it declares.
        let mut limited = (&mut entry).take(remaining.saturating_add(1));
        let written = io::copy(&mut limited, &mut out).map_err(install_io_error)?;
        if written > remaining {
            return Err(AdtError::ToolInstallFailed {
                message: "the archive expands to more data than expected".to_string(),
            });
        }
        remaining -= written;
    }

    if !managed_adb_path(dest).is_file() {
        return Err(AdtError::ToolInstallFailed {
            message: format!("the archive does not contain {}", adb_binary_name()),
        });
    }
    Ok(())
}

fn install_io_error(err: io::Error) -> AdtError {
    AdtError::ToolInstallFailed {
        message: err.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::net::TcpListener;
    use std::thread;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pruniq_prov_{label}_{}", Uuid::new_v4()));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    fn build_zip(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut writer = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (name, data) in entries {
            writer
                .start_file(*name, zip::write::SimpleFileOptions::default())
                .expect("start zip entry");
            writer.write_all(data).expect("write zip entry");
        }
        writer.finish().expect("finish zip").into_inner()
    }

    fn adb_entry() -> String {
        format!("platform-tools/{}", adb_binary_name())
    }

    #[test]
    fn extracts_adb_and_strips_archive_root() {
        let dest = temp_dir("extract");
        let zip_bytes = build_zip(&[
            (adb_entry().as_str(), b"fake adb"),
            ("platform-tools/AdbWinApi.dll", b"dll"),
            ("platform-tools/lib64/helper.bin", b"nested"),
        ]);

        extract_archive(&zip_bytes, &dest).expect("valid archive should extract");

        assert_eq!(fs::read(managed_adb_path(&dest)).unwrap(), b"fake adb");
        assert!(dest.join("AdbWinApi.dll").is_file());
        assert!(dest.join("lib64").join("helper.bin").is_file());
        let _ = fs::remove_dir_all(&dest);
    }

    #[test]
    fn rejects_path_traversal_entries() {
        let dest = temp_dir("slip");
        let zip_bytes = build_zip(&[
            (adb_entry().as_str(), b"fake adb"),
            ("platform-tools/../evil.txt", b"nope"),
        ]);

        let result = extract_archive(&zip_bytes, &dest);
        assert!(matches!(result, Err(AdtError::ToolInstallFailed { .. })));
        assert!(!dest.parent().unwrap().join("evil.txt").exists());
        let _ = fs::remove_dir_all(&dest);
    }

    #[test]
    fn rejects_archives_with_unexpected_layout_or_without_adb() {
        let dest = temp_dir("layout");
        let wrong_root = build_zip(&[("somewhere-else/adb.exe", b"x")]);
        assert!(matches!(
            extract_archive(&wrong_root, &dest),
            Err(AdtError::ToolInstallFailed { .. })
        ));

        let no_adb = build_zip(&[("platform-tools/NOTICE.txt", b"notice")]);
        assert!(matches!(
            extract_archive(&no_adb, &dest),
            Err(AdtError::ToolInstallFailed { .. })
        ));

        assert!(matches!(
            extract_archive(b"not a zip at all", &dest),
            Err(AdtError::ToolInstallFailed { .. })
        ));
        let _ = fs::remove_dir_all(&dest);
    }

    /// Serves `body` once over plain HTTP on a free local port.
    fn serve_once(status_line: &'static str, body: Vec<u8>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind local server");
        let port = listener.local_addr().unwrap().port();
        thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                let mut buf = [0u8; 2048];
                let _ = stream.read(&mut buf);
                let header = format!(
                    "{status_line}\r\nContent-Type: application/zip\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    body.len()
                );
                let _ = stream.write_all(header.as_bytes());
                let _ = stream.write_all(&body);
            }
        });
        format!("http://127.0.0.1:{port}/platform-tools-latest.zip")
    }

    #[test]
    fn downloads_and_installs_into_the_managed_folder() {
        let root = temp_dir("install");
        let tools_dir = root.join("platform-tools");
        let url = serve_once(
            "HTTP/1.1 200 OK",
            build_zip(&[(adb_entry().as_str(), b"fake adb")]),
        );

        let adb = install_from_url(&url, &tools_dir, false).expect("install should succeed");
        assert_eq!(adb, managed_adb_path(&tools_dir));
        assert!(adb.is_file());

        // Re-installing replaces the previous folder without leaving staging folders behind.
        let url2 = serve_once(
            "HTTP/1.1 200 OK",
            build_zip(&[(adb_entry().as_str(), b"newer adb")]),
        );
        install_from_url(&url2, &tools_dir, false).expect("reinstall should succeed");
        assert_eq!(
            fs::read(managed_adb_path(&tools_dir)).unwrap(),
            b"newer adb"
        );
        let leftovers: Vec<_> = fs::read_dir(&root)
            .unwrap()
            .filter_map(Result::ok)
            .filter(|e| e.file_name().to_string_lossy().contains("partial"))
            .collect();
        assert!(leftovers.is_empty());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn download_failures_leave_no_files_and_report_clearly() {
        let root = temp_dir("fail");
        let tools_dir = root.join("platform-tools");

        let url = serve_once("HTTP/1.1 404 Not Found", b"missing".to_vec());
        let result = install_from_url(&url, &tools_dir, false);
        assert!(matches!(result, Err(AdtError::ToolDownloadFailed { .. })));
        assert!(!tools_dir.exists());

        // Plain HTTP is refused when HTTPS is required (the production setting).
        let url = serve_once(
            "HTTP/1.1 200 OK",
            build_zip(&[(adb_entry().as_str(), b"x")]),
        );
        let result = install_from_url(&url, &tools_dir, true);
        assert!(matches!(result, Err(AdtError::ToolDownloadFailed { .. })));
        assert!(!tools_dir.exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn production_url_is_an_official_https_google_link() {
        assert!(PLATFORM_TOOLS_URL.starts_with("https://dl.google.com/android/repository/"));
    }
}
