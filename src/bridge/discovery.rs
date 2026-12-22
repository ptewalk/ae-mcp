use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tokio::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AeInstallation {
    pub year: u16,
    pub label: String,
    pub executable: PathBuf,
    pub support_dir: PathBuf,
    pub running: bool,
}

fn parse_year_from_dir_name(name: &str) -> Option<u16> {
    let prefix = "Adobe After Effects ";
    if !name.starts_with(prefix) {
        return None;
    }
    let rest = name[prefix.len()..].trim();
    let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.len() == 4 {
        digits.parse::<u16>().ok()
    } else {
        None
    }
}

pub fn discover_installations_sync() -> Vec<AeInstallation> {
    let mut installs = Vec::new();
    #[cfg(target_os = "windows")]
    {
        let mut roots = Vec::new();
        if let Ok(pf) = std::env::var("ProgramFiles") {
            roots.push(PathBuf::from(pf).join("Adobe"));
        }
        let default_root = PathBuf::from(r"C:\Program Files\Adobe");
        if !roots.contains(&default_root) {
            roots.push(default_root);
        }
        for root in roots {
            if let Ok(entries) = std::fs::read_dir(&root) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if !path.is_dir() {
                        continue;
                    }
                    let name = entry.file_name().to_string_lossy().to_string();
                    if let Some(year) = parse_year_from_dir_name(&name) {
                        let support_dir = path.join("Support Files");
                        let exe = support_dir.join("AfterFX.exe");
                        if exe.is_file() {
                            installs.push(AeInstallation {
                                year,
                                label: name,
                                executable: exe,
                                support_dir,
                                running: false,
                            });
                        }
                    }
                }
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        let apps = PathBuf::from("/Applications");
        if let Ok(entries) = std::fs::read_dir(&apps) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() {
                    continue;
                }
                let name = entry.file_name().to_string_lossy().to_string();
                if let Some(year) = parse_year_from_dir_name(&name) {
                    let app_bundle = path.join(format!("{name}.app"));
                    let exe = app_bundle
                        .join("Contents")
                        .join("MacOS")
                        .join("After Effects");
                    if exe.is_file() {
                        installs.push(AeInstallation {
                            year,
                            label: name,
                            executable: exe,
                            support_dir: path,
                            running: false,
                        });
                    }
                }
            }
        }
    }
    installs.sort_by(|a, b| b.year.cmp(&a.year));
    installs.dedup_by(|a, b| a.executable == b.executable);
    installs
}

async fn running_executable_paths() -> HashSet<String> {
    let mut paths = HashSet::new();
    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "Get-CimInstance Win32_Process -Filter \"Name='AfterFX.exe'\" -ErrorAction SilentlyContinue | ForEach-Object { $_.ExecutablePath }",
            ])
            .output()
            .await
        {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                for line in text.lines() {
                    let trimmed = line.trim();
                    if !trimmed.is_empty() {
                        paths.insert(trimmed.to_ascii_lowercase());
                    }
                }
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("ps").args(["-axo", "command"]).output().await {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                for line in text.lines() {
                    if line.contains("Adobe After Effects") {
                        paths.insert(line.trim().to_ascii_lowercase());
                    }
                }
            }
        }
    }
    paths
}

pub async fn discover_installations() -> Vec<AeInstallation> {
    let mut installs = discover_installations_sync();
    let active = running_executable_paths().await;
    for inst in &mut installs {
        let exe_lower = inst.executable.to_string_lossy().to_ascii_lowercase();
        inst.running = active.contains(&exe_lower) || active.iter().any(|p| p.contains(&exe_lower));
    }
    installs
}

pub async fn resolve_target_installation(
    target_year: Option<u16>,
    explicit_exe: Option<&Path>,
) -> Option<AeInstallation> {
    if let Some(exe) = explicit_exe {
        if exe.is_file() {
            let support_dir = exe
                .parent()
                .map(Path::to_path_buf)
                .unwrap_or_else(|| PathBuf::from("."));
            let label = exe
                .ancestors()
                .find_map(|p| {
                    p.file_name()
                        .and_then(|n| n.to_str())
                        .filter(|n| n.starts_with("Adobe After Effects "))
                        .map(String::from)
                })
                .unwrap_or_else(|| "Adobe After Effects".to_string());
            let year = parse_year_from_dir_name(&label).unwrap_or(target_year.unwrap_or(0));
            let active = running_executable_paths().await;
            let exe_lower = exe.to_string_lossy().to_ascii_lowercase();
            let running = active.contains(&exe_lower);
            return Some(AeInstallation {
                year,
                label,
                executable: exe.to_path_buf(),
                support_dir,
                running,
            });
        }
    }
    let installs = discover_installations().await;
    if let Some(year) = target_year {
        if let Some(found) = installs.iter().find(|i| i.year == year) {
            return Some(found.clone());
        }
    }
    if let Some(running) = installs.iter().find(|i| i.running) {
        return Some(running.clone());
    }
    installs.into_iter().next()
}

pub fn cep_extensions_dir() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        dirs::config_dir().map(|d| d.join("Adobe").join("CEP").join("extensions"))
    }
    #[cfg(target_os = "macos")]
    {
        dirs::home_dir().map(|d| {
            d.join("Library")
                .join("Application Support")
                .join("Adobe")
                .join("CEP")
                .join("extensions")
        })
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        dirs::config_dir().map(|d| d.join("adobe").join("cep").join("extensions"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ae_directory_year() {
        assert_eq!(
            parse_year_from_dir_name("Adobe After Effects 2027"),
            Some(2027)
        );
        assert_eq!(
            parse_year_from_dir_name("Adobe After Effects 2025"),
            Some(2025)
        );
        assert_eq!(parse_year_from_dir_name("Adobe Photoshop 2026"), None);
    }
}
