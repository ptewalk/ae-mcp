# ae-mcp

[![CI](https://github.com/ptewalk/ae-mcp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ptewalk/ae-mcp/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ptewalk/ae-mcp?display_name=tag&color=22c55e)](https://github.com/ptewalk/ae-mcp/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An open-source, single-binary **Rust** Model Context Protocol (MCP) server, native DSP audio analyzer, and live hybrid bridge for **Adobe After Effects** (2024–2027+, Windows & macOS).

Built so anyone with Adobe After Effects and an AI assistant (Claude, Codex, Cursor, Windsurf, Antigravity) can construct editable, beat-synced motion graphics projects directly from prompts — with zero cloud lock-in, zero runtime dependencies, and full MIT openness.

## Highlights

- **Single Native Rust Binary (~3–4 MB):** Zero Node.js or Python runtime dependencies. Both the CEP Live Panel and ScriptUI fallback panel are embedded directly inside the binary.
- **17 MCP Tools & 217 Structured Operations across 23 Categories:** Covers projects, comps, folders, footage, layers, transforms, keyframes/easing, expressions, effects, shapes, text, variable fonts, masks, markers, Essential Graphics (`.mogrt`), 3D cameras/lights, preferences, viewer state, menu commands, Render Queue, and high-level motion-design macros.
- **Native Rust Audio Beat, Kick & Drop Analyzer (`ae_analyze_audio`):** Decodes WAV, MP3, FLAC, OGG, and M4A tracks directly in Rust (`symphonia`) with sub-bass biquad filtering to return exact **BPM**, **kick/808 slam timestamps**, **major drop timestamps**, **phase-locked beat grids**, **peak/RMS dBFS**, and **energy curves** — no Python or FFmpeg required.
- **3-Tier Hybrid After Effects Bridge:**
  1. **Live CEP Panel (`127.0.0.1:48721`)** — Sub-15 ms execution inside After Effects with one-time per-session engine bootstrap, zero focus stealing, and automatic multi-version session routing.
  2. **Non-Blocking ScriptUI Panel (`AE_MCP_Bridge.jsx`)** — Lightweight fallback for environments where CEP is restricted.
  3. **Zero-Setup CLI Fallback (`AfterFX.exe -r` / `osascript`)** — Works immediately even before opening any panel inside After Effects.
- **Built-in Visual QA & Debugging:**
  - `ae_render_frame` — Captures PNG or JPEG via `openInViewer() + saveFrameToPng` without disturbing the Render Queue, with optional inline MCP `image` return for vision models.
  - `ae_render_preview_strip` — Captures multiple timestamps in one AE call and stitches a clean contact-sheet grid natively in Rust.
  - `ae_audit_expressions` — Scans every property across sampled timestamps to detect broken expressions automatically.
  - `ae_diff_comp` — Compares two compositions and reports settings, added/removed layers, and timing/flag differences.
- **8 Built-in Motion-Design Pro Macros (`motion.*`):** Beat-synced camera punch & lens warp (`apply_beat_shake`), 3D rounded neon glow cards (`apply_glow_card`), cut-synced whip transitions (`apply_transition_whip`), additive drop flashes (`apply_flash_hits`), kinetic typography reveals (`apply_text_reveal`), cinema color finish (`apply_color_grade`), procedural camera wiggle (`apply_camera_shake`), and batch styled captions (`apply_subtitles`).
- **Real-World AE Guardrails:** Applies `startTime` before `inPoint`/`outPoint`, auto-adapts 2D/3D transform vectors, supports modern AE 2023+ `setTrackMatte` with legacy fallback, runs `ae_batch` inside a single undo group (`Ctrl+Z` reverts the entire batch), and keeps raw `ae_eval_script` disabled by default.

## Quick Start

### 1. Download Binary or Build from Source

Download a prebuilt Windows (`x86_64`) archive from [GitHub Releases](https://github.com/ptewalk/ae-mcp/releases), or build from source on Windows/macOS (Rust 1.80+):

```bash
git clone https://github.com/ptewalk/ae-mcp.git
cd ae-mcp
cargo build --release
```

Compiled binary paths:
- Windows: `target/release/ae-mcp.exe`
- macOS: `target/release/ae-mcp`

### 2. Install the Embedded After Effects Bridge

```bash
ae-mcp install
```

This single command:
- Extracts the embedded CEP Live Panel (`com.aemcp.bridge`) into Adobe's per-user CEP extensions directory (no administrator privileges required).
- Enables `PlayerDebugMode=1` for `CSXS.9`–`CSXS.15` (Windows Registry / macOS `defaults`).
- Copies the optional ScriptUI fallback panel (`AE_MCP_Bridge.jsx`) when the AE `ScriptUI Panels` folder is writable.

Restart After Effects and open **Window → Extensions → AE MCP Bridge** for instant live mode (or use directly via automatic CLI fallback).

### 3. Configure Your AI Client

Generate or write the configuration automatically for Codex, Claude Desktop, Cursor, or Antigravity:

```bash
ae-mcp configure --client codex --ae-version 2027 --write
ae-mcp configure --client claude --ae-version 2027 --write
ae-mcp configure --client cursor --ae-version 2027 --write
ae-mcp configure --client antigravity --ae-version 2027 --write
```

Manual JSON configuration (Claude Desktop / Cursor / Antigravity):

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

Manual TOML configuration (Codex `~/.codex/config.toml`):

```toml
[mcp_servers.ae_mcp]
command = "C:\\path\\to\\ae-mcp.exe"
args = ["serve", "--port", "48721", "--ae-version", "2027"]
```

### 4. Verify Installation & Analyze Audio

```bash
ae-mcp versions
ae-mcp doctor --ae-version 2027 --ping
ae-mcp analyze ./track.mp3
```

## Example: Beat-Synced Edit Workflow

1. Call `ae_analyze_audio` on your music track (`track.mp3` or `track.wav`) → receives exact `bpm`, `kicks`, `drops`, and `beats`.
2. Call `ae_batch` to create your composition, import media, wrap UI/footage in glowing 3D cards (`motion.apply_glow_card`), add beat-synced camera punch (`motion.apply_beat_shake`), drop flashes (`motion.apply_flash_hits`), whip cuts (`motion.apply_transition_whip`), subtitles (`motion.apply_subtitles`), and cinema grading (`motion.apply_color_grade`) — all in one undo group.
3. Call `ae_audit_expressions` to confirm zero broken expressions.
4. Call `ae_render_preview_strip` (`returnImage: true`) to visually inspect the entire timeline in one contact sheet.
5. Call `ae_render_video` to export your final master.

## MCP Tools (17)

| Tool | Description |
| :--- | :--- |
| `ae_status` | Live bridge status, connected CEP sessions, installed/running AE versions, and optional live ping |
| `ae_set_target` | Switch target AE version year (e.g. `2026`, `2027`), executable path, or transport (`auto`, `cep`, `cli`) |
| `ae_catalog` | Search all 217 structured operations and parameter schemas by keyword or category |
| `ae_project_info` | Open project path, bit depth, dirty flag, and full item tree |
| `ae_open_project` | Validate and open an `.aep` project file |
| `ae_save_project` | Save active `.aep` or Save As (creates parent directories automatically) |
| `ae_comp_info` | Composition dimensions, frame rate, work area, renderer, and layer stack |
| `ae_diff_comp` | Compare two compositions for setting, layer, timing, and flag changes |
| `ae_layer_info` | Inspect one or all layers including transforms, effects, masks, keyframes, and expressions |
| `ae_do` | Execute a single structured operation inside one automatic undo group |
| `ae_batch` | Execute hundreds of operations atomically in a single undo group and single round-trip |
| `ae_analyze_audio` | Pure-Rust DSP analyzer returning BPM, kicks, drops, beat grid, dBFS, and energy curve |
| `ae_render_frame` | Capture PNG or JPEG frame via `saveFrameToPng` with optional inline MCP `image` output |
| `ae_render_preview_strip` | Multi-timestamp contact sheet stitched natively in Rust for rapid visual QA |
| `ae_audit_expressions` | Audit all expressions across sampled timestamps for runtime errors |
| `ae_render_video` | Queue composition, apply templates, set time span, and run Render Queue |
| `ae_eval_script` | Optional raw ExtendScript escape hatch (disabled unless started with `--allow-eval`) |

## Operation Categories (217 Operations across 23 Categories)

| Category | Count | Highlights |
| :--- | :---: | :--- |
| `project` | 24 | `new`, `open`, `save`, `import_file`, `import_placeholder`, `purge`, `reduce`, `replace_font`, `auto_fix_expressions`, `set_multi_frame_rendering`, `list_effects`, `find_layers`, `get_xmp`/`set_xmp` |
| `layer` | 34 | `create_solid`, `create_shape`, `create_text`, `create_null`, `create_adjustment`, `create_guide`, `create_footage`, `create_camera`, `create_light`, `set_props`, `set_track_matte`, `set_blend_mode`, `center_anchor`, `fit_to_comp`, `sequence_layers`, `set_time_remap`, `fade_opacity`, `set_audio_levels`, `split`, `bounds`, `apply_preset` |
| `shape` | 20 | `add_group`, `add_rect`, `add_ellipse`, `add_polystar`, `add_path`, `add_fill`, `add_stroke`, `add_gradient_fill`, `add_gradient_stroke`, `add_trim_paths`, `add_repeater`, `add_rounded_corners`, `add_merge_paths`, `add_offset_paths`, `add_wiggle_paths`, `add_pucker_bloat`, `add_twist`, `add_zigzag`, `add_wiggle_transform`, `set_transform` |
| `render` | 15 | `frame`, `frames_batch`, `clear_queue`, `add_to_queue`, `set_output`, `start`, `status`, `list_templates`, `get_settings`, `set_settings`, `set_om_settings`, `duplicate_item`, `queue_in_ame`, `save_template`, `remove_item` |
| `keyframe` | 14 | `add`, `remove`, `clear`, `set_batch`, `set_easing` (`linear`, `ease`, `easeIn`, `easeOut`, `pop`, `whip`, `overshoot`), `set_interpolation`, `set_spatial`, `shift`, `copy`, `reverse`, `set_roving`, `set_value`, `set_label`, `set_selected` |
| `comp` | 12 | `create`, `info`, `duplicate`, `delete`, `precompose`, `set_props`, `set_work_area`, `set_renderer`, `list_renderers`, `add_guide`, `remove_guide`, `list_guides` |
| `font` | 11 | `list`, `list_missing`, `list_used`, `info`, `check_glyphs`, `list_duplicates`, `get_lists`, `set_favorites`, `set_substitution`, `get_default_for_script`, `set_default_for_script` |
| `text` | 10 | `set_content`, `set_style`, `set_style_range`, `measure`, `add_animator`, `set_box`, `set_variable_font`, `add_font_axis`, `paste_range`, `reset_style` |
| `effect` | 9 | `add` (with inline `props`), `remove`, `list_on_layer`, `set_property`, `set_properties`, `move`, `set_enabled`, `get_dropdown_items`, `set_dropdown_items` |
| `property` | 8 | `get`, `set`, `list`, `separate_dimensions`, `add`, `remove`, `move`, `select` |
| `motion` | 8 | `apply_beat_shake`, `apply_glow_card`, `apply_transition_whip`, `apply_flash_hits`, `apply_text_reveal`, `apply_color_grade`, `apply_camera_shake`, `apply_subtitles` |
| `egp` | 7 | `set_name`, `add_property`, `list_controllers`, `export_mogrt`, `set_alternate_source`, `add_layer`, `open_in_panel` |
| `footage` | 6 | `replace`, `reload`, `interpret`, `list_missing`, `replace_with_solid`, `set_proxy` |
| `item` / `folder` | 5 | `folder.create`, `item.move_to_folder`, `item.set_props`, `item.list`, `item.usages` |
| `expression` | 5 | `set`, `remove`, `disable_all`, `restore_all`, `audit` |
| `pref` | 5 | `get`, `set`, `delete`, `get_setting`, `set_setting` |
| `mask` | 4 | `add`, `set_path`, `set_props`, `remove` |
| `marker` | 4 | `add_comp`, `add_layer`, `remove`, `list` |
| `command` | 4 | `execute`, `find`, `execute_by_name`, `list` |
| `timeline` | 3 | `set_time`, `set_active_comp`, `select_layers` |
| `viewer` | 3 | `get_state`, `set_options`, `set_resolution` |
| `camera` | 3 | `set_props`, `create_orbit_rig`, `animate_orbit` |
| `light` | 2 | `set_props`, `create_three_point_rig` |
| `transform` | 1 | `set` (auto-adapting 2D/3D vectors) |

## Architecture

```text
AI Client (Codex / Claude / Cursor / Antigravity)
        │  MCP JSON-RPC 2.0 (stdio)
        ▼
┌────────────────────────────────────────────────────────┐
│                     ae-mcp (Rust)                      │
│  ┌────────────┐  ┌────────────────┐  ┌──────────────┐  │
│  │ MCP Server │  │ Imaging / Grid │  │ Audio DSP    │  │
│  └─────┬──────┘  └────────────────┘  └──────────────┘  │
│        ▼                                               │
│  ┌──────────────────────────────────────────────────┐  │
│  │               Hybrid Bridge Router               │  │
│  └────┬───────────────────┬─────────────────────┬───┘  │
└───────┼───────────────────┼─────────────────────┼──────┘
        │ HTTP 127.0.0.1    │ Temp IPC            │ AfterFX.exe -r / osascript
        ▼                   ▼                     ▼
  CEP Live Panel      ScriptUI Panel      Zero-Setup CLI Fallback
  (Sub-15 ms)         (Non-blocking)      (Targets exact AE year)
        │                   │                     │
        └───────────────────┴─────────────────────┘
                            ▼
          Adobe After Effects (Modular ES3 Engine)
```

## CLI Reference

| Command | Description |
| :--- | :--- |
| `ae-mcp serve` | Start MCP stdio server and loopback CEP bridge |
| `ae-mcp install [--ae-version 2027]` | Install embedded CEP panel and enable CSXS debug mode |
| `ae-mcp uninstall` | Remove installed CEP bridge extension |
| `ae-mcp configure --client <name> [--write]` | Print or write client config (`codex`, `claude`, `cursor`, `antigravity`) |
| `ae-mcp versions` | List installed After Effects versions and running state |
| `ae-mcp doctor [--ping]` | Verify installations, CEP panel, registry/defaults, and live AE ping |
| `ae-mcp analyze <audio_path>` | Run native Rust BPM, kick, drop, and beat-grid analysis |

### `serve` Flags & Environment Variables

| Flag | Env Var | Default | Description |
| :--- | :--- | :--- | :--- |
| `--ae-version` | `AE_MCP_VERSION` | auto | Target AE release year (e.g. `2027`) |
| `--ae-exe` | `AE_MCP_EXE` | auto | Explicit path to After Effects executable |
| `--port` | `AE_MCP_PORT` | `48721` | Loopback port for the CEP live bridge |
| `--transport` | `AE_MCP_TRANSPORT` | `auto` | Bridge transport (`auto`, `cep`, `cli`) |
| `--allow-eval` | `AE_MCP_ALLOW_EVAL` | `false` | Enable raw `ae_eval_script` tool |
| `--timeout-ms` | `AE_MCP_TIMEOUT_MS` | `60000` | Default operation timeout in milliseconds |

## Security

- The local CEP bridge binds strictly to `127.0.0.1` (loopback only).
- Raw `ae_eval_script` execution is disabled by default and requires explicit `--allow-eval` opt-in.
- All After Effects mutations run inside explicit undo groups (`app.beginUndoGroup` / `app.endUndoGroup`).

## License

MIT License — see [LICENSE](LICENSE).
