use crate::bridge::TransportPreference;
use crate::installer::configure::ClientKind;
use clap::{Parser, Subcommand, ValueEnum};
use std::path::PathBuf;

#[derive(Debug, Clone, Copy, ValueEnum)]
pub enum CliTransport {
    Auto,
    Cep,
    Cli,
}

impl From<CliTransport> for TransportPreference {
    fn from(value: CliTransport) -> Self {
        match value {
            CliTransport::Auto => TransportPreference::Auto,
            CliTransport::Cep => TransportPreference::Cep,
            CliTransport::Cli => TransportPreference::Cli,
        }
    }
}

#[derive(Debug, Parser)]
#[command(
    name = "ae-mcp",
    version,
    about = "Open-source Rust MCP server and live bridge for Adobe After Effects"
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Option<Commands>,
}

#[derive(Debug, Subcommand)]
pub enum Commands {
    Serve {
        #[arg(long, env = "AE_MCP_VERSION")]
        ae_version: Option<u16>,
        #[arg(long, env = "AE_MCP_EXE")]
        ae_exe: Option<PathBuf>,
        #[arg(long, default_value_t = 48721, env = "AE_MCP_PORT")]
        port: u16,
        #[arg(long, value_enum, default_value_t = CliTransport::Auto, env = "AE_MCP_TRANSPORT")]
        transport: CliTransport,
        #[arg(long, default_value_t = false, env = "AE_MCP_ALLOW_EVAL")]
        allow_eval: bool,
        #[arg(long, default_value_t = 60000, env = "AE_MCP_TIMEOUT_MS")]
        timeout_ms: u64,
    },
    Install {
        #[arg(long)]
        ae_version: Option<u16>,
    },
    Uninstall,
    Configure {
        #[arg(long, value_enum)]
        client: ClientKind,
        #[arg(long)]
        ae_version: Option<u16>,
        #[arg(long, default_value_t = 48721)]
        port: u16,
        #[arg(long, default_value_t = false)]
        write: bool,
    },
    Versions,
    Analyze {
        path: PathBuf,
        #[arg(long, default_value_t = 0.55)]
        sensitivity: f64,
        #[arg(long, default_value_t = 0.20)]
        min_gap: f64,
        #[arg(long)]
        max_duration: Option<f64>,
    },
    Doctor {
        #[arg(long, env = "AE_MCP_VERSION")]
        ae_version: Option<u16>,
        #[arg(long, env = "AE_MCP_EXE")]
        ae_exe: Option<PathBuf>,
        #[arg(long, default_value_t = 48721, env = "AE_MCP_PORT")]
        port: u16,
        #[arg(long, default_value_t = false)]
        ping: bool,
    },
}
