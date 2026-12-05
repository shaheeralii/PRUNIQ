use std::fs;
use std::path::Path;

use pruniq_lib::adb::process_runner::mock::MockProcessRunner;
use pruniq_lib::adb::process_runner::ProcessOutput;
use pruniq_lib::adb::service::AdbService;
use pruniq_lib::android::device_info::get_basic_device_info;
use pruniq_lib::core::errors::AdtError;
use pruniq_lib::core::models::DeviceConnectionState;

fn read_fixture(filename: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../tests/fixtures")
        .join(filename);
    fs::read_to_string(&path)
        .unwrap_or_else(|e| panic!("failed to read fixture '{}': {e}", path.display()))
}

fn ok_output(stdout: String) -> Result<ProcessOutput, AdtError> {
    Ok(ProcessOutput {
        exit_code: Some(0),
        stdout,
        stderr: String::new(),
    })
}

#[tokio::test]
async fn fixture_version_and_multi_device_targeted_inspection() {
    let version_out = read_fixture("adb_version_windows.txt");
    let devices_out = read_fixture("adb_devices_multi.txt");

    let runner = MockProcessRunner::new(vec![
        ok_output(version_out),
        ok_output(devices_out),
        ok_output("samsung\n".to_string()),
        ok_output("SM-A528B\n".to_string()),
        ok_output("14\n".to_string()),
        ok_output("34\n".to_string()),
    ]);

    let service = AdbService::new(runner);
    let adb = Path::new("C:\\Tools\\platform-tools\\adb.exe");

    let version = service
        .get_version(adb)
        .await
        .expect("version should parse");
    assert_eq!(version.adb_version, "1.0.41");
    assert_eq!(
        version.platform_tools_version.as_deref(),
        Some("35.0.2-12147458")
    );

    let devices = service
        .list_devices(adb)
        .await
        .expect("devices should parse");
    assert_eq!(devices.len(), 5);
    assert_eq!(devices[0].state, DeviceConnectionState::Authorized);
    assert_eq!(devices[1].state, DeviceConnectionState::Offline);
    assert_eq!(devices[2].state, DeviceConnectionState::Unauthorized);
    assert_eq!(devices[3].state, DeviceConnectionState::NoPermissions);
    assert_eq!(devices[4].state, DeviceConnectionState::Authorized);

    // Explicitly target the second authorized device (never an arbitrary first device).
    let info = get_basic_device_info(&service, adb, "SECOND_AUTH_DEV", &devices)
        .await
        .expect("targeted device info should succeed");

    assert_eq!(info.serial, "SECOND_AUTH_DEV");
    assert_eq!(info.manufacturer.as_deref(), Some("samsung"));
    assert_eq!(info.model.as_deref(), Some("SM-A528B"));
    assert_eq!(info.android_version.as_deref(), Some("14"));
    assert_eq!(info.api_level, Some(34));

    // Audit exact argv executed: only version, devices -l, and the 4 allow-listed getprop keys.
    let invocations = service.runner().invocations();
    assert_eq!(invocations.len(), 6);
    assert_eq!(invocations[0].args, vec!["version"]);
    assert_eq!(invocations[1].args, vec!["devices", "-l"]);
    assert_eq!(
        invocations[2].args,
        vec![
            "-s",
            "SECOND_AUTH_DEV",
            "shell",
            "getprop",
            "ro.product.manufacturer"
        ]
    );
    assert_eq!(
        invocations[3].args,
        vec![
            "-s",
            "SECOND_AUTH_DEV",
            "shell",
            "getprop",
            "ro.product.model"
        ]
    );
    assert_eq!(
        invocations[4].args,
        vec![
            "-s",
            "SECOND_AUTH_DEV",
            "shell",
            "getprop",
            "ro.build.version.release"
        ]
    );
    assert_eq!(
        invocations[5].args,
        vec![
            "-s",
            "SECOND_AUTH_DEV",
            "shell",
            "getprop",
            "ro.build.version.sdk"
        ]
    );
}

#[tokio::test]
async fn fixture_daemon_startup_and_empty_device_list() {
    let daemon_out = read_fixture("adb_devices_daemon_start.txt");
    let empty_out = read_fixture("adb_devices_empty.txt");

    let runner = MockProcessRunner::new(vec![ok_output(daemon_out), ok_output(empty_out)]);
    let service = AdbService::new(runner);
    let adb = Path::new("adb.exe");

    let devices = service
        .list_devices(adb)
        .await
        .expect("daemon start should parse");
    assert_eq!(devices.len(), 1);
    assert_eq!(devices[0].serial, "emulator-5554");
    assert_eq!(devices[0].state, DeviceConnectionState::Authorized);

    let empty = service
        .list_devices(adb)
        .await
        .expect("empty list should parse");
    assert!(empty.is_empty());
}

#[tokio::test]
async fn simulates_timeout_error_cleanly() {
    let runner = MockProcessRunner::new(vec![Err(AdtError::Timeout {
        command: "adb devices -l".to_string(),
        timeout_ms: 10_000,
    })]);
    let service = AdbService::new(runner);

    let err = service
        .list_devices(Path::new("adb.exe"))
        .await
        .expect_err("timeout must propagate");

    assert!(matches!(
        err,
        AdtError::Timeout {
            timeout_ms: 10_000,
            ..
        }
    ));
}

