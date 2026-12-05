use std::path::Path;
use std::time::Duration;

use crate::adb::command_specs::{AdbMutatingCommand, AdbReadOnlyCommand};
use crate::adb::detection::parse_adb_version;
use crate::adb::device_discovery::parse_devices_long;
use crate::adb::process_runner::{ProcessOutput, ProcessRunner};
use crate::core::errors::AdtError;
use crate::core::models::{AdbDevice, AdbVersionInfo};

pub const DEFAULT_ADB_TIMEOUT: Duration = Duration::from_secs(10);
pub const BULK_SCAN_ADB_TIMEOUT: Duration = Duration::from_secs(25);
pub const MUTATION_ADB_TIMEOUT: Duration = Duration::from_secs(15);
pub const SERVER_START_TIMEOUT: Duration = Duration::from_secs(20);
const DEVICE_LIST_ATTEMPTS: usize = 3;
const DEFAULT_STARTUP_RETRY_DELAY: Duration = Duration::from_millis(800);

/// Stateless ADB service generic over `ProcessRunner`.
/// Keeps read-only execution separated from guarded Phase 4 mutating commands.
pub struct AdbService<R: ProcessRunner> {
    runner: R,
    timeout: Duration,
    startup_retry_delay: Duration,
}

impl<R: ProcessRunner> AdbService<R> {
    pub fn new(runner: R) -> Self {
        Self {
            runner,
            timeout: DEFAULT_ADB_TIMEOUT,
            startup_retry_delay: DEFAULT_STARTUP_RETRY_DELAY,
        }
    }

    pub fn with_timeout(runner: R, timeout: Duration) -> Self {
        Self {
            runner,
            timeout,
            startup_retry_delay: DEFAULT_STARTUP_RETRY_DELAY,
        }
    }

    /// Overrides the pause between ADB server start attempts (tests use zero).
    pub fn with_startup_retry_delay(mut self, delay: Duration) -> Self {
        self.startup_retry_delay = delay;
        self
    }

    pub fn runner(&self) -> &R {
        &self.runner
    }

    pub async fn execute_read_only(
        &self,
        adb_path: &Path,
        command: &AdbReadOnlyCommand,
    ) -> Result<ProcessOutput, AdtError> {
        self.execute_read_only_with_timeout(adb_path, command, self.timeout)
            .await
    }

    pub async fn execute_read_only_with_timeout(
        &self,
        adb_path: &Path,
        command: &AdbReadOnlyCommand,
        timeout: Duration,
    ) -> Result<ProcessOutput, AdtError> {
        let args = command.build_args()?;
        let output = self
            .runner
            .run(adb_path, &args, command.label(), timeout)
            .await?;

        if !output.success() {
            return Err(classify_process_failure(
                command.target_serial(),
                command.label(),
                &output,
            ));
        }

        Ok(output)
    }

    /// Executes a strictly typed Phase 4 mutating package command.
    /// Callers MUST hold the per-device lock, verify protections, capture snapshots,
    /// and verify resulting device state afterward.
    pub async fn execute_mutating(
        &self,
        adb_path: &Path,
        command: &AdbMutatingCommand,
    ) -> Result<ProcessOutput, AdtError> {
        let args = command.build_args()?;
        let output = self
            .runner
            .run(adb_path, &args, command.label(), MUTATION_ADB_TIMEOUT)
            .await?;

        if !output.success() {
            return Err(classify_process_failure(
                Some(command.target_serial()),
                command.label(),
                &output,
            ));
        }

        Ok(output)
    }

    pub async fn get_version(&self, adb_path: &Path) -> Result<AdbVersionInfo, AdtError> {
        let output = self
            .execute_read_only(adb_path, &AdbReadOnlyCommand::Version)
            .await?;
        parse_adb_version(&output.stdout)
    }

    pub async fn list_devices(&self, adb_path: &Path) -> Result<Vec<AdbDevice>, AdtError> {
        let output = self
            .execute_read_only(adb_path, &AdbReadOnlyCommand::DevicesLong)
            .await?;
        parse_devices_long(&output.stdout)
    }

