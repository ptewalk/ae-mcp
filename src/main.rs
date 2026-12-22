mod audio;
mod bridge;
mod catalog;
mod cli;
mod error;
mod imaging;
mod installer;
mod mcp;

use crate::audio::{analyze_audio_file, AudioAnalyzeOptions};
use crate::bridge::discovery::{cep_extensions_dir, discover_installations};
use crate::bridge::{AeBridge, BridgeTarget, TransportPreference};
use crate::cli::{Cli, Commands};
use crate::installer::configure::{render_client_snippet, write_client_config};
use crate::installer::{check_cep_debug_mode, install_bridge, is_cep_installed, uninstall_bridge};
use crate::mcp::protocol::run_stdio_server;
use clap::Parser;
use serde_json::json;
use std::time::Duration;

#[tokio::main]
async fn main() {
    if let Err(err) = run().await {
        eprintln!("ae-mcp error: {err}");
        std::process::exit(1);
    }
}

async fn run() -> error::Result<()> {
    let cli = Cli::parse();
    let cmd = cli.command.unwrap_or_else(|| Commands::Serve {
        ae_version: std::env::var("AE_MCP_VERSION")
            .ok()
            .and_then(|v| v.parse().ok()),
        ae_exe: std::env::var("AE_MCP_EXE").ok().map(Into::into),
        port: std::env::var("AE_MCP_PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(48721),
        transport: cli::CliTransport::Auto,
        allow_eval: std::env::var("AE_MCP_ALLOW_EVAL")
            .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
            .unwrap_or(false),
        timeout_ms: 60000,
    });

    match cmd {
        Commands::Serve {
            ae_version,
            ae_exe,
            port,
            transport,
            allow_eval,
            timeout_ms,
        } => {
            let bridge = AeBridge::new(
                BridgeTarget {
                    version_year: ae_version,
                    explicit_exe: ae_exe,
                    transport: transport.into(),
                    allow_eval,
                },
                Duration::from_millis(timeout_ms),
            );
            let bound = bridge.start(port).await?;
            eprintln!(
                "ae-mcp v{} listening on 127.0.0.1:{}",
                env!("CARGO_PKG_VERSION"),
                bound
            );
            run_stdio_server(bridge).await?;
        }
        Commands::Install { ae_version } => {
            let report = install_bridge(ae_version)?;
            println!("{}", serde_json::to_string_pretty(&report)?);
        }
        Commands::Uninstall => match uninstall_bridge()? {
            Some(removed) => println!("Removed CEP bridge at {}", removed.display()),
            None => println!("CEP bridge was not installed."),
        },
        Commands::Configure {
            client,
            ae_version,
            port,
            write,
        } => {
            if write {
                let target = write_client_config(client, ae_version, port)?;
                println!("Updated MCP config at {}", target.display());
            } else {
                let (path, snippet) = render_client_snippet(client, ae_version, port)?;
                println!(
                    "Target config path: {}\n\n{}\n\nPass --write to apply automatically.",
                    path.display(),
                    snippet
                );
            }
        }
        Commands::Versions => {
            let installs = discover_installations().await;
            println!("{}", serde_json::to_string_pretty(&installs)?);
        }
        Commands::Analyze {
            path,
            sensitivity,
            min_gap,
            max_duration,
        } => {
            let analysis = analyze_audio_file(
                &path,
                AudioAnalyzeOptions {
                    sensitivity: Some(sensitivity),
                    min_gap_sec: Some(min_gap),
                    max_duration_sec: max_duration,
                    bpm_min: None,
                    bpm_max: None,
                },
            )?;
            println!("{}", serde_json::to_string_pretty(&analysis)?);
        }
        Commands::Doctor {
            ae_version,
            ae_exe,
            port,
            ping,
        } => {
            let bridge = AeBridge::new(
                BridgeTarget {
                    version_year: ae_version,
                    explicit_exe: ae_exe,
                    transport: TransportPreference::Auto,
                    allow_eval: false,
                },
                Duration::from_secs(20),
            );
            let _ = bridge.start(port).await;
            let status = bridge.status().await;
            let mut report = json!({
                "serverVersion": env!("CARGO_PKG_VERSION"),
                "operationCount": catalog::operation_count(),
                "cepExtensionsDir": cep_extensions_dir().map(|p| p.to_string_lossy().to_string()),
                "cepPanelInstalled": is_cep_installed(),
                "cepDebugModeEnabled": check_cep_debug_mode(),
                "bridge": status
            });
            if ping {
                match bridge
                    .execute(
                        "project.info",
                        json!({"mode": "single", "operation": "project.info", "args": {}}),
                        Some(35_000),
                    )
                    .await
                {
                    Ok(res) => report["livePing"] = res,
                    Err(e) => report["livePing"] = json!({"ok": false, "error": e.to_string()}),
                }
            }
            println!("{}", serde_json::to_string_pretty(&report)?);
        }
    }
    Ok(())
}
