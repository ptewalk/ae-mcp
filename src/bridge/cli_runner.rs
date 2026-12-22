use crate::bridge::discovery::AeInstallation;
use crate::bridge::payload::build_cli_runner_script;
use crate::error::{AeMcpError, Result};
use serde_json::Value;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::process::Command;
use uuid::Uuid;

fn ipc_dir() -> Result<PathBuf> {
    let dir = std::env::temp_dir().join("ae-mcp-ipc");
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

pub fn has_fresh_scriptui_panel(year: Option<u16>) -> bool {
    let Ok(dir) = ipc_dir() else {
        return false;
    };
    let candidates: Vec<PathBuf> = year.map_or_else(
        || {
            std::fs::read_dir(&dir)
                .ok()
                .into_iter()
                .flatten()
                .flatten()
                .map(|e| e.path())
                .filter(|p| {
                    p.file_name()
                        .and_then(|n| n.to_str())
                        .is_some_and(|n| n.starts_with("panel_") && n.ends_with(".ready"))
                })
                .collect()
        },
        |y| vec![dir.join(format!("panel_{y}.ready"))],
    );
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    for file in candidates {
        let Ok(content) = std::fs::read_to_string(&file) else {
            continue;
        };
        let Some(ts) = content
            .split('|')
            .next()
            .and_then(|s| s.parse::<u128>().ok())
        else {
            continue;
        };
        if now_ms.saturating_sub(ts) < 5_000 {
            return true;
        }
    }
    false
}

pub async fn run_via_scriptui_panel(
    payload: &Value,
    year: Option<u16>,
    timeout: Duration,
) -> Result<String> {
    let dir = ipc_dir()?;
    let job_id = Uuid::new_v4().to_string();
    let result_path = dir.join(format!("res_{job_id}.json"));
    let script = build_cli_runner_script(payload, &result_path);
    let job_name = year.map_or_else(|| "job_any.jsx".to_string(), |y| format!("job_{y}.jsx"));
    let tmp_job = dir.join(format!("tmp_{job_id}.jsx"));
    let final_job = dir.join(job_name);
    tokio::fs::write(&tmp_job, script.as_bytes()).await?;
    tokio::fs::rename(&tmp_job, &final_job).await?;
    wait_for_result_file(&result_path, None, timeout).await
}

pub async fn run_via_cli(
    install: &AeInstallation,
    payload: &Value,
    timeout: Duration,
) -> Result<String> {
    let dir = ipc_dir()?;
    let job_id = Uuid::new_v4().to_string();
    let script_path = dir.join(format!("cli_{job_id}.jsx"));
    let result_path = dir.join(format!("res_{job_id}.json"));
    let script = build_cli_runner_script(payload, &result_path);
    tokio::fs::write(&script_path, script.as_bytes()).await?;

    #[cfg(target_os = "windows")]
    {
        let mut child = Command::new(&install.executable)
            .arg("-r")
            .arg(&script_path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()?;
        tokio::spawn(async move {
            let _ = child.wait().await;
        });
    }

    #[cfg(target_os = "macos")]
    {
        let apple_script = format!(
            "tell application \"{}\" to DoScriptFile POSIX file \"{}\"",
            install.label,
            script_path.to_string_lossy()
        );
        let mut child = Command::new("osascript")
            .args(["-e", &apple_script])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()?;
        tokio::spawn(async move {
            let _ = child.wait().await;
        });
    }

    wait_for_result_file(&result_path, Some(&script_path), timeout).await
}

async fn wait_for_result_file(
    result_path: &PathBuf,
    cleanup_script: Option<&PathBuf>,
    timeout: Duration,
) -> Result<String> {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if result_path.is_file() {
            let data = tokio::fs::read_to_string(result_path).await?;
            let _ = tokio::fs::remove_file(result_path).await;
            if let Some(sp) = cleanup_script {
                let _ = tokio::fs::remove_file(sp).await;
            }
            return Ok(data);
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    if let Some(sp) = cleanup_script {
        let _ = tokio::fs::remove_file(sp).await;
    }
    Err(AeMcpError::BridgeTimeout(timeout.as_millis() as u64))
}