    /// Starts the ADB server before it is needed. On a fresh Windows boot the first
    /// `adb devices` call can fail while the server is still starting, so this makes up to
    /// two attempts. Failures are not reported here: the following command surfaces any
    /// real problem with its own, more specific error.
    pub async fn ensure_server_running(&self, adb_path: &Path) {
        for attempt in 0..2 {
            match self
                .execute_read_only_with_timeout(
                    adb_path,
                    &AdbReadOnlyCommand::StartServer,
                    SERVER_START_TIMEOUT,
                )
                .await
            {
                Ok(_) | Err(AdtError::AdbNotFound) => return,
                Err(_) if attempt == 0 => tokio::time::sleep(self.startup_retry_delay).await,
                Err(_) => {}
            }
        }
    }

    /// Lists devices after making sure the ADB server is up, retrying while the server is
    /// still starting. Real problems (missing ADB, permissions, parse errors) are returned
    /// immediately.
    pub async fn list_devices_resilient(
        &self,
        adb_path: &Path,
    ) -> Result<Vec<AdbDevice>, AdtError> {
        self.ensure_server_running(adb_path).await;

        let mut attempt = 1;
        loop {
            match self.list_devices(adb_path).await {
                Ok(devices) => return Ok(devices),
                Err(err) if attempt < DEVICE_LIST_ATTEMPTS && is_transient_server_error(&err) => {
                    attempt += 1;
                    tokio::time::sleep(self.startup_retry_delay).await;
                }
                Err(err) => return Err(err),
            }
        }
    }

    /// Stops and restarts the ADB server, then lists devices. Fixes most "device offline"
    /// and "cannot connect to daemon" situations.
    pub async fn restart_server(&self, adb_path: &Path) -> Result<Vec<AdbDevice>, AdtError> {
        // A failing kill-server just means no server was running.
        let _ = self
            .execute_read_only_with_timeout(
                adb_path,
                &AdbReadOnlyCommand::KillServer,
                SERVER_START_TIMEOUT,
            )
            .await;
        tokio::time::sleep(self.startup_retry_delay).await;
        self.list_devices_resilient(adb_path).await
    }
}

/// True for failures that usually disappear once the ADB server has finished starting.
fn is_transient_server_error(err: &AdtError) -> bool {
    match err {
        AdtError::Timeout { .. } => true,
        AdtError::ProcessFailed { stderr, .. } => {
            let lower = stderr.to_ascii_lowercase();
            [
                "daemon not running",
                "cannot connect to daemon",
                "could not read ok from adb server",
                "failed to start daemon",
                "server didn't ack",
            ]
            .iter()
            .any(|needle| lower.contains(needle))
        }
        _ => false,
    }
}

fn classify_process_failure(
    target_serial: Option<&str>,
    command_label: &str,
    output: &ProcessOutput,
) -> AdtError {
    let stderr_trimmed = output.stderr.trim();
    let stderr_lower = stderr_trimmed.to_ascii_lowercase();

    if let Some(serial) = target_serial {
        if stderr_lower.contains("unauthorized") {
            return AdtError::DeviceUnauthorized {
                serial: serial.to_string(),
            };
        }
        if stderr_lower.contains("device offline") || stderr_lower.contains("offline") {
            return AdtError::DeviceOffline {
                serial: serial.to_string(),
            };
        }
        if stderr_lower.contains("not found") || stderr_lower.contains("closed") {
            return AdtError::DeviceDisconnected {
                serial: serial.to_string(),
            };
        }
    }

    AdtError::ProcessFailed {
        command: command_label.to_string(),
        exit_code: output.exit_code,
        stderr: if stderr_trimmed.is_empty() {
            let stdout_trimmed = output.stdout.trim();
            if stdout_trimmed.is_empty() {
                "no error details provided by ADB".to_string()
            } else {
                stdout_trimmed.to_string()
            }
        } else {
            stderr_trimmed.to_string()
        },
    }
}
