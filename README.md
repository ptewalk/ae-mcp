# ae-mcp

[![CI](https://github.com/ptewalk/ae-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/ptewalk/ae-mcp/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ptewalk/ae-mcp)](https://github.com/ptewalk/ae-mcp/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An open-source, single-binary **Rust** Model Context Protocol (MCP) server and live bridge for **Adobe After Effects** (2024–2027+, Windows & macOS).

Give Claude, Codex, Cursor, Windsurf, or any MCP-compatible AI direct, undo-safe, high-speed control over After Effects — from creating compositions, 3D layers, shapes, text, keyframes, easing curves, expressions, effects, and track mattes to rendering frames, stitching preview contact sheets, auditing expressions, and exporting videos.

## Why ae-mcp?

- **Single Native Binary (Rust):** Zero Node.js or Python runtime dependencies. Fast startup, low memory footprint, strict loopback security.
- **Hybrid Triple-Transport Bridge:**
  1. **Live CEP Panel (`127.0.0.1:48721`)** — Sub-15 ms round-trip execution inside After Effects with zero focus stealing and automatic multi-version session routing.
  2. **Non-blocking ScriptUI Panel (`AE_MCP_Bridge.jsx`)** — Zero-CEP fallback panel for environments where CEP is restricted.
  3. **Zero-Setup CLI Fallback (`AfterFX.exe -r` / `osascript`)** — Works immediately even before opening any panel inside After Effects.
- **100+ Structured Operations + Atomic `ae_batch`:** Run hundreds of layer, shape, keyframe, effect, and expression operations in a single After Effects undo group (`Ctrl+Z` reverts the entire batch cleanly).
- **Built-in Visual QA & Debugging:**
  - `ae_render_frame` — Native `saveFrameToPng` capture (PNG or JPEG) without touching the Render Queue, with optional inline MCP image return for vision models.
  - `ae_render_preview_strip` — Captures multiple timestamps in one call and stitches a contact sheet grid natively in Rust.
  - `ae_audit_expressions` — Scans every property across sampled timestamps to catch broken expressions automatically.
- **Smart AE Guardrails:** Applies `startTime` before `inPoint`/`outPoint`, auto-adapts 2D/3D transform vectors, supports modern AE 2023+ `setTrackMatte` with automatic legacy fallback, and disables raw `eval` by default (`--allow-eval` opt-in).

## Quick Start

### 1. Download Prebuilt Binary or Build from Source

Download the latest binary for Windows or macOS from [GitHub Releases](https://github.com/ptewalk/ae-mcp/releases), or build from source (requires Rust 1.80+):

```bash
git clone https://github.com/ptewalk/ae-mcp.git
cd ae-mcp
cargo build --release
```

Binary location:
- Windows: `target/release/ae-mcp.exe`
- macOS: `target/release/ae-mcp`

### 2. Install the Embedded After Effects Bridge

```bash
ae-mcp install
```

This single command:
- Extracts the embedded CEP Live Panel (`com.aemcp.bridge`) into Adobe's per-user CEP extensions folder (no admin rights needed).
- Enables `PlayerDebugMode=1` across `CSXS.9`–`CSXS.15`.
- Optionally copies the ScriptUI fallback panel (`AE_MCP_Bridge.jsx`) if After Effects' `ScriptUI Panels` folder is writable.

Restart After Effects, then open **Window → Extensions → AE MCP Bridge** for instant live mode (or use immediately via automatic CLI fallback).

### 3. Connect Your AI Client

Preview or automatically write the MCP client configuration:

```bash
ae-mcp configure --client codex --ae-version 2027 --write
ae-mcp configure --client claude --ae-version 2027 --write
ae-mcp configure --client cursor --ae-version 2027 --write
ae-mcp configure --client antigravity --ae-version 2027 --write
```

Manual JSON example (Claude Desktop / Cursor / Antigravity):

```json
{
  "mcpServers": {
    "ae-mcp": {
      "command": "C:/path/to/ae-mcp.exe",
      "args": ["serve", "--ae-version", "2027", "--port", "48721"]
    }
  }
}
```

Manual TOML example (Codex `~/.codex/config.toml`):

```toml
[mcp_servers.ae_mcp]
command = "C:\\path\\to\\ae-mcp.exe"
args = ["serve", "--port", "48721", "--ae-version", "2027"]
```

### 4. Verify Setup

```bash
ae-mcp versions
ae-mcp doctor --ae-version 2027 --ping
```

## MCP Tools Reference

| Tool | Description |
| :--- | :--- |
| `ae_status` | Live bridge status, connected CEP panels, installed/running AE versions, and optional live ping |
| `ae_set_target` | Switch target AE year (e.g. `2026` / `2027`), explicit binary path, or transport (`auto` / `cep` / `cli`) |
| `ae_catalog` | Search all 100+ structured operations and argument schemas by keyword or category |
| `ae_project_info` | Full project metadata, bit depth, dirty flag, and item tree |
| `ae_comp_info` | Composition dimensions, frame rate, work area, renderer, and layer stack |
| `ae_layer_info` | Inspect one or all layers, optionally including transforms, effects, masks, keyframes, and expressions |
| `ae_do` | Execute one structured operation inside a single undo group |
| `ae_batch` | Execute hundreds of structured operations atomically in one undo group and one round-trip |
| `ae_save_project` | Save active `.aep` or Save As (creates parent directories automatically) |
| `ae_render_frame` | Capture a PNG or JPEG frame via `saveFrameToPng` with optional inline MCP image response |
| `ae_render_preview_strip` | Multi-timestamp contact sheet stitched natively in Rust for fast visual QA |
| `ae_audit_expressions` | Scan compositions across timestamps for runtime expression errors |
| `ae_render_video` | Queue composition, apply render/output templates, and execute Render Queue |
| `ae_eval_script` | Optional raw ExtendScript execution (disabled unless started with `--allow-eval`) |

## Operation Categories (`ae_do` / `ae_batch`)

- **`project`**: `new`, `open`, `save`, `info`, `import_file`, `delete_item`, `purge`, `reduce`, `remove_unused_footage`, `consolidate_footage`, `undo`, `get_settings`, `set_settings`, `find_layers`, `list_effects`
- **`item` / `folder`**: `folder.create`, `item.move_to_folder`, `item.set_props`, `item.list`, `item.usages`
- **`footage`**: `replace`, `reload`, `interpret`, `list_missing`, `replace_with_solid`, `set_proxy`
- **`comp`**: `create`, `info`, `duplicate`, `delete`, `precompose`, `set_props`, `set_work_area`, `set_renderer`, `list_renderers`, `add_guide`, `remove_guide`, `list_guides`
- **`layer`**: `create_solid`, `create_shape`, `create_text`, `create_null`, `create_footage`, `create_camera`, `create_light`, `delete`, `duplicate`, `move`, `set_parent`, `set_props`, `set_enabled`, `set_blend_mode`, `set_track_matte`, `replace_source`, `split`, `bounds`, `info`, `apply_preset`
- **`transform`**: `set`
- **`property`**: `get`, `set`, `list`, `separate_dimensions`
- **`keyframe`**: `add`, `remove`, `clear`, `set_batch`, `set_easing` (`linear`, `ease`, `easeIn`, `easeOut`, `pop`, `whip`, `overshoot`, or custom influence/speed), `set_interpolation`, `set_spatial`, `shift`
- **`expression`**: `set`, `remove`, `disable_all`, `restore_all`, `audit`
- **`effect`**: `add`, `remove`, `list_on_layer`, `set_property`, `set_properties`, `move`
- **`shape`**: `add_group`, `add_rect`, `add_ellipse`, `add_polystar`, `add_path`, `add_fill`, `add_stroke`, `add_gradient_fill`, `add_gradient_stroke`, `add_trim_paths`, `add_repeater`, `add_rounded_corners`, `add_merge_paths`, `add_offset_paths`, `add_wiggle_paths`
- **`text`**: `set_content`, `set_style`, `set_style_range`, `measure`, `add_animator`
- **`mask`**: `add`, `set_path`, `set_props`, `remove`
- **`marker`**: `add_comp`, `add_layer`, `remove`, `list`
- **`timeline`**: `set_time`, `set_active_comp`, `select_layers`
- **`render`**: `frame`, `frames_batch`, `clear_queue`, `add_to_queue`, `set_output`, `start`, `status`, `list_templates`, `remove_item`
- **`motion`**: `apply_beat_shake`, `apply_glow_card`

## Architecture

```text
AI Client (Codex / Claude / Cursor / Antigravity)
        │  MCP JSON-RPC 2.0 (stdio)
        ▼
┌─────────────────────────────────────────┐
│             ae-mcp (Rust)               │
│  ┌─────────────┐  ┌──────────────────┐  │
│  │ MCP Server  │  │ Imaging / Stitch │  │
│  └──────┬──────┘  └──────────────────┘  │
│         ▼                               │
│  ┌───────────────────────────────────┐  │
│  │        Hybrid Bridge Router       │  │
│  └───┬─────────────┬─────────────┬───┘  │
└──────┼─────────────┼─────────────┼──────┘
       │ HTTP 127.0.0.1            │ AfterFX.exe -r / osascript
       ▼                           ▼
  CEP Live Panel             Zero-Setup CLI Fallback
  (Window → Extensions)      (Targets exact AE year)
       │                           │
       └──────────┬────────────────┘
                  ▼
     Adobe After Effects (ES3 Engine)
```

## CLI Flags & Environment Variables

| Flag | Env Var | Default | Description |
| :--- | :--- | :--- | :--- |
| `--ae-version` | `AE_MCP_VERSION` | auto | Target AE release year (e.g. `2027`) |
| `--ae-exe` | `AE_MCP_EXE` | auto | Explicit path to After Effects executable |
| `--port` | `AE_MCP_PORT` | `48721` | Loopback port for the CEP live bridge |
| `--transport` | `AE_MCP_TRANSPORT` | `auto` | Bridge transport (`auto`, `cep`, `cli`) |
| `--allow-eval` | `AE_MCP_ALLOW_EVAL` | `false` | Enable raw `ae_eval_script` tool |
| `--timeout-ms` | `AE_MCP_TIMEOUT_MS` | `60000` | Default command timeout in milliseconds |

## Security

- The local CEP bridge binds strictly to `127.0.0.1` (loopback only).
- Raw `ae_eval_script` is disabled by default; only structured After Effects operations are exposed unless `--allow-eval` is explicitly passed.

## License

MIT License — see [LICENSE](LICENSE).
