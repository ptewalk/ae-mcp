# Changelog

All notable changes to `ae-mcp` are documented in this file.

## [0.2.1] - 2026-12-23

### Fixed
- Prevented ExtendScript `Object is invalid` reference invalidation after consecutive `addProperty()` calls in `motion.apply_beat_shake`, `motion.apply_transition_whip`, `text.add_animator`, and `text.add_font_axis` by configuring each property/expression immediately before subsequent additions.

## [0.2.0] - 2026-12-23

### Added
- Native pure-Rust audio DSP analyzer (`ae_analyze_audio` MCP tool and `ae-mcp analyze <path>` CLI command) powered by `symphonia` supporting WAV, MP3, FLAC, OGG, and M4A with BPM estimation, sub-bass kick/808 detection, major drop detection, phase-locked beat grids, dBFS metering, and energy curves.
- Modular extended After Effects ExtendScript runtime (`jsx/engine_ext.jsx`) expanding total structured operations from 124 to **217** across **23 categories**:
  - `font.*` (11 operations for system/Adobe font discovery, missing/used/duplicate checks, glyph support, favorites, and script defaults).
  - `egp.*` (7 Essential Graphics / `.mogrt` template operations).
  - `command.*` (4 menu command discovery and execution operations).
  - `pref.*` (5 After Effects preference and script setting operations).
  - `viewer.*` (3 active viewer inspection and preview resolution operations).
  - `camera.*` & `light.*` (3D orbit rigs, eased orbit animation, and 3-point studio lighting rigs).
  - Extended `layer.*`, `keyframe.*`, `property.*`, `effect.*`, `shape.*`, `text.*`, `project.*`, and `render.*` operations (`layer.center_anchor`, `layer.fit_to_comp`, `layer.sequence_layers`, `layer.fade_opacity`, `layer.set_time_remap`, `keyframe.copy`, `keyframe.reverse`, `project.replace_font`, `render.queue_in_ame`, and more).
  - 6 additional pro motion-design macros (`motion.apply_transition_whip`, `motion.apply_flash_hits`, `motion.apply_text_reveal`, `motion.apply_color_grade`, `motion.apply_camera_shake`, `motion.apply_subtitles`).
- `ae_open_project` and `ae_diff_comp` MCP tools (17 MCP tools total).

## [0.1.0] - 2026-12-23

### Added
- Initial open-source native Rust MCP server (`ae-mcp`) and embedded 3-tier hybrid After Effects bridge (CEP live panel, ScriptUI panel, and CLI fallback).
- 14 MCP tools and 124 structured After Effects operations with single-undo `ae_batch`.
- Native Rust frame conversion (`ae_render_frame`), contact-sheet stitching (`ae_render_preview_strip`), and expression auditor (`ae_audit_expressions`).
- Built-in CLI installer (`install`/`uninstall`), client configurator (`configure`), version discovery (`versions`), and diagnostics (`doctor`).
- Cross-platform GitHub Actions CI and Release workflows for Windows and macOS.
