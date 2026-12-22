use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct OperationSpec {
    pub operation: &'static str,
    pub category: &'static str,
    pub summary: &'static str,
    pub args: &'static str,
}

const OPERATIONS: &[OperationSpec] = &[
    OperationSpec { operation: "project.new", category: "project", summary: "Create a new empty project", args: "{ save?: bool }" },
    OperationSpec { operation: "project.open", category: "project", summary: "Open an existing .aep project file", args: "{ path: string }" },
    OperationSpec { operation: "project.save", category: "project", summary: "Save active project or Save As to path", args: "{ path?: string }" },
    OperationSpec { operation: "project.info", category: "project", summary: "Return full project item tree and settings", args: "{}" },
    OperationSpec { operation: "project.import_file", category: "project", summary: "Import footage, image, audio, or sequence", args: "{ path: string, name?: string, folder?: string|number, sequence?: bool }" },
    OperationSpec { operation: "project.delete_item", category: "project", summary: "Remove item from project panel", args: "{ item: string|number }" },
    OperationSpec { operation: "project.purge", category: "project", summary: "Purge AE caches", args: "{ target?: all|undo|image|snapshot }" },
    OperationSpec { operation: "project.reduce", category: "project", summary: "Reduce project to specified items", args: "{ items: (string|number)[] }" },
    OperationSpec { operation: "project.remove_unused_footage", category: "project", summary: "Remove unused footage items", args: "{}" },
    OperationSpec { operation: "project.consolidate_footage", category: "project", summary: "Consolidate duplicate footage items", args: "{}" },
    OperationSpec { operation: "project.undo", category: "project", summary: "Undo last AE undo group", args: "{}" },
    OperationSpec { operation: "project.get_settings", category: "project", summary: "Read color depth and expression engine", args: "{}" },
    OperationSpec { operation: "project.set_settings", category: "project", summary: "Update color depth or expression engine", args: "{ bitsPerChannel?: 8|16|32, workingSpace?: string, linearizeWorkingSpace?: bool, expressionEngine?: string }" },
    OperationSpec { operation: "project.find_layers", category: "project", summary: "Search layers across all compositions", args: "{ query?: string }" },
    OperationSpec { operation: "project.list_effects", category: "project", summary: "Search installed AE effects and matchNames", args: "{ query?: string }" },

    OperationSpec { operation: "folder.create", category: "item", summary: "Create folder in project panel", args: "{ name: string, parent?: string|number }" },
    OperationSpec { operation: "item.move_to_folder", category: "item", summary: "Move item into project folder", args: "{ item: string|number, folder: string|number }" },
    OperationSpec { operation: "item.set_props", category: "item", summary: "Rename or relabel project item", args: "{ item: string|number, name?: string, label?: number, comment?: string }" },
    OperationSpec { operation: "item.list", category: "item", summary: "List all items in project", args: "{}" },
    OperationSpec { operation: "item.usages", category: "item", summary: "List compositions using an item", args: "{ item: string|number }" },

    OperationSpec { operation: "footage.replace", category: "footage", summary: "Replace footage file path in place", args: "{ item: string|number, path: string }" },
    OperationSpec { operation: "footage.reload", category: "footage", summary: "Reload footage from disk", args: "{ item: string|number }" },
    OperationSpec { operation: "footage.interpret", category: "footage", summary: "Set frame rate, loop count, or alpha mode", args: "{ item: string|number, conformFrameRate?: number, loop?: number, alphaMode?: straight|premultiplied|ignore }" },
    OperationSpec { operation: "footage.list_missing", category: "footage", summary: "List missing footage items", args: "{}" },
    OperationSpec { operation: "footage.replace_with_solid", category: "footage", summary: "Replace footage item with solid color", args: "{ item: string|number, color?: [r,g,b], name?: string, width?: number, height?: number }" },
    OperationSpec { operation: "footage.set_proxy", category: "footage", summary: "Attach proxy file to item", args: "{ item: string|number, path: string }" },

    OperationSpec { operation: "comp.create", category: "comp", summary: "Create a new composition", args: "{ name: string, width?: number, height?: number, fps?: number, duration?: number, bgColor?: [r,g,b], folder?: string|number }" },
    OperationSpec { operation: "comp.info", category: "comp", summary: "Inspect composition settings and layers", args: "{ comp?: string|number }" },
    OperationSpec { operation: "comp.duplicate", category: "comp", summary: "Duplicate a composition", args: "{ comp: string|number, newName?: string }" },
    OperationSpec { operation: "comp.delete", category: "comp", summary: "Delete a composition", args: "{ comp: string|number }" },
    OperationSpec { operation: "comp.precompose", category: "comp", summary: "Precompose layers into a nested comp", args: "{ comp: string|number, layers: (string|number)[], name?: string, moveAllAttributes?: bool }" },
    OperationSpec { operation: "comp.set_props", category: "comp", summary: "Update comp dimensions, fps, motion blur, or shutter", args: "{ comp: string|number, props: { width?, height?, duration?, fps?, bgColor?, motionBlur?, shutterAngle?, shutterPhase?, frameBlending?, hideShyLayers? } }" },
    OperationSpec { operation: "comp.set_work_area", category: "comp", summary: "Set work area start and duration", args: "{ comp: string|number, start: number, duration: number }" },
    OperationSpec { operation: "comp.set_renderer", category: "comp", summary: "Switch 3D composition renderer", args: "{ comp: string|number, renderer: string }" },
    OperationSpec { operation: "comp.list_renderers", category: "comp", summary: "List available 3D renderers", args: "{ comp?: string|number }" },
    OperationSpec { operation: "comp.add_guide", category: "comp", summary: "Add horizontal or vertical guide", args: "{ comp: string|number, orientation: horizontal|vertical, position: number }" },
    OperationSpec { operation: "comp.remove_guide", category: "comp", summary: "Remove guide by index", args: "{ comp: string|number, index: number }" },
    OperationSpec { operation: "comp.list_guides", category: "comp", summary: "List guides in comp", args: "{ comp?: string|number }" },

    OperationSpec { operation: "layer.create_solid", category: "layer", summary: "Add solid or adjustment layer", args: "{ comp: string|number, name?: string, color?: [r,g,b], width?: number, height?: number, duration?: number, adjustmentLayer?: bool, props?: object }" },
    OperationSpec { operation: "layer.create_shape", category: "layer", summary: "Add vector shape layer", args: "{ comp: string|number, name?: string, props?: object }" },
    OperationSpec { operation: "layer.create_text", category: "layer", summary: "Add point or box text layer", args: "{ comp: string|number, text: string, name?: string, boxSize?: [w,h], props?: object }" },
    OperationSpec { operation: "layer.create_null", category: "layer", summary: "Add 2D or 3D null controller", args: "{ comp: string|number, name?: string, duration?: number, threeDLayer?: bool, props?: object }" },
    OperationSpec { operation: "layer.create_footage", category: "layer", summary: "Add footage or nested comp layer", args: "{ comp: string|number, sourceItemId?: number, source?: string|number, name?: string, props?: object }" },
    OperationSpec { operation: "layer.create_camera", category: "layer", summary: "Add 3D camera layer", args: "{ comp: string|number, name?: string, centerPoint?: [x,y], props?: object }" },
    OperationSpec { operation: "layer.create_light", category: "layer", summary: "Add 3D light layer", args: "{ comp: string|number, name?: string, lightType?: parallel|spot|point|ambient, centerPoint?: [x,y], props?: object }" },
    OperationSpec { operation: "layer.delete", category: "layer", summary: "Delete layer", args: "{ comp: string|number, layer: string|number }" },
    OperationSpec { operation: "layer.duplicate", category: "layer", summary: "Duplicate layer", args: "{ comp: string|number, layer: string|number, newName?: string }" },
    OperationSpec { operation: "layer.move", category: "layer", summary: "Reorder layer in stack", args: "{ comp: string|number, layer: string|number, toBeginning?: bool, toEnd?: bool, before?: string|number, after?: string|number }" },
    OperationSpec { operation: "layer.set_parent", category: "layer", summary: "Parent or unparent layer", args: "{ comp: string|number, layer: string|number, parent: string|number|null }" },
    OperationSpec { operation: "layer.set_props", category: "layer", summary: "Set timing and flags safely (startTime applied before inPoint/outPoint)", args: "{ comp: string|number, layer: string|number, props: { startTime?, inPoint?, outPoint?, threeDLayer?, motionBlur?, adjustmentLayer?, enabled?, shy?, locked?, solo?, stretch?, collapseTransformation?, guideLayer?, name?, label? } }" },
    OperationSpec { operation: "layer.set_enabled", category: "layer", summary: "Toggle layer visibility", args: "{ comp: string|number, layer: string|number, enabled: bool }" },
    OperationSpec { operation: "layer.set_blend_mode", category: "layer", summary: "Set blending mode by name", args: "{ comp: string|number, layer: string|number, mode: string }" },
    OperationSpec { operation: "layer.set_track_matte", category: "layer", summary: "Assign modern or legacy track matte", args: "{ comp: string|number, layer: string|number, matteLayer?: string|number, matteType: none|alpha|alpha_inverted|luma|luma_inverted }" },
    OperationSpec { operation: "layer.replace_source", category: "layer", summary: "Swap layer source item", args: "{ comp: string|number, layer: string|number, source: string|number, fixExpressions?: bool }" },
    OperationSpec { operation: "layer.split", category: "layer", summary: "Split layer at timestamp", args: "{ comp: string|number, layer: string|number, time: number, newName?: string }" },
    OperationSpec { operation: "layer.bounds", category: "layer", summary: "Measure sourceRectAtTime bounds", args: "{ comp: string|number, layer: string|number, time?: number, extents?: bool }" },
    OperationSpec { operation: "layer.info", category: "layer", summary: "Inspect one or all layers", args: "{ comp?: string|number, layer?: string|number|all, includeProperties?: bool }" },
    OperationSpec { operation: "layer.apply_preset", category: "layer", summary: "Apply .ffx animation preset", args: "{ comp: string|number, layer: string|number, path: string }" },

    OperationSpec { operation: "transform.set", category: "transform", summary: "Set transform properties with auto 2D/3D vector adaptation", args: "{ comp: string|number, layer: string|number, anchorPoint?, position?, scale?, rotation?, xRotation?, yRotation?, zRotation?, orientation?, opacity? }" },

    OperationSpec { operation: "property.get", category: "property", summary: "Read property value and expression state", args: "{ comp: string|number, layer: string|number, property: string|string[], time?: number, preExpression?: bool }" },
    OperationSpec { operation: "property.set", category: "property", summary: "Set any nested property value", args: "{ comp: string|number, layer: string|number, property: string|string[], value: any }" },
    OperationSpec { operation: "property.list", category: "property", summary: "List property tree on layer or group", args: "{ comp: string|number, layer: string|number, group?: string|string[], includeValues?: bool, maxDepth?: number }" },
    OperationSpec { operation: "property.separate_dimensions", category: "property", summary: "Toggle separated X/Y/Z dimensions", args: "{ comp: string|number, layer: string|number, property?: string[], separate?: bool }" },

    OperationSpec { operation: "keyframe.add", category: "keyframe", summary: "Add single keyframe with optional easing", args: "{ comp, layer, property, time: number, value: any, preset?: linear|ease|easeIn|easeOut|pop|whip|overshoot, inInfluence?, outInfluence? }" },
    OperationSpec { operation: "keyframe.remove", category: "keyframe", summary: "Remove keyframe by index or nearest time", args: "{ comp, layer, property, keyIndex?: number, time?: number }" },
    OperationSpec { operation: "keyframe.clear", category: "keyframe", summary: "Remove all keyframes from property", args: "{ comp, layer, property }" },
    OperationSpec { operation: "keyframe.set_batch", category: "keyframe", summary: "Batch-set keyframes and per-key easing presets", args: "{ comp, layer, property, times: number[], values: any[], eases?: (string|object|null)[], clear?: bool }" },
    OperationSpec { operation: "keyframe.set_easing", category: "keyframe", summary: "Set temporal ease preset or custom influence/speed", args: "{ comp, layer, property, keyIndex?: number, time?: number, preset?, inInfluence?, outInfluence?, inSpeed?, outSpeed? }" },
    OperationSpec { operation: "keyframe.set_interpolation", category: "keyframe", summary: "Set keyframe interpolation type", args: "{ comp, layer, property, keyIndex?: number, time?: number, inType: linear|bezier|hold, outType?: linear|bezier|hold }" },
    OperationSpec { operation: "keyframe.set_spatial", category: "keyframe", summary: "Configure spatial tangents on spatial keyframes", args: "{ comp, layer, property, keyIndex?: number, time?: number, autoBezier?: bool, continuous?: bool, inTangent?, outTangent? }" },
    OperationSpec { operation: "keyframe.shift", category: "keyframe", summary: "Shift all keyframes on property by delta seconds", args: "{ comp, layer, property, delta: number }" },

    OperationSpec { operation: "expression.set", category: "expression", summary: "Attach JavaScript expression to property", args: "{ comp, layer, property, expression: string, enabled?: bool }" },
    OperationSpec { operation: "expression.remove", category: "expression", summary: "Clear expression from property", args: "{ comp, layer, property }" },
    OperationSpec { operation: "expression.disable_all", category: "expression", summary: "Disable all expressions in comp", args: "{ comp?: string|number }" },
    OperationSpec { operation: "expression.restore_all", category: "expression", summary: "Re-enable all expressions in comp", args: "{ comp?: string|number }" },
    OperationSpec { operation: "expression.audit", category: "expression", summary: "Audit expressions for runtime errors across timestamps", args: "{ comp?: string|number, times?: number[] }" },

    OperationSpec { operation: "effect.add", category: "effect", summary: "Add effect by matchName with optional initial props", args: "{ comp, layer, matchName: string, name?: string, props?: object }" },
    OperationSpec { operation: "effect.remove", category: "effect", summary: "Remove effect from layer", args: "{ comp, layer, effect: string|number }" },
    OperationSpec { operation: "effect.list_on_layer", category: "effect", summary: "List effects applied on layer", args: "{ comp, layer }" },
    OperationSpec { operation: "effect.set_property", category: "effect", summary: "Set single property on effect", args: "{ comp, layer, effect: string|number, property: string|number, value: any }" },
    OperationSpec { operation: "effect.set_properties", category: "effect", summary: "Batch-set multiple properties on one effect", args: "{ comp, layer, effect: string|number, props: object }" },
    OperationSpec { operation: "effect.move", category: "effect", summary: "Reorder effect index in parade", args: "{ comp, layer, effect: string|number, toIndex: number }" },

    OperationSpec { operation: "shape.add_group", category: "shape", summary: "Add vector shape group", args: "{ comp, layer, name?: string }" },
    OperationSpec { operation: "shape.add_rect", category: "shape", summary: "Add rectangle shape", args: "{ comp, layer, groupIndex?, groupName?, size?: [w,h], position?: [x,y], roundness?: number }" },
    OperationSpec { operation: "shape.add_ellipse", category: "shape", summary: "Add ellipse shape", args: "{ comp, layer, groupIndex?, groupName?, size?: [w,h], position?: [x,y] }" },
    OperationSpec { operation: "shape.add_polystar", category: "shape", summary: "Add polygon or star shape", args: "{ comp, layer, groupIndex?, groupName?, starType?: 1|2, points?, outerRadius?, innerRadius?, position? }" },
    OperationSpec { operation: "shape.add_path", category: "shape", summary: "Add custom bezier vector path", args: "{ comp, layer, groupIndex?, groupName?, vertices: [x,y][], inTangents?, outTangents?, closed?: bool }" },
    OperationSpec { operation: "shape.add_fill", category: "shape", summary: "Add vector fill", args: "{ comp, layer, groupIndex?, groupName?, color?: [r,g,b,a?], opacity?: number }" },
    OperationSpec { operation: "shape.add_stroke", category: "shape", summary: "Add vector stroke", args: "{ comp, layer, groupIndex?, groupName?, color?: [r,g,b,a?], width?: number, opacity?: number, lineCap?, lineJoin? }" },
    OperationSpec { operation: "shape.add_gradient_fill", category: "shape", summary: "Add gradient fill", args: "{ comp, layer, groupIndex?, groupName?, type?: 1|2, startPoint?, endPoint? }" },
    OperationSpec { operation: "shape.add_gradient_stroke", category: "shape", summary: "Add gradient stroke", args: "{ comp, layer, groupIndex?, groupName?, width?, startPoint?, endPoint? }" },
    OperationSpec { operation: "shape.add_trim_paths", category: "shape", summary: "Add trim paths operator", args: "{ comp, layer, groupIndex?, groupName?, start?, end?, offset? }" },
    OperationSpec { operation: "shape.add_repeater", category: "shape", summary: "Add repeater operator", args: "{ comp, layer, groupIndex?, groupName?, copies?, offset?, position?, rotation?, scale? }" },
    OperationSpec { operation: "shape.add_rounded_corners", category: "shape", summary: "Add rounded corners operator", args: "{ comp, layer, groupIndex?, groupName?, radius: number }" },
    OperationSpec { operation: "shape.add_merge_paths", category: "shape", summary: "Add merge paths operator", args: "{ comp, layer, groupIndex?, groupName?, mode?: 1..5 }" },
    OperationSpec { operation: "shape.add_offset_paths", category: "shape", summary: "Add offset paths operator", args: "{ comp, layer, groupIndex?, groupName?, amount: number }" },
    OperationSpec { operation: "shape.add_wiggle_paths", category: "shape", summary: "Add wiggle paths operator", args: "{ comp, layer, groupIndex?, groupName?, size?, detail? }" },

    OperationSpec { operation: "text.set_content", category: "text", summary: "Update text layer string content", args: "{ comp, layer, text: string }" },
    OperationSpec { operation: "text.set_style", category: "text", summary: "Update font, size, color, stroke, tracking, and justification", args: "{ comp, layer, text?, font?, fontSize?, fillColor?, strokeColor?, strokeWidth?, applyFill?, applyStroke?, tracking?, leading?, justification?, allCaps?, fauxBold?, fauxItalic? }" },
    OperationSpec { operation: "text.set_style_range", category: "text", summary: "Style character range inside text layer", args: "{ comp, layer, start: number, end: number, font?, fontSize?, fillColor?, tracking? }" },
    OperationSpec { operation: "text.measure", category: "text", summary: "Measure rendered text bounding box", args: "{ comp, layer, time?: number }" },
    OperationSpec { operation: "text.add_animator", category: "text", summary: "Add text animator group with range selector", args: "{ comp, layer, name?: string, properties?: string[] }" },

    OperationSpec { operation: "mask.add", category: "mask", summary: "Add rectangular or custom bezier mask", args: "{ comp, layer, name?: string, rect?: [x,y,w,h], vertices?: [x,y][], inTangents?, outTangents?, closed?, mode?, inverted?, feather?, opacity?, expansion? }" },
    OperationSpec { operation: "mask.set_path", category: "mask", summary: "Replace mask bezier vertices", args: "{ comp, layer, mask: string|number, vertices: [x,y][], inTangents?, outTangents?, closed? }" },
    OperationSpec { operation: "mask.set_props", category: "mask", summary: "Update mask mode, feather, opacity, expansion", args: "{ comp, layer, mask: string|number, mode?, inverted?, feather?, opacity?, expansion? }" },
    OperationSpec { operation: "mask.remove", category: "mask", summary: "Remove mask from layer", args: "{ comp, layer, mask: string|number }" },

    OperationSpec { operation: "marker.add_comp", category: "marker", summary: "Add composition timeline marker", args: "{ comp, time: number, comment: string, duration?, label? }" },
    OperationSpec { operation: "marker.add_layer", category: "marker", summary: "Add layer marker", args: "{ comp, layer, time: number, comment: string, duration?, label? }" },
    OperationSpec { operation: "marker.remove", category: "marker", summary: "Remove marker by index or time", args: "{ comp, layer?, index?, time? }" },
    OperationSpec { operation: "marker.list", category: "marker", summary: "List markers on comp or layer", args: "{ comp?, layer? }" },

    OperationSpec { operation: "timeline.set_time", category: "timeline", summary: "Move playhead to timestamp", args: "{ comp, time: number }" },
    OperationSpec { operation: "timeline.set_active_comp", category: "timeline", summary: "Open composition in active viewer", args: "{ comp }" },
    OperationSpec { operation: "timeline.select_layers", category: "timeline", summary: "Select specified layers", args: "{ comp, layers: (string|number)[] }" },

    OperationSpec { operation: "render.frame", category: "render", summary: "Export single PNG frame natively via saveFrameToPng", args: "{ comp?, time: number, outPath: string }" },
    OperationSpec { operation: "render.frames_batch", category: "render", summary: "Export multiple PNG frames in one call", args: "{ comp?, frames: { time: number, outPath: string }[] }" },
    OperationSpec { operation: "render.clear_queue", category: "render", summary: "Clear all items from Render Queue", args: "{}" },
    OperationSpec { operation: "render.add_to_queue", category: "render", summary: "Add composition to Render Queue", args: "{ comp }" },
    OperationSpec { operation: "render.set_output", category: "render", summary: "Configure render template, output module, span, and file path", args: "{ index?, renderTemplate?, outputTemplate?, outputPath?, timeSpanStart?, timeSpanDuration? }" },
    OperationSpec { operation: "render.start", category: "render", summary: "Execute Render Queue", args: "{}" },
    OperationSpec { operation: "render.status", category: "render", summary: "Read current Render Queue items and status", args: "{}" },
    OperationSpec { operation: "render.list_templates", category: "render", summary: "List available render and output module templates", args: "{}" },
    OperationSpec { operation: "render.remove_item", category: "render", summary: "Remove Render Queue item by index", args: "{ index?: number }" },

    OperationSpec { operation: "motion.apply_beat_shake", category: "motion", summary: "Create beat-synced camera punch, lens warp, radial blur, and exposure rig", args: "{ comp, beats: number[], drops?: number[], name?, shakeAmp?, scaleBoost?, fovPeak?, blurPeak?, exposurePeak? }" },
    OperationSpec { operation: "motion.apply_glow_card", category: "motion", summary: "Wrap footage/comp item in rounded-matte neon glow & racing laser card precomp", args: "{ source: string|number, name?, width?, height?, padding?, roundness?, fps?, duration?, accentColor?, hotColor?, laserSpeed? }" },
];

pub fn query_catalog(query: Option<&str>, category: Option<&str>) -> Vec<OperationSpec> {
    let q = query.map(|s| s.to_ascii_lowercase());
    let cat = category.map(|s| s.to_ascii_lowercase());
    OPERATIONS
        .iter()
        .filter(|op| {
            let cat_ok = cat
                .as_deref()
                .map(|c| op.category.eq_ignore_ascii_case(c))
                .unwrap_or(true);
            let q_ok = q
                .as_deref()
                .map(|needle| {
                    op.operation.to_ascii_lowercase().contains(needle)
                        || op.summary.to_ascii_lowercase().contains(needle)
                        || op.category.to_ascii_lowercase().contains(needle)
                })
                .unwrap_or(true);
            cat_ok && q_ok
        })
        .cloned()
        .collect()
}

pub fn operation_count() -> usize {
    OPERATIONS.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_contains_over_100_operations() {
        assert!(operation_count() >= 100);
        assert!(!query_catalog(Some("glow_card"), None).is_empty());
        assert!(!query_catalog(None, Some("keyframe")).is_empty());
    }
}
