pub mod configure;

use crate::bridge::discovery::{cep_extensions_dir, discover_installations_sync};
use crate::bridge::payload::{
    CEP_APP_JS, CEP_HOST_JSX, CEP_INDEX_HTML, CEP_MANIFEST_XML, CEP_STYLE_CSS, PANEL_JSX,
};
use crate::error::{AeMcpError, Result};
use serde::Serialize;
use std::path::PathBuf;

pub const CEP_BUNDLE_ID: &str = "com.aemcp.bridge";

#[derive(Debug, Serialize)]
pub struct InstallReport {
    pub cep_dir: String,
    pub csxs_debug_enabled: Vec<String>,
    pub scriptui_installed: Vec<String>,
    pub scriptui_skipped: Vec<String>,
}

pub fn install_bridge(target_year: Option<u16>) -> Result<InstallReport> {
    let ext_root = cep_extensions_dir().ok_or_else(|| {
        AeMcpError::Config("Could not determine Adobe CEP extensions directory".to_string())
    })?;
    let bundle_dir = ext_root.join(CEP_BUNDLE_ID);
    std::fs::create_dir_all(bundle_dir.join("CSXS"))?;
    std::fs::create_dir_all(bundle_dir.join("host"))?;

    std::fs::write(
        bundle_dir.join("CSXS").join("manifest.xml"),
        CEP_MANIFEST_XML,
    )?;
    std::fs::write(bundle_dir.join("index.html"), CEP_INDEX_HTML)?;
    std::fs::write(bundle_dir.join("style.css"), CEP_STYLE_CSS)?;
    std::fs::write(bundle_dir.join("app.js"), CEP_APP_JS)?;
    std::fs::write(bundle_dir.join("host").join("bridge.jsx"), CEP_HOST_JSX)?;

    let csxs_enabled = enable_cep_debug_mode()?;

    let mut scriptui_installed = Vec::new();
    let mut scriptui_skipped = Vec::new();
    for inst in discover_installations_sync() {
        if let Some(y) = target_year {
            if inst.year != y {
                continue;
            }
        }
        let panel_dir = inst.support_dir.join("Scripts").join("ScriptUI Panels");
        let target_file = panel_dir.join("AE_MCP_Bridge.jsx");
        match std::fs::create_dir_all(&panel_dir)
            .and_then(|_| std::fs::write(&target_file, PANEL_JSX))
        {
            Ok(_) => scriptui_installed.push(target_file.to_string_lossy().to_string()),
            Err(_) => scriptui_skipped.push(target_file.to_string_lossy().to_string()),
        }
    }

    Ok(InstallReport {
        cep_dir: bundle_dir.to_string_lossy().to_string(),
        csxs_debug_enabled: csxs_enabled,
        scriptui_installed,
        scriptui_skipped,
    })
}

pub fn uninstall_bridge() -> Result<Option<PathBuf>> {
    let ext_root = cep_extensions_dir().ok_or_else(|| {
        AeMcpError::Config("Could not determine Adobe CEP extensions directory".to_string())
    })?;
    let bundle_dir = ext_root.join(CEP_BUNDLE_ID);
    if bundle_dir.exists() {
        std::fs::remove_dir_all(&bundle_dir)?;
        return Ok(Some(bundle_dir));
    }
    Ok(None)
}

pub fn is_cep_installed() -> bool {
    cep_extensions_dir()
        .map(|d| {
            d.join(CEP_BUNDLE_ID)
                .join("CSXS")
                .join("manifest.xml")
                .is_file()
        })
        .unwrap_or(false)
}

pub fn check_cep_debug_mode() -> bool {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        for ver in 10..=14 {
            let key_path = format!(r"Software\Adobe\CSXS.{ver}");
            if let Ok(key) = hkcu.open_subkey(&key_path) {
                if let Ok(val) = key.get_value::<String, _>("PlayerDebugMode") {
                    if val == "1" {
                        return true;
                    }
                }
            }
        }
        false
    }
    #[cfg(target_os = "macos")]
    {
        for ver in 10..=14 {
            if let Ok(out) = std::process::Command::new("defaults")
                .args(["read", &format!("com.adobe.CSXS.{ver}"), "PlayerDebugMode"])
                .output()
            {
                if out.status.success() && String::from_utf8_lossy(&out.stdout).trim() == "1" {
                    return true;
                }
            }
        }
        false
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        false
    }
}

fn enable_cep_debug_mode() -> Result<Vec<String>> {
    let mut enabled = Vec::new();
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        for ver in 9..=15 {
            let key_path = format!(r"Software\Adobe\CSXS.{ver}");
            let (key, _) = hkcu.create_subkey(&key_path).map_err(|e| {
                AeMcpError::Config(format!("Registry write failed for {key_path}: {e}"))
            })?;
            key.set_value("PlayerDebugMode", &"1")
                .map_err(|e| AeMcpError::Config(format!("Failed to set PlayerDebugMode: {e}")))?;
            enabled.push(format!("CSXS.{ver}"));
        }
    }
    #[cfg(target_os = "macos")]
    {
        for ver in 9..=15 {
            let domain = format!("com.adobe.CSXS.{ver}");
            let status = std::process::Command::new("defaults")
                .args(["write", &domain, "PlayerDebugMode", "1"])
                .status()?;
            if status.success() {
                enabled.push(format!("CSXS.{ver}"));
            }
        }
    }
    Ok(enabled)
}
