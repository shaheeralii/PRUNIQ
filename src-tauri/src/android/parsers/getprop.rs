use std::collections::BTreeMap;

/// Parses bulk `adb shell getprop` output (`[key]: [value]` lines).
pub fn parse_getprop_all(stdout: &str) -> BTreeMap<String, String> {
    let mut map = BTreeMap::new();

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        if !line.starts_with('[') {
            continue;
        }
        let Some((key_part, val_part)) = line.split_once("]: [") else {
            continue;
        };
        let key = &key_part[1..];
        if key.is_empty() {
            continue;
        }
        let value = val_part.strip_suffix(']').unwrap_or(val_part).trim();
        if !value.is_empty() {
            map.insert(key.to_string(), value.to_string());
        }
    }

    map
}

pub fn prop_first(props: &BTreeMap<String, String>, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(val) = props.get(*key) {
            let trimmed = val.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    None
}

pub fn parse_abi_list(props: &BTreeMap<String, String>) -> Vec<String> {
    let mut abis = Vec::new();
    if let Some(raw) = prop_first(props, &["ro.product.cpu.abilist"]) {
        for item in raw.split(',') {
            let trimmed = item.trim();
            if !trimmed.is_empty() {
                abis.push(trimmed.to_string());
            }
        }
    } else {
        for key in ["ro.product.cpu.abi", "ro.product.cpu.abi2"] {
            if let Some(val) = props.get(key) {
                let trimmed = val.trim();
                if !trimmed.is_empty() && !abis.iter().any(|existing| existing == trimmed) {
                    abis.push(trimmed.to_string());
                }
            }
        }
    }
    abis
}

/// Reads a boolean-style property ("true"/"1" and "false"/"0").
pub fn prop_bool(props: &BTreeMap<String, String>, keys: &[&str]) -> Option<bool> {
    match prop_first(props, keys)?.to_ascii_lowercase().as_str() {
        "true" | "1" => Some(true),
        "false" | "0" => Some(false),
        _ => None,
    }
}

/// Names the manufacturer's Android skin from well-known vendor properties.
pub fn detect_os_skin(props: &BTreeMap<String, String>) -> Option<String> {
    if let Some(raw) = prop_first(props, &["ro.build.version.oneui"]) {
        if let Ok(n) = raw.parse::<u32>() {
            return Some(format!("One UI {}.{}", n / 10_000, (n % 10_000) / 100));
        }
    }
    if let Some(v) = prop_first(props, &["ro.mi.os.version.name"]) {
        return Some(format!(
            "Xiaomi HyperOS {}",
            v.trim_start_matches("OS").trim()
        ));
    }
    if let Some(v) = prop_first(props, &["ro.miui.ui.version.name"]) {
        return Some(format!("MIUI {v}"));
    }
    if let Some(v) = prop_first(props, &["ro.build.version.realmeui"]) {
        return Some(format!("realme UI {v}"));
    }
    if let Some(v) = prop_first(props, &["ro.build.version.oplusrom"]) {
        return Some(format!("ColorOS / OxygenOS {v}"));
    }
    if let Some(v) = prop_first(props, &["ro.build.version.opporom"]) {
        return Some(format!("ColorOS {v}"));
    }
    if let Some(v) = prop_first(props, &["ro.build.version.emui"]) {
        return Some(format!("EMUI {}", v.trim_start_matches("EmotionUI_")));
    }
    if let Some(v) = prop_first(props, &["ro.vivo.os.version"]) {
        let name = prop_first(props, &["ro.vivo.os.name"]).unwrap_or_else(|| "Vivo OS".to_string());
        return Some(format!("{name} {v}"));
    }
    None
}

/// Whether the bootloader is locked, from the properties Android exposes for verified boot.
pub fn parse_bootloader_locked(props: &BTreeMap<String, String>) -> Option<bool> {
    if let Some(flag) = prop_bool(props, &["ro.boot.flash.locked"]) {
        return Some(flag);
    }
    if let Some(state) = prop_first(props, &["ro.boot.vbmeta.device_state"]) {
        match state.to_ascii_lowercase().as_str() {
            "locked" => return Some(true),
            "unlocked" => return Some(false),
            _ => {}
        }
    }
    match prop_first(props, &["ro.boot.verifiedbootstate"])?
        .to_ascii_lowercase()
        .as_str()
    {
        "green" => Some(true),
        "orange" => Some(false),
        _ => None,
    }
}

/// First radio/baseband version (the property often repeats once per SIM slot).
pub fn parse_baseband(props: &BTreeMap<String, String>) -> Option<String> {
    let raw = prop_first(props, &["gsm.version.baseband", "ro.baseband"])?;
    let first = raw.split(',').next()?.trim();
    (!first.is_empty() && first != "unknown").then(|| first.to_string())
}

pub fn parse_encryption(props: &BTreeMap<String, String>) -> Option<String> {
    let state = prop_first(props, &["ro.crypto.state"])?;
    let kind = prop_first(props, &["ro.crypto.type"]);
    Some(match (state.as_str(), kind.as_deref()) {
        ("encrypted", Some("file")) => "Encrypted (file-based)".to_string(),
        ("encrypted", Some("block")) => "Encrypted (full-disk)".to_string(),
        ("encrypted", _) => "Encrypted".to_string(),
        ("unencrypted", _) => "Not encrypted".to_string(),
        (other, _) => other.to_string(),
    })
}

/// SoC name from the standard properties, e.g. "Qualcomm SM7325".
pub fn parse_soc(props: &BTreeMap<String, String>) -> Option<String> {
    let maker = prop_first(props, &["ro.soc.manufacturer"]);
    let model = prop_first(props, &["ro.soc.model", "ro.hardware.chipname"]);
    match (maker, model) {
        (Some(maker), Some(model)) => {
            if model
                .to_ascii_lowercase()
                .contains(&maker.to_ascii_lowercase())
            {
                Some(model)
            } else {
                Some(format!("{maker} {model}"))
            }
        }
        (None, Some(model)) => Some(model),
        (Some(maker), None) => prop_first(props, &["ro.board.platform", "ro.hardware"])
            .map(|platform| format!("{maker} {platform}"))
            .or(Some(maker)),
        (None, None) => prop_first(props, &["ro.board.platform", "ro.hardware"]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_standard_getprop_output_and_skips_empty_values() {
        let sample = "\
[ro.product.manufacturer]: [samsung]\r\n\
[ro.product.model]: [SM-A528B]\r\n\
[ro.product.device]: [a52sxq]\r\n\
[ro.build.version.release]: [14]\r\n\
[ro.build.version.sdk]: [34]\r\n\
[ro.product.cpu.abilist]: [arm64-v8a,armeabi-v7a,armeabi]\r\n\
[ro.empty.prop]: []\r\n";

        let map = parse_getprop_all(sample);
        assert_eq!(
            map.get("ro.product.manufacturer").map(String::as_str),
            Some("samsung")
        );
        assert_eq!(
            map.get("ro.product.model").map(String::as_str),
            Some("SM-A528B")
        );
        assert_eq!(map.get("ro.empty.prop"), None);
        assert_eq!(
            parse_abi_list(&map),
            vec!["arm64-v8a", "armeabi-v7a", "armeabi"]
        );
    }

    fn props(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs
            .iter()
            .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
            .collect()
    }

    #[test]
    fn detects_manufacturer_skins() {
        assert_eq!(
            detect_os_skin(&props(&[("ro.build.version.oneui", "60100")])).as_deref(),
            Some("One UI 6.1")
        );
        assert_eq!(
            detect_os_skin(&props(&[("ro.build.version.oneui", "50000")])).as_deref(),
            Some("One UI 5.0")
        );
        assert_eq!(
            detect_os_skin(&props(&[("ro.mi.os.version.name", "OS1.0")])).as_deref(),
            Some("Xiaomi HyperOS 1.0")
        );
        assert_eq!(
            detect_os_skin(&props(&[("ro.miui.ui.version.name", "V140")])).as_deref(),
            Some("MIUI V140")
        );
        assert_eq!(
            detect_os_skin(&props(&[("ro.build.version.emui", "EmotionUI_10.1.0")])).as_deref(),
            Some("EMUI 10.1.0")
        );
        assert_eq!(
            detect_os_skin(&props(&[("ro.product.brand", "google")])),
            None
        );
    }

    #[test]
    fn reads_bootloader_state_from_the_available_signals() {
        assert_eq!(
            parse_bootloader_locked(&props(&[("ro.boot.flash.locked", "1")])),
            Some(true)
        );
        assert_eq!(
            parse_bootloader_locked(&props(&[("ro.boot.vbmeta.device_state", "unlocked")])),
            Some(false)
        );
        assert_eq!(
            parse_bootloader_locked(&props(&[("ro.boot.verifiedbootstate", "green")])),
            Some(true)
        );
        assert_eq!(
            parse_bootloader_locked(&props(&[("ro.boot.verifiedbootstate", "orange")])),
            Some(false)
        );
        assert_eq!(parse_bootloader_locked(&props(&[])), None);
    }

    #[test]
    fn formats_baseband_encryption_and_soc() {
        assert_eq!(
            parse_baseband(&props(&[(
                "gsm.version.baseband",
                "A528BXXS8GXE1,A528BXXS8GXE1"
            )]))
            .as_deref(),
            Some("A528BXXS8GXE1")
        );
        assert_eq!(
            parse_baseband(&props(&[("gsm.version.baseband", "unknown")])),
            None
        );
        assert_eq!(
            parse_encryption(&props(&[
                ("ro.crypto.state", "encrypted"),
                ("ro.crypto.type", "file")
            ]))
            .as_deref(),
            Some("Encrypted (file-based)")
        );
        assert_eq!(
            parse_soc(&props(&[
                ("ro.soc.manufacturer", "Qualcomm"),
                ("ro.soc.model", "SM7325")
            ]))
            .as_deref(),
            Some("Qualcomm SM7325")
        );
        assert_eq!(
            parse_soc(&props(&[("ro.board.platform", "mt6785")])).as_deref(),
            Some("mt6785")
        );
        assert_eq!(
            prop_bool(
                &props(&[("ro.treble.enabled", "true")]),
                &["ro.treble.enabled"]
            ),
            Some(true)
        );
    }
}
