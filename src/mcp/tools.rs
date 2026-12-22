use crate::audio::{analyze_audio_file, AudioAnalyzeOptions};
use crate::bridge::{AeBridge, TransportPreference};
use crate::catalog::{operation_count, query_catalog};
use crate::error::{AeMcpError, Result};
use crate::imaging::{convert_png_to_jpeg, stitch_contact_sheet};
use base64::Engine;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use uuid::Uuid;

pub fn list_tools() -> Vec<Value> {
    vec![
        json!({
            "name": "ae_status",
            "description": "Inspect live bridge status, connected CEP panels, installed and running After Effects versions, and active target.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "ping": { "type": "boolean", "description": "If true, also query the active AE session for project/comp state." }
                }
            }
        }),
        json!({
            "name": "ae_set_target",
            "description": "Switch the targeted After Effects version (e.g. 2026 or 2027), explicit executable path, or bridge transport preference.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "version": { "type": "integer", "description": "Target After Effects year (e.g. 2025, 2026, 2027)." },
                    "executable": { "type": "string", "description": "Optional explicit path to AfterFX.exe or After Effects binary." },
                    "transport": { "type": "string", "enum": ["auto", "cep", "cli"], "description": "Preferred bridge transport." }
                }
            }
        }),
        json!({
            "name": "ae_catalog",
            "description": "Search all 215+ structured After Effects operations supported by ae_do and ae_batch with their argument schemas.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "Optional substring filter across operation name, summary, and category." },
                    "category": { "type": "string", "description": "Optional category filter (project, item, footage, comp, layer, transform, property, keyframe, expression, effect, shape, text, mask, marker, timeline, render, motion, font, egp, command, pref, viewer, camera, light)." }
                }
            }
        }),
        json!({
            "name": "ae_project_info",
            "description": "Return the open After Effects project path, bit depth, dirty flag, and complete item tree (comps, folders, footage).",
            "inputSchema": { "type": "object", "properties": {} }
        }),
        json!({
            "name": "ae_comp_info",
            "description": "Inspect composition settings, dimensions, frame rate, work area, renderer, and layer stack.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "comp": { "description": "Composition name or numeric ID. Omit for active composition." }
                }
            }
        }),
        json!({
            "name": "ae_layer_info",
            "description": "Inspect one layer or all layers in a composition, optionally including transforms, effects, masks, keyframes, and expressions.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "comp": { "description": "Composition name or ID. Omit for active composition." },
                    "layer": { "description": "1-based layer index, layer name, or 'all'." },
                    "includeProperties": { "type": "boolean", "description": "Include transform, effects, masks, keyframes, and expressions." }
                }
            }
        }),
        json!({
            "name": "ae_do",
            "description": "Execute a single structured After Effects operation inside one automatic undo group. Use ae_catalog to inspect all 100+ operations.",
            "inputSchema": {
                "type": "object",
                "required": ["operation"],
                "properties": {
                    "operation": { "type": "string" },
                    "args": { "type": "object" },
                    "timeoutMs": { "type": "integer" }
                }
            }
        }),
        json!({
            "name": "ae_batch",
            "description": "Execute many structured operations atomically in a single After Effects undo group and single bridge round-trip.",
            "inputSchema": {
                "type": "object",
                "required": ["operations"],
                "properties": {
                    "operations": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "required": ["operation"],
                            "properties": {
                                "operation": { "type": "string" },
                                "args": { "type": "object" }
                            }
                        }
                    },
                    "undoLabel": { "type": "string" },
                    "stopOnError": { "type": "boolean" },
                    "timeoutMs": { "type": "integer" }
                }
            }
        }),
        json!({
            "name": "ae_save_project",
            "description": "Save the open After Effects project in place or Save As to a new .aep path (creating parent folders automatically).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "Optional target .aep file path." }
                }
            }
        }),
        json!({
            "name": "ae_open_project",
            "description": "Open an After Effects .aep project file on disk and return the loaded project snapshot.",
            "inputSchema": {
                "type": "object",
                "required": ["path"],
                "properties": {
                    "path": { "type": "string", "description": "Absolute path to the .aep project file." }
                }
            }
        }),
        json!({
            "name": "ae_analyze_audio",
            "description": "Native pure-Rust DSP analyzer for WAV, MP3, FLAC, OGG, and M4A tracks. Extracts exact BPM, sub-bass kick/808 slam timestamps, major drop timestamps, phase-locked beat grid, peak/RMS dBFS, and energy curve without external Python or FFmpeg.",
            "inputSchema": {
                "type": "object",
                "required": ["path"],
                "properties": {
                    "path": { "type": "string", "description": "Path to audio file (WAV, MP3, FLAC, OGG, M4A/MP4)." },
                    "sensitivity": { "type": "number", "description": "Kick onset sensitivity 0.05-0.95 (default 0.55)." },
                    "minGapSec": { "type": "number", "description": "Minimum spacing in seconds between detected kicks (default 0.20)." },
                    "maxDurationSec": { "type": "number", "description": "Optional analysis cutoff duration in seconds." },
                    "bpmMin": { "type": "number", "description": "Minimum BPM search bound (default 72)." },
                    "bpmMax": { "type": "number", "description": "Maximum BPM search bound (default 186)." }
                }
            }
        }),
        json!({
            "name": "ae_diff_comp",
            "description": "Compare two compositions in the active After Effects project and report settings, added/removed layers, and timing/flag differences.",
            "inputSchema": {
                "type": "object",
                "required": ["compA", "compB"],
                "properties": {
                    "compA": { "description": "Baseline composition name or ID." },
                    "compB": { "description": "Comparison composition name or ID." }
                }
            }
        }),
        json!({
            "name": "ae_render_frame",
            "description": "Render a composition frame directly to PNG or JPEG without modifying the Render Queue, with optional inline image return.",
            "inputSchema": {
                "type": "object",
                "required": ["outPath"],
                "properties": {
                    "comp": { "description": "Composition name or ID. Omit for active composition." },
                    "time": { "type": "number", "description": "Timestamp in seconds." },
                    "outPath": { "type": "string", "description": "Destination .png or .jpg path." },
                    "jpegQuality": { "type": "integer", "description": "JPEG quality 1-100 when outPath ends with .jpg/.jpeg (default 92)." },
                    "returnImage": { "type": "boolean", "description": "Return the rendered frame inline as an MCP image content block." }
                }
            }
        }),
        json!({
            "name": "ae_render_preview_strip",
            "description": "Render multiple timestamps in one AE call and stitch a labeled contact sheet grid in Rust for fast visual QA.",
            "inputSchema": {
                "type": "object",
                "required": ["times", "outPath"],
                "properties": {
                    "comp": { "description": "Composition name or ID. Omit for active composition." },
                    "times": { "type": "array", "items": { "type": "number" }, "description": "Timestamps in seconds to capture." },
                    "outPath": { "type": "string", "description": "Destination .jpg or .png contact sheet path." },
                    "columns": { "type": "integer", "description": "Grid column count (default 4)." },
                    "tileWidth": { "type": "integer", "description": "Width of each tile in pixels (default 480)." },
                    "returnImage": { "type": "boolean", "description": "Return the stitched contact sheet inline as an MCP image content block." }
                }
            }
        }),
        json!({
            "name": "ae_audit_expressions",
            "description": "Scan every layer and property in a composition or whole project for broken expressions across sampled timestamps.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "comp": { "description": "Optional composition name or ID. Omit to audit every composition in the project." },
                    "times": { "type": "array", "items": { "type": "number" }, "description": "Optional sample timestamps in seconds." }
                }
            }
        }),
        json!({
            "name": "ae_render_video",
            "description": "Queue a composition in After Effects Render Queue, configure templates and output path, and render the video.",
            "inputSchema": {
                "type": "object",
                "required": ["comp", "outputPath"],
                "properties": {
                    "comp": { "description": "Composition name or ID." },
                    "outputPath": { "type": "string", "description": "Target video output path." },
                    "renderTemplate": { "type": "string", "description": "Render settings template (default 'Best Settings')." },
                    "outputTemplate": { "type": "string", "description": "Output module template (e.g. 'H.264 - Match Render Settings - 40 Mbps')." },
                    "timeSpanStart": { "type": "number" },
                    "timeSpanDuration": { "type": "number" },
                    "clearQueue": { "type": "boolean", "description": "Clear existing Render Queue items before queueing (default true)." },
                    "timeoutMs": { "type": "integer", "description": "Render timeout in milliseconds (default 900000)." }
                }
            }
        }),
        json!({
            "name": "ae_eval_script",
            "description": "Execute raw ExtendScript inside After Effects (disabled by default; requires launching ae-mcp with --allow-eval).",
            "inputSchema": {
                "type": "object",
                "required": ["code"],
                "properties": {
                    "code": { "type": "string" },
                    "timeoutMs": { "type": "integer" }
                }
            }
        }),
    ]
}

