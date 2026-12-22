use thiserror::Error;

#[derive(Debug, Error)]
pub enum AeMcpError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("After Effects installation not found: {0}")]
    NoAeFound(String),
    #[error("Bridge timeout after {0} ms")]
    BridgeTimeout(u64),
    #[error("After Effects execution failed: {0}")]
    AeExecution(String),
    #[error("Invalid parameters: {0}")]
    InvalidParams(String),
    #[error("Raw eval_script is disabled; launch with --allow-eval to enable")]
    EvalDisabled,
    #[error("Image processing error: {0}")]
    Image(String),
    #[error("Audio analysis error: {0}")]
    Audio(String),
    #[error("System configuration error: {0}")]
    Config(String),
}

pub type Result<T> = std::result::Result<T, AeMcpError>;