#[tokio::test]
async fn simulates_missing_adb_binary_error() {
    let runner = MockProcessRunner::new(vec![Err(AdtError::AdbNotFound)]);
    let service = AdbService::new(runner);

    let err = service
        .get_version(Path::new("adb.exe"))
        .await
        .expect_err("missing adb must propagate");

    assert!(matches!(err, AdtError::AdbNotFound));
}

#[tokio::test]
async fn blocks_offline_and_unauthorized_devices_during_inspection() {
    let devices_out = read_fixture("adb_devices_multi.txt");
    let runner = MockProcessRunner::new(vec![ok_output(devices_out)]);
    let service = AdbService::new(runner);
    let adb = Path::new("adb.exe");

    let devices = service
        .list_devices(adb)
        .await
        .expect("devices should parse");

    let offline_err = get_basic_device_info(&service, adb, "192.168.1.42:5555", &devices)
        .await
        .expect_err("offline device must be rejected");
    assert!(matches!(offline_err, AdtError::DeviceOffline { .. }));

    let unauth_err = get_basic_device_info(&service, adb, "PIXEL8_UNAUTH", &devices)
        .await
        .expect_err("unauthorized device must be rejected");
    assert!(matches!(unauth_err, AdtError::DeviceUnauthorized { .. }));
}

fn failed_output(stderr: &str) -> Result<ProcessOutput, AdtError> {
    Ok(ProcessOutput {
        exit_code: Some(1),
        stdout: String::new(),
        stderr: stderr.to_string(),
    })
}

const DAEMON_START_FAILURE: &str = "* daemon not running; starting now at tcp:5037\ncould not read ok from ADB Server\n* failed to start daemon\nadb.exe: failed to check server version: cannot connect to daemon\n";

#[tokio::test]
async fn resilient_listing_recovers_when_the_server_is_still_starting() {
    // Reproduces the first-launch failure: the first `adb devices -l` cannot reach the
    // server, but a retry succeeds.
    let runner = MockProcessRunner::new(vec![
        failed_output(DAEMON_START_FAILURE), // adb start-server (attempt 1)
        ok_output(String::new()),            // adb start-server (attempt 2)
        failed_output(DAEMON_START_FAILURE), // adb devices -l (attempt 1)
        ok_output(read_fixture("adb_devices_empty.txt")), // adb devices -l (attempt 2)
    ]);
    let service = AdbService::new(runner).with_startup_retry_delay(std::time::Duration::ZERO);

    let devices = service
        .list_devices_resilient(Path::new("adb.exe"))
        .await
        .expect("a transient startup failure must be retried");
    assert!(devices.is_empty());

    let labels: Vec<String> = service
        .runner()
        .invocations()
        .into_iter()
        .map(|i| i.command_label)
        .collect();
    assert_eq!(labels[0], "adb start-server");
    assert_eq!(
        labels
            .iter()
            .filter(|l| l.as_str() == "adb start-server")
            .count(),
        2
    );
    assert_eq!(
        labels
            .iter()
            .filter(|l| l.as_str() == "adb devices -l")
            .count(),
        2
    );
}

#[tokio::test]
async fn resilient_listing_does_not_retry_real_errors() {
    let runner = MockProcessRunner::new(vec![
        ok_output(String::new()), // adb start-server
        failed_output("error: something unexpected"),
    ]);
    let service = AdbService::new(runner).with_startup_retry_delay(std::time::Duration::ZERO);

    let err = service
        .list_devices_resilient(Path::new("adb.exe"))
        .await
        .expect_err("non-transient failures must be returned immediately");
    assert!(matches!(err, AdtError::ProcessFailed { .. }));
    assert_eq!(service.runner().invocations().len(), 2);
}

#[tokio::test]
async fn resilient_listing_gives_up_after_three_attempts() {
    let runner = MockProcessRunner::new(vec![
        failed_output(DAEMON_START_FAILURE),
        failed_output(DAEMON_START_FAILURE),
        failed_output(DAEMON_START_FAILURE),
        failed_output(DAEMON_START_FAILURE),
        failed_output(DAEMON_START_FAILURE),
    ]);
    let service = AdbService::new(runner).with_startup_retry_delay(std::time::Duration::ZERO);

    let err = service
        .list_devices_resilient(Path::new("adb.exe"))
        .await
        .expect_err("a persistent failure is reported");
    assert!(matches!(err, AdtError::ProcessFailed { .. }));
    // two start-server attempts + three device listings
    assert_eq!(service.runner().invocations().len(), 5);
}

#[tokio::test]
async fn restart_server_kills_then_starts_then_lists() {
    let runner = MockProcessRunner::new(vec![
        ok_output(String::new()), // kill-server
        ok_output(String::new()), // start-server
        ok_output(read_fixture("adb_devices_empty.txt")),
    ]);
    let service = AdbService::new(runner).with_startup_retry_delay(std::time::Duration::ZERO);

    service
        .restart_server(Path::new("adb.exe"))
        .await
        .expect("restart should succeed");

    let labels: Vec<String> = service
        .runner()
        .invocations()
        .into_iter()
        .map(|i| i.command_label)
        .collect();
    assert_eq!(
        labels,
        vec!["adb kill-server", "adb start-server", "adb devices -l"]
    );
}