fn text_result(value: Value, is_error: bool) -> Value {
    let text = serde_json::to_string_pretty(&value).unwrap_or_else(|_| value.to_string());
    json!({
        "content": [{ "type": "text", "text": text }],
        "isError": is_error
    })
}

fn is_ae_error(val: &Value) -> bool {
    !val.get("ok").and_then(Value::as_bool).unwrap_or(false)
}

pub async fn call_tool(name: &str, args: Value, bridge: &AeBridge) -> Result<Value> {
    match name {
        "ae_status" => {
            let status = bridge.status().await;
            let mut out = json!({
                "ok": true,
                "serverVersion": env!("CARGO_PKG_VERSION"),
                "operationCount": operation_count(),
                "bridge": status
            });
            if args.get("ping").and_then(Value::as_bool).unwrap_or(false) {
                match bridge
                    .execute(
                        "project.info",
                        json!({"mode": "single", "operation": "project.info", "args": {}}),
                        Some(15_000),
                    )
                    .await
                {
                    Ok(live) => {
                        out["liveSession"] = live;
                    }
                    Err(e) => {
                        out["liveSession"] = json!({"ok": false, "error": e.to_string()});
                    }
                }
            }
            Ok(text_result(out, false))
        }
        "ae_set_target" => {
            let year = args
                .get("version")
                .and_then(Value::as_u64)
                .map(|v| v as u16);
            let exe = args
                .get("executable")
                .and_then(Value::as_str)
                .map(PathBuf::from);
            let transport = match args.get("transport").and_then(Value::as_str) {
                Some("auto") => Some(TransportPreference::Auto),
                Some("cep") => Some(TransportPreference::Cep),
                Some("cli") => Some(TransportPreference::Cli),
                Some(other) => {
                    return Err(AeMcpError::InvalidParams(format!(
                        "Unknown transport: {other}"
                    )))
                }
                None => None,
            };
            bridge.set_target(year, exe, transport).await;
            let status = bridge.status().await;
            Ok(text_result(json!({"ok": true, "bridge": status}), false))
        }
        "ae_catalog" => {
            let query = args.get("query").and_then(Value::as_str);
            let category = args.get("category").and_then(Value::as_str);
            let ops = query_catalog(query, category);
            Ok(text_result(
                json!({
                    "ok": true,
                    "totalOperations": operation_count(),
                    "matched": ops.len(),
                    "operations": ops
                }),
                false,
            ))
        }
        "ae_project_info" => {
            let res = bridge
                .execute(
                    "project.info",
                    json!({"mode": "single", "operation": "project.info", "args": {}}),
                    None,
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_comp_info" => {
            let res = bridge
                .execute(
                    "comp.info",
                    json!({"mode": "single", "operation": "comp.info", "args": args}),
                    None,
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_layer_info" => {
            let res = bridge
                .execute(
                    "layer.info",
                    json!({"mode": "single", "operation": "layer.info", "args": args}),
                    None,
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_do" => {
            let op = args
                .get("operation")
                .and_then(Value::as_str)
                .ok_or_else(|| AeMcpError::InvalidParams("operation is required".to_string()))?;
            let op_args = args.get("args").cloned().unwrap_or_else(|| json!({}));
            let timeout = args.get("timeoutMs").and_then(Value::as_u64);
            let res = bridge
                .execute(
                    op,
                    json!({"mode": "single", "operation": op, "args": op_args}),
                    timeout,
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_batch" => {
            let ops = args
                .get("operations")
                .and_then(Value::as_array)
                .ok_or_else(|| {
                    AeMcpError::InvalidParams("operations array is required".to_string())
                })?;
            let stop_on_error = args
                .get("stopOnError")
                .and_then(Value::as_bool)
                .unwrap_or(true);
            let undo_label = args
                .get("undoLabel")
                .and_then(Value::as_str)
                .unwrap_or("ae-mcp batch");
            let timeout = args.get("timeoutMs").and_then(Value::as_u64);
            let res = bridge
                .execute(
                    "batch",
                    json!({
                        "mode": "batch",
                        "operations": ops,
                        "stopOnError": stop_on_error,
                        "undoLabel": undo_label
                    }),
                    timeout,
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_save_project" => {
            let res = bridge
                .execute(
                    "project.save",
                    json!({"mode": "single", "operation": "project.save", "args": args}),
                    None,
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_open_project" => {
            let path = args
                .get("path")
                .and_then(Value::as_str)
                .ok_or_else(|| AeMcpError::InvalidParams("path is required".to_string()))?;
            if !Path::new(path).is_file() {
                return Err(AeMcpError::InvalidParams(format!(
                    "Project file does not exist: {path}"
                )));
            }
            let res = bridge
                .execute(
                    "project.open",
                    json!({"mode": "single", "operation": "project.open", "args": {"path": path}}),
                    None,
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_analyze_audio" => handle_analyze_audio(args).await,
        "ae_diff_comp" => handle_diff_comp(args, bridge).await,
        "ae_render_frame" => handle_render_frame(args, bridge).await,
        "ae_render_preview_strip" => handle_render_preview_strip(args, bridge).await,
        "ae_audit_expressions" => {
            let res = bridge
                .execute(
                    "expression.audit",
                    json!({"mode": "single", "operation": "expression.audit", "args": args}),
                    Some(120_000),
                )
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        "ae_render_video" => handle_render_video(args, bridge).await,
        "ae_eval_script" => {
            if !bridge.allow_eval().await {
                return Err(AeMcpError::EvalDisabled);
            }
            let code = args
                .get("code")
                .and_then(Value::as_str)
                .ok_or_else(|| AeMcpError::InvalidParams("code is required".to_string()))?;
            let timeout = args.get("timeoutMs").and_then(Value::as_u64);
            let res = bridge
                .execute("eval", json!({"mode": "eval", "code": code}), timeout)
                .await?;
            Ok(text_result(res.clone(), is_ae_error(&res)))
        }
        other => Err(AeMcpError::InvalidParams(format!("Unknown tool: {other}"))),
    }
}

async fn wait_for_written_file(path: &Path, timeout: Duration) -> Result<()> {
    let deadline = Instant::now() + timeout;
    let mut last_len: Option<u64> = None;
    let mut stable_ticks: u8 = 0;
    while Instant::now() < deadline {
        if let Ok(meta) = tokio::fs::metadata(path).await {
            let len = meta.len();
            if len > 0 {
                if last_len == Some(len) {
                    stable_ticks += 1;
                    if stable_ticks >= 2 && image::image_dimensions(path).is_ok() {
                        return Ok(());
                    }
                } else {
                    last_len = Some(len);
                    stable_ticks = 0;
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(40)).await;
    }
    Err(AeMcpError::Image(format!(
        "Timed out waiting for After Effects frame output: {}",
        path.display()
    )))
}

async fn handle_render_frame(args: Value, bridge: &AeBridge) -> Result<Value> {
    let out_str = args
        .get("outPath")
        .and_then(Value::as_str)
        .ok_or_else(|| AeMcpError::InvalidParams("outPath is required".to_string()))?;
    let time = args.get("time").and_then(Value::as_f64).unwrap_or(0.0);
    let comp = args.get("comp").cloned().unwrap_or(Value::Null);
    let return_image = args
        .get("returnImage")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let quality = args
        .get("jpegQuality")
        .and_then(Value::as_u64)
        .unwrap_or(92)
        .clamp(1, 100) as u8;

    let out_path = PathBuf::from(out_str);
    let ext = out_path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("png")
        .to_ascii_lowercase();
    let wants_jpeg = ext == "jpg" || ext == "jpeg";
    let png_target = if wants_jpeg {
        std::env::temp_dir().join(format!("aemcp_frame_{}.png", Uuid::new_v4()))
    } else {
        out_path.clone()
    };

    let res = bridge
        .execute(
            "render.frame",
            json!({
                "mode": "single",
                "operation": "render.frame",
                "args": {
                    "comp": comp,
                    "time": time,
                    "outPath": png_target.to_string_lossy()
                }
            }),
            Some(120_000),
        )
        .await?;

    if is_ae_error(&res) {
        return Ok(text_result(res, true));
    }

    wait_for_written_file(&png_target, Duration::from_secs(20)).await?;

    if wants_jpeg {
        convert_png_to_jpeg(&png_target, &out_path, quality)?;
        let _ = std::fs::remove_file(&png_target);
    }

    let summary = json!({
        "ok": true,
        "path": out_path.to_string_lossy(),
        "time": time,
        "format": if wants_jpeg { "jpeg" } else { "png" },
        "transport": res.get("transport"),
        "roundtripMs": res.get("roundtripMs")
    });

    if return_image {
        let bytes = std::fs::read(&out_path)?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
        let mime = if wants_jpeg {
            "image/jpeg"
        } else {
            "image/png"
        };
        return Ok(json!({
            "content": [
                { "type": "text", "text": serde_json::to_string_pretty(&summary).unwrap_or_default() },
                { "type": "image", "data": b64, "mimeType": mime }
            ],
            "isError": false
        }));
    }

    Ok(text_result(summary, false))
}

async fn handle_render_preview_strip(args: Value, bridge: &AeBridge) -> Result<Value> {
    let times = args
        .get("times")
        .and_then(Value::as_array)
        .ok_or_else(|| AeMcpError::InvalidParams("times array is required".to_string()))?;
    let out_str = args
        .get("outPath")
        .and_then(Value::as_str)
        .ok_or_else(|| AeMcpError::InvalidParams("outPath is required".to_string()))?;
    let comp = args.get("comp").cloned().unwrap_or(Value::Null);
    let cols = args.get("columns").and_then(Value::as_u64).unwrap_or(4) as u32;
    let tile_w = args.get("tileWidth").and_then(Value::as_u64).unwrap_or(480) as u32;
    let return_image = args
        .get("returnImage")
        .and_then(Value::as_bool)
        .unwrap_or(false);

    let tmp_dir = std::env::temp_dir().join(format!("aemcp_strip_{}", Uuid::new_v4()));
    std::fs::create_dir_all(&tmp_dir)?;

    let mut frames_spec = Vec::with_capacity(times.len());
    let mut png_paths = Vec::with_capacity(times.len());
    for (idx, t_val) in times.iter().enumerate() {
        let t = t_val.as_f64().ok_or_else(|| {
            AeMcpError::InvalidParams("Every time entry must be numeric".to_string())
        })?;
        let p = tmp_dir.join(format!("frame_{idx:03}.png"));
        frames_spec.push(json!({ "time": t, "outPath": p.to_string_lossy() }));
        png_paths.push(p);
    }

    let res = bridge
        .execute(
            "render.frames_batch",
            json!({
                "mode": "single",
                "operation": "render.frames_batch",
                "args": {
                    "comp": comp,
                    "frames": frames_spec
                }
            }),
            Some(240_000),
        )
        .await?;

    if is_ae_error(&res) {
        let _ = std::fs::remove_dir_all(&tmp_dir);
        return Ok(text_result(res, true));
    }

    for p in &png_paths {
        wait_for_written_file(p, Duration::from_secs(25)).await?;
    }

    let out_path = Path::new(out_str);
    let (w, h) = stitch_contact_sheet(&png_paths, out_path, cols, tile_w, 90)?;
    let _ = std::fs::remove_dir_all(&tmp_dir);

    let summary = json!({
        "ok": true,
        "path": out_str,
        "framesCount": png_paths.len(),
        "width": w,
        "height": h,
        "transport": res.get("transport"),
        "roundtripMs": res.get("roundtripMs")
    });

    if return_image {
        let bytes = std::fs::read(out_path)?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
        let mime = if out_str.to_ascii_lowercase().ends_with(".png") {
            "image/png"
        } else {
            "image/jpeg"
        };
        return Ok(json!({
            "content": [
                { "type": "text", "text": serde_json::to_string_pretty(&summary).unwrap_or_default() },
                { "type": "image", "data": b64, "mimeType": mime }
            ],
            "isError": false
        }));
    }

    Ok(text_result(summary, false))
}

async fn handle_render_video(args: Value, bridge: &AeBridge) -> Result<Value> {
    let comp = args
        .get("comp")
        .cloned()
        .ok_or_else(|| AeMcpError::InvalidParams("comp is required".to_string()))?;
    let output_path = args
        .get("outputPath")
        .and_then(Value::as_str)
        .ok_or_else(|| AeMcpError::InvalidParams("outputPath is required".to_string()))?;
    let clear_queue = args
        .get("clearQueue")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let timeout_ms = args
        .get("timeoutMs")
        .and_then(Value::as_u64)
        .unwrap_or(900_000);

    let mut ops = Vec::new();
    if clear_queue {
        ops.push(json!({"operation": "render.clear_queue", "args": {}}));
    }
    ops.push(json!({"operation": "render.add_to_queue", "args": {"comp": comp}}));

    let mut out_args = json!({
        "outputPath": output_path,
        "renderTemplate": args.get("renderTemplate").and_then(Value::as_str).unwrap_or("Best Settings")
    });
    if let Some(ot) = args.get("outputTemplate").and_then(Value::as_str) {
        out_args["outputTemplate"] = Value::String(ot.to_string());
    }
    if let Some(ts) = args.get("timeSpanStart").and_then(Value::as_f64) {
        out_args["timeSpanStart"] = json!(ts);
    }
    if let Some(td) = args.get("timeSpanDuration").and_then(Value::as_f64) {
        out_args["timeSpanDuration"] = json!(td);
    }
    ops.push(json!({"operation": "render.set_output", "args": out_args}));

    let prep = bridge
        .execute(
            "render.prepare",
            json!({"mode": "batch", "operations": ops, "stopOnError": true, "undoLabel": "ae-mcp render queue"}),
            Some(60_000),
        )
        .await?;
    if is_ae_error(&prep) {
        return Ok(text_result(prep, true));
    }

    let rendered = bridge
        .execute(
            "render.start",
            json!({"mode": "single", "operation": "render.start", "args": {}}),
            Some(timeout_ms),
        )
        .await?;
    let file_size = std::fs::metadata(output_path).map(|m| m.len()).ok();
    Ok(text_result(
        json!({
            "ok": !is_ae_error(&rendered),
            "outputPath": output_path,
            "fileSizeBytes": file_size,
            "render": rendered
        }),
        is_ae_error(&rendered),
    ))
}

async fn handle_analyze_audio(args: Value) -> Result<Value> {
    let path_str = args
        .get("path")
        .and_then(Value::as_str)
        .ok_or_else(|| AeMcpError::InvalidParams("path is required".to_string()))?
        .to_string();
    let opts = AudioAnalyzeOptions {
        sensitivity: args.get("sensitivity").and_then(Value::as_f64),
        min_gap_sec: args.get("minGapSec").and_then(Value::as_f64),
        max_duration_sec: args.get("maxDurationSec").and_then(Value::as_f64),
        bpm_min: args.get("bpmMin").and_then(Value::as_f64),
        bpm_max: args.get("bpmMax").and_then(Value::as_f64),
    };
    let analysis =
        tokio::task::spawn_blocking(move || analyze_audio_file(Path::new(&path_str), opts))
            .await
            .map_err(|e| AeMcpError::Audio(format!("Audio analysis task panicked: {e}")))??;

    Ok(text_result(
        json!({
            "ok": true,
            "analysis": analysis
        }),
        false,
    ))
}

async fn handle_diff_comp(args: Value, bridge: &AeBridge) -> Result<Value> {
    let comp_a = args
        .get("compA")
        .cloned()
        .ok_or_else(|| AeMcpError::InvalidParams("compA is required".to_string()))?;
    let comp_b = args
        .get("compB")
        .cloned()
        .ok_or_else(|| AeMcpError::InvalidParams("compB is required".to_string()))?;

    let res = bridge
        .execute(
            "comp.diff",
            json!({
                "mode": "batch",
                "operations": [
                    {"operation": "comp.info", "args": {"comp": comp_a}},
                    {"operation": "comp.info", "args": {"comp": comp_b}}
                ],
                "stopOnError": true
            }),
            None,
        )
        .await?;
    if is_ae_error(&res) {
        return Ok(text_result(res, true));
    }
    let results = res["results"].as_array().ok_or_else(|| {
        AeMcpError::AeExecution("Unexpected batch response during comp diff".to_string())
    })?;
    if results.len() < 2 {
        return Err(AeMcpError::AeExecution(
            "Failed to inspect both compositions".to_string(),
        ));
    }
    let a = &results[0]["result"];
    let b = &results[1]["result"];

    let mut setting_diffs = Vec::new();
    for field in [
        "width",
        "height",
        "fps",
        "duration",
        "motionBlur",
        "shutterAngle",
        "renderer",
    ] {
        if a[field] != b[field] {
            setting_diffs.push(json!({"field": field, "compA": a[field], "compB": b[field]}));
        }
    }

    let empty = Vec::new();
    let layers_a = a["layers"].as_array().unwrap_or(&empty);
    let layers_b = b["layers"].as_array().unwrap_or(&empty);
    let map_a: HashMap<&str, &Value> = layers_a
        .iter()
        .filter_map(|l| l["name"].as_str().map(|n| (n, l)))
        .collect();
    let map_b: HashMap<&str, &Value> = layers_b
        .iter()
        .filter_map(|l| l["name"].as_str().map(|n| (n, l)))
        .collect();

    let only_in_a: Vec<&str> = map_a
        .keys()
        .copied()
        .filter(|k| !map_b.contains_key(k))
        .collect();
    let only_in_b: Vec<&str> = map_b
        .keys()
        .copied()
        .filter(|k| !map_a.contains_key(k))
        .collect();
    let mut changed_layers = Vec::new();
    for (name, la) in &map_a {
        if let Some(lb) = map_b.get(name) {
            let mut diffs = Vec::new();
            for f in [
                "enabled",
                "inPoint",
                "outPoint",
                "startTime",
                "threeDLayer",
                "type",
                "text",
            ] {
                if la[f] != lb[f] {
                    diffs.push(json!({"field": f, "compA": la[f], "compB": lb[f]}));
                }
            }
            if !diffs.is_empty() {
                changed_layers.push(json!({"layer": name, "changes": diffs}));
            }
        }
    }

    Ok(text_result(
        json!({
            "ok": true,
            "compA": a["name"],
            "compB": b["name"],
            "settingDiffs": setting_diffs,
            "onlyInA": only_in_a,
            "onlyInB": only_in_b,
            "changedLayers": changed_layers
        }),
        false,
    ))
}
