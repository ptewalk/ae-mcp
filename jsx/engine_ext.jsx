(function (globalObj) {
  var core = globalObj.__AEMCP__;
  if (!core || !core.register) {
    return;
  }
  var U = core.util;
  var reg = core.register;

  function fontsObj() {
    if (!app.fonts) throw new Error("Fonts API requires After Effects 24.0+");
    return app.fonts;
  }

  function serializeFont(f) {
    if (!f) return null;
    return {
      postScriptName: f.postScriptName,
      familyName: f.familyName,
      styleName: f.styleName,
      technology: String(f.technology || ""),
      location: String(f.location || ""),
      isSubstitute: Boolean(f.isSubstitute),
      isFromAdobeFonts: Boolean(f.isFromAdobeFonts),
      hasDesignAxes: Boolean(f.hasDesignAxes)
    };
  }

  reg("font.list", function (a) {
    var q = a && a.query ? String(a.query).toLowerCase() : "";
    var limit = Number((a && a.limit) || 200);
    var all = fontsObj().allFonts;
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var group = all[i];
      for (var j = 0; j < group.length; j++) {
        var f = group[j];
        var ps = String(f.postScriptName || "");
        var fam = String(f.familyName || "");
        if (!q || ps.toLowerCase().indexOf(q) !== -1 || fam.toLowerCase().indexOf(q) !== -1) {
          out.push(serializeFont(f));
          if (out.length >= limit) return { count: out.length, truncated: true, fonts: out };
        }
      }
    }
    return { count: out.length, truncated: false, fonts: out };
  });

  reg("font.list_missing", function () {
    var list = fontsObj().missingOrSubstitutedFonts || [];
    var out = [];
    for (var i = 0; i < list.length; i++) out.push(serializeFont(list[i]));
    return { count: out.length, fonts: out };
  });

  reg("font.list_used", function () {
    var seen = {};
    var out = [];
    for (var i = 1; i <= app.project.numItems; i++) {
      var it = app.project.item(i);
      if (!(it instanceof CompItem)) continue;
      for (var j = 1; j <= it.numLayers; j++) {
        var l = it.layer(j);
        if (l instanceof TextLayer) {
          try {
            var fn = l.property("ADBE Text Properties").property("ADBE Text Document").value.font;
            if (fn && !seen[fn]) {
              seen[fn] = true;
              out.push(fn);
            }
          } catch (e) {}
        }
      }
    }
    return { count: out.length, fonts: out };
  });

  reg("font.info", function (a) {
    var f = fontsObj().getFontByPostScriptName(String(a.postScriptName));
    if (!f) throw new Error("Font not found: " + a.postScriptName);
    return serializeFont(f);
  });

  reg("font.check_glyphs", function (a) {
    var f = fontsObj().getFontByPostScriptName(String(a.postScriptName));
    if (!f) throw new Error("Font not found: " + a.postScriptName);
    var txt = String(a.text || "");
    var supported = true;
    try {
      supported = Boolean(f.hasAllGlyphsFor(txt));
    } catch (e) {}
    return { postScriptName: f.postScriptName, text: txt, supported: supported };
  });

  reg("font.list_duplicates", function () {
    var all = fontsObj().allFonts;
    var byPs = {};
    var dups = [];
    for (var i = 0; i < all.length; i++) {
      for (var j = 0; j < all[i].length; j++) {
        var f = all[i][j];
        var k = f.postScriptName;
        if (byPs[k]) dups.push(serializeFont(f));
        else byPs[k] = true;
      }
    }
    return { count: dups.length, duplicates: dups };
  });

  reg("font.get_lists", function () {
    var fo = fontsObj();
    var favs = [];
    try {
      var fl = fo.favoriteFontFamilyList || [];
      for (var i = 0; i < fl.length; i++) favs.push(String(fl[i]));
    } catch (e) {}
    var mru = [];
    try {
      var ml = fo.mruFontFamilyList || [];
      for (var j = 0; j < ml.length; j++) mru.push(String(ml[j]));
    } catch (e) {}
    return { favorites: favs, recent: mru };
  });

  reg("font.set_favorites", function (a) {
    var fo = fontsObj();
    fo.favoriteFontFamilyList = a.families || [];
    return { count: (a.families || []).length };
  });

  reg("font.set_substitution", function (a) {
    var fo = fontsObj();
    if (a.enabled !== undefined && fo.substituteFontForMissing !== undefined) {
      fo.substituteFontForMissing = Boolean(a.enabled);
    }
    return { updated: true };
  });

  reg("font.get_default_for_script", function (a) {
    var fo = fontsObj();
    var script = String((a && a.script) || "Latin");
    var res = null;
    try {
      res = serializeFont(fo.getDefaultFontForScript(script));
    } catch (e) {}
    return { script: script, font: res };
  });

  reg("font.set_default_for_script", function (a) {
    var fo = fontsObj();
    var f = fo.getFontByPostScriptName(String(a.postScriptName));
    if (!f) throw new Error("Font not found: " + a.postScriptName);
    var ok = false;
    try {
      ok = Boolean(fo.setDefaultFontForScript(String(a.script || "Latin"), f));
    } catch (e) {}
    return { ok: ok, postScriptName: f.postScriptName };
  });

  reg("egp.set_name", function (a) {
    var comp = U.findComp(a.comp);
    comp.motionGraphicsTemplateName = String(a.name);
    return { comp: comp.name, templateName: comp.motionGraphicsTemplateName };
  });

  reg("egp.add_property", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var added = prop.addToMotionGraphicsTemplateAs
      ? prop.addToMotionGraphicsTemplateAs(comp, String(a.controllerName || prop.name))
      : prop.addToMotionGraphicsTemplate(comp);
    return { added: Boolean(added), comp: comp.name, property: prop.name };
  });

  reg("egp.list_controllers", function (a) {
    var comp = U.findComp(a && a.comp);
    var out = [];
    for (var i = 1; i <= comp.motionGraphicsTemplateControllerCount; i++) {
      out.push({ index: i, name: comp.getMotionGraphicsTemplateControllerName(i) });
    }
    return { comp: comp.name, count: out.length, controllers: out };
  });

  reg("egp.export_mogrt", function (a) {
    var comp = U.findComp(a.comp);
    var outFile = U.ensureParentFolder(String(a.path).replace(/\\/g, "/"));
    var ok = comp.exportAsMotionGraphicsTemplate(Boolean(a.overwrite !== false), outFile.parent.fsName);
    return { exported: Boolean(ok), path: outFile.fsName };
  });

  reg("egp.set_alternate_source", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var src = U.findItem(a.source);
    prop.setAlternateSource(src);
    return { property: prop.name, source: src.name };
  });

  reg("egp.add_layer", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = layer.property("ADBE Transform Group").property("ADBE Opacity");
    var ok = prop.addToMotionGraphicsTemplateAs(comp, String(a.controllerName || (layer.name + " Opacity")));
    return { added: Boolean(ok), layer: layer.name };
  });

  reg("egp.open_in_panel", function (a) {
    var comp = U.findComp(a.comp);
    var ok = comp.openInEssentialGraphics();
    return { opened: Boolean(ok), comp: comp.name };
  });

  reg("command.execute", function (a) {
    var id = Number(a.commandId);
    app.executeCommand(id);
    return { executed: id };
  });

  reg("command.find", function (a) {
    var name = String(a.name);
    var id = app.findMenuCommandId(name);
    return { name: name, commandId: id, found: id !== 0 };
  });

  reg("command.execute_by_name", function (a) {
    var name = String(a.name);
    var id = app.findMenuCommandId(name);
    if (!id) throw new Error("Menu command not found: " + name);
    app.executeCommand(id);
    return { name: name, commandId: id };
  });

  reg("command.list", function () {
    var common = [
      "Undo", "Redo", "Select All", "Deselect All", "Duplicate", "Split Layer",
      "Pre-compose...", "Fit to Comp", "Fit to Comp Width", "Fit to Comp Height",
      "Center Anchor Point in Layer Content", "Center in View", "Easy Ease",
      "Enable Time Remapping", "Add to Render Queue", "Purge All Memory & Disk Cache..."
    ];
    var out = [];
    for (var i = 0; i < common.length; i++) {
      var id = app.findMenuCommandId(common[i]);
      if (id !== 0) out.push({ name: common[i], commandId: id });
    }
    return { count: out.length, commands: out };
  });

  reg("pref.get", function (a) {
    var sec = String(a.section);
    var key = String(a.key);
    var has = app.preferences.havePref(sec, key);
    if (!has) return { section: sec, key: key, exists: false, value: null };
    var val = app.preferences.getPrefAsString(sec, key);
    return { section: sec, key: key, exists: true, value: val };
  });

  reg("pref.set", function (a) {
    var sec = String(a.section);
    var key = String(a.key);
    var v = a.value;
    if (typeof v === "boolean") app.preferences.savePrefAsBool(sec, key, v);
    else if (typeof v === "number") {
      if (Math.floor(v) === v) app.preferences.savePrefAsLong(sec, key, v);
      else app.preferences.savePrefAsFloat(sec, key, v);
    } else {
      app.preferences.savePrefAsString(sec, key, String(v));
    }
    app.preferences.saveToDisk();
    return { section: sec, key: key, saved: true };
  });

  reg("pref.delete", function (a) {
    app.preferences.deletePref(String(a.section), String(a.key));
    app.preferences.saveToDisk();
    return { deleted: true };
  });

  reg("pref.get_setting", function (a) {
    var sec = String(a.section);
    var key = String(a.key);
    var has = app.settings.haveSetting(sec, key);
    return { section: sec, key: key, exists: has, value: has ? app.settings.getSetting(sec, key) : null };
  });

  reg("pref.set_setting", function (a) {
    app.settings.saveSetting(String(a.section), String(a.key), String(a.value));
    return { section: String(a.section), key: String(a.key), saved: true };
  });

  reg("viewer.get_state", function () {
    var v = app.activeViewer;
    if (!v) return { active: false };
    var vo = v.views && v.views.length > 0 ? v.views[0].options : null;
    return {
      active: true,
      type: String(v.type),
      maximized: Boolean(v.maximized),
      zoom: vo ? vo.zoom : null,
      exposure: vo ? vo.exposure : null,
      checkerboards: vo ? Boolean(vo.checkerboards) : null,
      guidesVisibility: vo ? Boolean(vo.guidesVisibility) : null,
      rulers: vo ? Boolean(vo.rulers) : null
    };
  });

  reg("viewer.set_options", function (a) {
    var v = app.activeViewer;
    if (!v || !v.views || v.views.length === 0) throw new Error("No active viewer");
    var vo = v.views[0].options;
    if (a.zoom !== undefined) vo.zoom = Number(a.zoom);
    if (a.exposure !== undefined) vo.exposure = Number(a.exposure);
    if (a.checkerboards !== undefined) vo.checkerboards = Boolean(a.checkerboards);
    if (a.guidesVisibility !== undefined) vo.guidesVisibility = Boolean(a.guidesVisibility);
    if (a.rulers !== undefined) vo.rulers = Boolean(a.rulers);
    if (a.fastPreview !== undefined) vo.fastPreview = Number(a.fastPreview);
    return { updated: true, zoom: vo.zoom, exposure: vo.exposure };
  });

  reg("viewer.set_resolution", function (a) {
    var comp = U.findComp(a && a.comp);
    var factor = U.isArr(a.factor) ? a.factor : [Number(a.factor || 1), Number(a.factor || 1)];
    comp.resolutionFactor = factor;
    return { comp: comp.name, resolutionFactor: U.safeVal(comp.resolutionFactor) };
  });

  reg("camera.set_props", function (a) {
    var comp = U.findComp(a.comp);
    var cam = U.findLayer(comp, a.layer);
    var opts = cam.property("ADBE Camera Options Group");
    var pairs = [
      ["zoom", "ADBE Camera Zoom"],
      ["depthOfField", "ADBE Camera Depth of Field"],
      ["focusDistance", "ADBE Camera Focus Distance"],
      ["aperture", "ADBE Camera Aperture"],
      ["blurLevel", "ADBE Camera Blur Level"]
    ];
    for (var i = 0; i < pairs.length; i++) {
      var k = pairs[i][0];
      if (a[k] !== undefined) {
        U.setPropValue(opts.property(pairs[i][1]), a[k]);
      }
    }
    return { camera: cam.name };
  });

  reg("camera.create_orbit_rig", function (a) {
    var comp = U.findComp(a.comp);
    var nullName = String(a.nullName || "CAM_ORBIT_NULL");
    var camName = String(a.cameraName || "MAIN_CAMERA");
    var rigNull = comp.layers.addNull(comp.duration);
    rigNull.name = nullName;
    rigNull.threeDLayer = true;
    rigNull.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2, 0]);
    var cam = comp.layers.addCamera(camName, [comp.width / 2, comp.height / 2]);
    cam.parent = rigNull;
    var dist = Number(a.distance || 1400);
    cam.property("ADBE Transform Group").property("ADBE Position").setValue([0, 0, -dist]);
    if (a.zoom !== undefined) {
      cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(Number(a.zoom));
    }
    if (a.depthOfField) {
      var opts = cam.property("ADBE Camera Options Group");
      opts.property("ADBE Camera Depth of Field").setValue(1);
      opts.property("ADBE Camera Focus Distance").setValue(dist);
      opts.property("ADBE Camera Aperture").setValue(Number(a.aperture || 45));
    }
    return { nullIndex: rigNull.index, nullName: rigNull.name, cameraIndex: cam.index, cameraName: cam.name };
  });

  reg("camera.animate_orbit", function (a) {
    var comp = U.findComp(a.comp);
    var rig = U.findLayer(comp, a.layer);
    var tf = rig.property("ADBE Transform Group");
    var t0 = Number(a.startTime || 0);
    var t1 = Number(a.endTime || comp.duration);
    if (a.yRotation) {
      var yp = tf.property("ADBE Rotate Y");
      yp.setValuesAtTimes([t0, t1], [Number(a.yRotation[0]), Number(a.yRotation[1])]);
      U.applyEasing(yp, 1, { preset: a.ease || "ease" });
      U.applyEasing(yp, 2, { preset: a.ease || "ease" });
    }
    if (a.xRotation) {
      var xp = tf.property("ADBE Rotate X");
      xp.setValuesAtTimes([t0, t1], [Number(a.xRotation[0]), Number(a.xRotation[1])]);
      U.applyEasing(xp, 1, { preset: a.ease || "ease" });
      U.applyEasing(xp, 2, { preset: a.ease || "ease" });
    }
    if (a.zOffset) {
      var pp = tf.property("ADBE Position");
      var base = pp.value;
      pp.setValuesAtTimes([t0, t1], [[base[0], base[1], Number(a.zOffset[0])], [base[0], base[1], Number(a.zOffset[1])]]);
      U.applyEasing(pp, 1, { preset: a.ease || "ease" });
      U.applyEasing(pp, 2, { preset: a.ease || "ease" });
    }
    return { rig: rig.name, startTime: t0, endTime: t1 };
  });

  reg("light.set_props", function (a) {
    var comp = U.findComp(a.comp);
    var light = U.findLayer(comp, a.layer);
    var opts = light.property("ADBE Light Options Group");
    var pairs = [
      ["intensity", "ADBE Light Intensity"],
      ["color", "ADBE Light Color"],
      ["coneAngle", "ADBE Light Cone Angle"],
      ["coneFeather", "ADBE Light Cone Feather"],
      ["castsShadows", "ADBE Casts Shadows"],
      ["shadowDarkness", "ADBE Light Shadow Darkness"],
      ["shadowDiffusion", "ADBE Light Shadow Diffusion"]
    ];
    for (var i = 0; i < pairs.length; i++) {
      var k = pairs[i][0];
      if (a[k] !== undefined) U.setPropValue(opts.property(pairs[i][1]), a[k]);
    }
    return { light: light.name };
  });

  reg("light.create_three_point_rig", function (a) {
    var comp = U.findComp(a.comp);
    var cx = comp.width / 2;
    var cy = comp.height / 2;
    var key = comp.layers.addLight("LIGHT_KEY", [cx, cy]);
    key.lightType = LightType.POINT;
    key.property("ADBE Transform Group").property("ADBE Position").setValue([cx - 650, cy - 420, -900]);
    key.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(Number(a.keyIntensity || 135));
    key.property("ADBE Light Options Group").property("ADBE Light Color").setValue(a.keyColor || [1.0, 0.94, 0.86]);

    var fill = comp.layers.addLight("LIGHT_FILL", [cx, cy]);
    fill.lightType = LightType.POINT;
    fill.property("ADBE Transform Group").property("ADBE Position").setValue([cx + 720, cy + 160, -780]);
    fill.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(Number(a.fillIntensity || 65));
    fill.property("ADBE Light Options Group").property("ADBE Light Color").setValue(a.fillColor || [0.68, 0.82, 1.0]);

    var rim = comp.layers.addLight("LIGHT_RIM", [cx, cy]);
    rim.lightType = LightType.POINT;
    rim.property("ADBE Transform Group").property("ADBE Position").setValue([cx + 120, cy - 580, 520]);
    rim.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(Number(a.rimIntensity || 110));
    rim.property("ADBE Light Options Group").property("ADBE Light Color").setValue(a.rimColor || [1.0, 0.72, 0.35]);

    return { lights: [key.name, fill.name, rim.name] };
  });

  reg("layer.create_adjustment", function (a) {
    var comp = U.findComp(a.comp);
    var layer = comp.layers.addSolid([1, 1, 1], String(a.name || "Adjustment Layer"), comp.width, comp.height, 1, Number(a.duration || comp.duration));
    layer.adjustmentLayer = true;
    if (a.props) U.applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  });

  reg("layer.create_guide", function (a) {
    var comp = U.findComp(a.comp);
    var layer = comp.layers.addSolid(a.color || [0.2, 0.6, 1.0], String(a.name || "Guide Layer"), Number(a.width || comp.width), Number(a.height || comp.height), 1, comp.duration);
    layer.guideLayer = true;
    if (a.props) U.applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  });

  reg("layer.copy_to_comp", function (a) {
    var srcComp = U.findComp(a.comp);
    var dstComp = U.findComp(a.targetComp);
    var layer = U.findLayer(srcComp, a.layer);
    layer.copyToComp(dstComp);
    return { copied: layer.name, targetComp: dstComp.name, targetNumLayers: dstComp.numLayers };
  });

  reg("layer.convert_point", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var pt = a.point || [0, 0];
    var tf = layer.property("ADBE Transform Group");
    var pos = tf.property("ADBE Position").value;
    var anc = tf.property("ADBE Anchor Point").value;
    var sc = tf.property("ADBE Scale").value;
    if (String(a.mode || "toComp") === "fromComp") {
      return {
        point: [
          ((pt[0] - pos[0]) / (sc[0] / 100)) + anc[0],
          ((pt[1] - pos[1]) / (sc[1] / 100)) + anc[1]
        ]
      };
    }
    return {
      point: [
        pos[0] + (pt[0] - anc[0]) * (sc[0] / 100),
        pos[1] + (pt[1] - anc[1]) * (sc[1] / 100)
      ]
    };
  });

  reg("layer.calculate_transform", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var t = a.time !== undefined ? Number(a.time) : comp.time;
    var tf = layer.property("ADBE Transform Group");
    var rect = layer.sourceRectAtTime(t, false);
    return {
      time: t,
      position: U.safeVal(tf.property("ADBE Position").valueAtTime(t, false)),
      scale: U.safeVal(tf.property("ADBE Scale").valueAtTime(t, false)),
      anchorPoint: U.safeVal(tf.property("ADBE Anchor Point").valueAtTime(t, false)),
      opacity: U.safeVal(tf.property("ADBE Opacity").valueAtTime(t, false)),
      bounds: { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
    };
  });

  reg("layer.set_time_remap", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    layer.timeRemapEnabled = a.enabled !== false;
    var tr = layer.property("ADBE Time Remapping");
    if (a.times && a.values && U.isArr(a.times) && U.isArr(a.values)) {
      while (tr.numKeys > 0) tr.removeKey(tr.numKeys);
      tr.setValuesAtTimes(a.times, a.values);
    }
    return { layer: layer.name, timeRemapEnabled: layer.timeRemapEnabled, numKeys: tr ? tr.numKeys : 0 };
  });

  reg("layer.set_quality", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var q = String(a.quality || "best").toLowerCase();
    if (q === "draft") layer.quality = LayerQuality.DRAFT;
    else if (q === "wireframe") layer.quality = LayerQuality.WIREFRAME;
    else layer.quality = LayerQuality.BEST;
    return { layer: layer.name, quality: q };
  });

  reg("layer.set_frame_blending", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var m = String(a.mode || "none").toLowerCase();
    if (m === "frame_mix") layer.frameBlendingType = FrameBlendingType.FRAME_MIX;
    else if (m === "pixel_motion") layer.frameBlendingType = FrameBlendingType.PIXEL_MOTION;
    else layer.frameBlendingType = FrameBlendingType.NO_FRAME_BLEND;
    return { layer: layer.name, mode: m };
  });

  reg("layer.set_label", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    layer.label = Number(a.label);
    return { layer: layer.name, label: layer.label };
  });

  reg("layer.center_anchor", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var t = a.time !== undefined ? Number(a.time) : comp.time;
    var r = layer.sourceRectAtTime(t, false);
    var tf = layer.property("ADBE Transform Group");
    var oldAnc = tf.property("ADBE Anchor Point").value;
    var newAnc = [r.left + r.width / 2, r.top + r.height / 2];
    var sc = tf.property("ADBE Scale").value;
    var dx = (newAnc[0] - oldAnc[0]) * (sc[0] / 100);
    var dy = (newAnc[1] - oldAnc[1]) * (sc[1] / 100);
    U.setPropValue(tf.property("ADBE Anchor Point"), newAnc);
    if (a.preservePosition !== false) {
      var pos = tf.property("ADBE Position").value;
      var nextPos = pos.length >= 3 ? [pos[0] + dx, pos[1] + dy, pos[2]] : [pos[0] + dx, pos[1] + dy];
      U.setPropValue(tf.property("ADBE Position"), nextPos);
    }
    return { layer: layer.name, anchorPoint: newAnc };
  });

  reg("layer.fit_to_comp", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var r = layer.sourceRectAtTime(comp.time, false);
    var lw = r.width > 0 ? r.width : (layer.width || comp.width);
    var lh = r.height > 0 ? r.height : (layer.height || comp.height);
    var mode = String(a.mode || "cover").toLowerCase();
    var sx = (comp.width / lw) * 100;
    var sy = (comp.height / lh) * 100;
    var s = mode === "contain" ? Math.min(sx, sy)
      : mode === "width" ? sx
      : mode === "height" ? sy
      : Math.max(sx, sy);
    var tf = layer.property("ADBE Transform Group");
    if (mode === "stretch") U.setPropValue(tf.property("ADBE Scale"), [sx, sy]);
    else U.setPropValue(tf.property("ADBE Scale"), [s, s]);
    if (a.center !== false) {
      U.setPropValue(tf.property("ADBE Position"), [comp.width / 2, comp.height / 2]);
    }
    return { layer: layer.name, mode: mode, scale: U.safeVal(tf.property("ADBE Scale").value) };
  });

  reg("layer.sequence_layers", function (a) {
    var comp = U.findComp(a.comp);
    var list = a.layers || [];
    var overlap = Number(a.overlap || 0);
    var cursor = Number(a.startTime || 0);
    for (var i = 0; i < list.length; i++) {
      var l = U.findLayer(comp, list[i]);
      var dur = l.outPoint - l.inPoint;
      var delta = cursor - l.inPoint;
      l.startTime = l.startTime + delta;
      cursor += Math.max(0.01, dur - overlap);
    }
    return { sequenced: list.length, totalEnd: cursor };
  });

  reg("layer.set_audio_levels", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = layer.property("ADBE Audio Group").property("ADBE Audio Levels");
    var db = Number(a.db || 0);
    if (a.times && a.values && U.isArr(a.times) && U.isArr(a.values)) {
      var pairs = [];
      for (var i = 0; i < a.values.length; i++) {
        var v = U.isArr(a.values[i]) ? a.values[i] : [Number(a.values[i]), Number(a.values[i])];
        pairs.push(v);
      }
      prop.setValuesAtTimes(a.times, pairs);
    } else {
      prop.setValue([db, db]);
    }
    return { layer: layer.name, levels: U.safeVal(prop.value) };
  });

  reg("layer.fade_opacity", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var op = layer.property("ADBE Transform Group").property("ADBE Opacity");
    var fadeIn = Number(a.fadeIn || 0);
    var fadeOut = Number(a.fadeOut || 0);
    var peak = Number(a.peak !== undefined ? a.peak : 100);
    var ts = [];
    var vs = [];
    if (fadeIn > 0) {
      ts.push(layer.inPoint, layer.inPoint + fadeIn);
      vs.push(0, peak);
    }
    if (fadeOut > 0) {
      ts.push(Math.max(layer.inPoint, layer.outPoint - fadeOut), layer.outPoint);
      vs.push(peak, 0);
    }
    if (ts.length > 0) op.setValuesAtTimes(ts, vs);
    return { layer: layer.name, numKeys: op.numKeys };
  });

  reg("keyframe.copy", function (a) {
    var comp = U.findComp(a.comp);
    var srcLayer = U.findLayer(comp, a.sourceLayer);
    var dstLayer = U.findLayer(comp, a.targetLayer);
    var srcProp = U.resolveProperty(srcLayer, a.property);
    var dstProp = U.resolveProperty(dstLayer, a.targetProperty || a.property);
    var offset = Number(a.timeOffset || 0);
    var ts = [];
    var vs = [];
    for (var i = 1; i <= srcProp.numKeys; i++) {
      ts.push(srcProp.keyTime(i) + offset);
      vs.push(U.adaptValueForProperty(dstProp, srcProp.keyValue(i)));
    }
    if (a.clear) {
      while (dstProp.numKeys > 0) dstProp.removeKey(dstProp.numKeys);
    }
    if (ts.length > 0) dstProp.setValuesAtTimes(ts, vs);
    return { copied: ts.length };
  });

  reg("keyframe.set_roving", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var ki = a.keyIndex !== undefined ? Number(a.keyIndex) : prop.nearestKeyIndex(Number(a.time));
    prop.setRovingAtKey(ki, a.roving !== false);
    return { keyIndex: ki, roving: a.roving !== false };
  });

  reg("keyframe.set_value", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var ki = a.keyIndex !== undefined ? Number(a.keyIndex) : prop.nearestKeyIndex(Number(a.time));
    prop.setValueAtKey(ki, U.adaptValueForProperty(prop, a.value));
    return { keyIndex: ki, value: U.safeVal(prop.keyValue(ki)) };
  });

  reg("keyframe.set_label", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var ki = a.keyIndex !== undefined ? Number(a.keyIndex) : prop.nearestKeyIndex(Number(a.time));
    prop.setLabelAtKey(ki, Number(a.label));
    return { keyIndex: ki, label: Number(a.label) };
  });

  reg("keyframe.set_selected", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var ki = a.keyIndex !== undefined ? Number(a.keyIndex) : prop.nearestKeyIndex(Number(a.time));
    prop.setSelectedAtKey(ki, a.selected !== false);
    return { keyIndex: ki, selected: a.selected !== false };
  });

  reg("keyframe.reverse", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var n = prop.numKeys;
    if (n < 2) return { reversed: 0 };
    var tMin = prop.keyTime(1);
    var tMax = prop.keyTime(n);
    var ts = [];
    var vs = [];
    for (var i = 1; i <= n; i++) {
      ts.push(tMin + (tMax - prop.keyTime(n - i + 1)));
      vs.push(prop.keyValue(n - i + 1));
    }
    while (prop.numKeys > 0) prop.removeKey(prop.numKeys);
    prop.setValuesAtTimes(ts, vs);
    return { reversed: n };
  });

  reg("property.add", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var grp = U.resolveProperty(layer, a.group);
    var added = grp.addProperty(String(a.matchName));
    if (a.name) added.name = String(a.name);
    return { name: added.name, matchName: added.matchName, index: added.propertyIndex };
  });

  reg("property.remove", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    var name = prop.name;
    prop.remove();
    return { removed: name };
  });

  reg("property.move", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    prop.moveTo(Number(a.toIndex));
    return { property: prop.name, index: prop.propertyIndex };
  });

  reg("property.select", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = U.resolveProperty(layer, a.property);
    prop.selected = a.selected !== false;
    return { property: prop.name, selected: prop.selected };
  });

  reg("effect.set_enabled", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var fx = U.findChildProp(layer.property("ADBE Effect Parade"), a.effect);
    fx.enabled = Boolean(a.enabled);
    return { effect: fx.name, enabled: fx.enabled };
  });

  reg("effect.get_dropdown_items", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var fx = U.findChildProp(layer.property("ADBE Effect Parade"), a.effect);
    var prop = U.findChildProp(fx, a.property || "Menu");
    return { effect: fx.name, property: prop.name, value: U.safeVal(prop.value) };
  });

  reg("effect.set_dropdown_items", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var fx = U.findChildProp(layer.property("ADBE Effect Parade"), a.effect);
    var prop = U.findChildProp(fx, a.property || "Menu");
    prop.setPropertyParameters(a.items || []);
    return { effect: fx.name, count: (a.items || []).length };
  });

  reg("shape.add_pucker_bloat", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var tgt = U.getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var pb = tgt.addProperty("ADBE Vector Filter - PB");
    if (a.amount !== undefined) pb.property("ADBE Vector PuckerBloat Amount").setValue(Number(a.amount));
    return { name: pb.name };
  });

  reg("shape.add_twist", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var tgt = U.getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var tw = tgt.addProperty("ADBE Vector Filter - Twist");
    if (a.angle !== undefined) tw.property("ADBE Vector Twist Angle").setValue(Number(a.angle));
    if (a.center) tw.property("ADBE Vector Twist Center").setValue(a.center);
    return { name: tw.name };
  });

  reg("shape.add_zigzag", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var tgt = U.getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var zz = tgt.addProperty("ADBE Vector Filter - Zigzag");
    if (a.size !== undefined) zz.property("ADBE Vector Zigzag Size").setValue(Number(a.size));
    if (a.ridges !== undefined) zz.property("ADBE Vector Zigzag Detail").setValue(Number(a.ridges));
    if (a.points !== undefined) zz.property("ADBE Vector Zigzag Points").setValue(Number(a.points));
    return { name: zz.name };
  });

  reg("shape.add_wiggle_transform", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var tgt = U.getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var wt = tgt.addProperty("ADBE Vector Filter - Wiggler");
    if (a.wigglesPerSecond !== undefined) wt.property("ADBE Vector Wiggler Speed").setValue(Number(a.wigglesPerSecond));
    if (a.correlation !== undefined) wt.property("ADBE Vector Wiggler Correlation").setValue(Number(a.correlation));
    return { name: wt.name };
  });

  reg("shape.set_transform", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var root = layer.property("ADBE Root Vectors Group");
    var grp = a.groupName ? U.findChildProp(root, a.groupName) : root.property(Number(a.groupIndex || 1));
    var tf = grp.property("ADBE Vector Transform Group");
    if (a.anchorPoint) tf.property("ADBE Vector Anchor").setValue(a.anchorPoint);
    if (a.position) tf.property("ADBE Vector Position").setValue(a.position);
    if (a.scale) tf.property("ADBE Vector Scale").setValue(a.scale);
    if (a.rotation !== undefined) tf.property("ADBE Vector Rotation").setValue(Number(a.rotation));
    if (a.opacity !== undefined) tf.property("ADBE Vector Group Opacity").setValue(Number(a.opacity));
    if (a.skew !== undefined) tf.property("ADBE Vector Skew").setValue(Number(a.skew));
    return { group: grp.name };
  });

  reg("text.set_box", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = prop.value;
    if (a.size) td.boxTextSize = a.size;
    if (a.pos) td.boxTextPos = a.pos;
    prop.setValue(td);
    return { layer: layer.name, boxTextSize: U.safeVal(td.boxTextSize) };
  });

  reg("text.set_variable_font", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = prop.value;
    if (a.font) td.font = String(a.font);
    if (a.designAxesData) td.designAxesData = a.designAxesData;
    prop.setValue(td);
    return { layer: layer.name, font: td.font };
  });

  reg("text.add_font_axis", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    var anim = anims.addProperty("ADBE Text Animator");
    anim.name = String(a.name || "Font Axis");
    var animName = anim.name;
    var ap = anim.property("ADBE Text Animator Properties");
    var added = ap.addProperty(String(a.axisMatchName || "ADBE Text Tracking Amount"));
    return { animator: animName, property: added.name };
  });

  reg("text.paste_range", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = prop.value;
    var range = td.characterRange(Number(a.start), Number(a.end));
    range.text = String(a.text || "");
    prop.setValue(td);
    return { layer: layer.name, text: td.text };
  });

  reg("text.reset_style", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = prop.value;
    td.resetCharStyle();
    td.resetParagraphStyle();
    prop.setValue(td);
    return { layer: layer.name, reset: true };
  });

  reg("project.import_placeholder", function (a) {
    var item = app.project.importPlaceholder(
      String(a.name || "Placeholder"),
      Number(a.width || 1920),
      Number(a.height || 1080),
      Number(a.fps || 30),
      Number(a.duration || 10)
    );
    return { id: item.id, name: item.name };
  });

  reg("project.auto_fix_expressions", function (a) {
    app.project.autoFixExpressions(String(a.oldText), String(a.newText));
    return { replaced: true };
  });

  reg("project.clear", function () {
    app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
    app.newProject();
    return { cleared: true };
  });

  reg("project.get_xmp", function () {
    return { xmp: app.project.xmpPacket };
  });

  reg("project.set_xmp", function (a) {
    app.project.xmpPacket = String(a.xmp || "");
    return { updated: true };
  });

  reg("project.set_default_import_folder", function (a) {
    var f = new Folder(String(a.path));
    if (!f.exists) f.create();
    app.setSavePreferencesOnQuit(true);
    return { path: f.fsName };
  });

  reg("project.set_memory_limits", function (a) {
    app.setMemoryUsageLimits(Number(a.imageCachePercentage || 60), Number(a.maximumMemoryPercentage || 80));
    return { updated: true };
  });

  reg("project.set_multi_frame_rendering", function (a) {
    app.preferences.savePrefAsBool("Concurrent Frame Rendering", "Enable Concurrent Frame Rendering", Boolean(a.enabled !== false));
    app.preferences.saveToDisk();
    return { enabled: Boolean(a.enabled !== false) };
  });

  reg("project.replace_font", function (a) {
    var fromFont = String(a.fromFont);
    var toFont = String(a.toFont);
    var updated = 0;
    for (var i = 1; i <= app.project.numItems; i++) {
      var it = app.project.item(i);
      if (!(it instanceof CompItem)) continue;
      for (var j = 1; j <= it.numLayers; j++) {
        var l = it.layer(j);
        if (l instanceof TextLayer) {
          var prop = l.property("ADBE Text Properties").property("ADBE Text Document");
          var td = prop.value;
          if (td.font === fromFont) {
            td.font = toFont;
            prop.setValue(td);
            updated += 1;
          }
        }
      }
    }
    return { fromFont: fromFont, toFont: toFont, updatedLayers: updated };
  });

  reg("render.get_settings", function (a) {
    var rq = app.project.renderQueue;
    var idx = Number((a && a.index) || rq.numItems);
    var rqi = rq.item(idx);
    return {
      index: idx,
      settings: U.safeVal(rqi.getSettings(GetSettingsFormat.STRING_SETTABLE)),
      omSettings: U.safeVal(rqi.outputModule(1).getSettings(GetSettingsFormat.STRING_SETTABLE))
    };
  });

  reg("render.set_settings", function (a) {
    var rq = app.project.renderQueue;
    var idx = Number(a.index || rq.numItems);
    var rqi = rq.item(idx);
    rqi.setSettings(a.settings || {});
    return { index: idx, updated: true };
  });

  reg("render.set_om_settings", function (a) {
    var rq = app.project.renderQueue;
    var idx = Number(a.index || rq.numItems);
    var om = rq.item(idx).outputModule(Number(a.moduleIndex || 1));
    om.setSettings(a.settings || {});
    return { index: idx, updated: true };
  });

  reg("render.duplicate_item", function (a) {
    var rq = app.project.renderQueue;
    var idx = Number(a.index || rq.numItems);
    var dup = rq.item(idx).duplicate();
    return { index: dup.index, comp: dup.comp.name };
  });

  reg("render.queue_in_ame", function (a) {
    app.project.renderQueue.queueInAME(Boolean(a && a.renderImmediately));
    return { queued: true };
  });

  reg("render.save_template", function (a) {
    var rq = app.project.renderQueue;
    var idx = Number(a.index || rq.numItems);
    var rqi = rq.item(idx);
    if (a.type === "outputModule") {
      rqi.outputModule(1).saveAsTemplate(String(a.name));
    } else {
      rqi.saveAsTemplate(String(a.name));
    }
    return { saved: String(a.name) };
  });

  reg("motion.apply_transition_whip", function (a) {
    var comp = U.findComp(a.comp);
    var cuts = a.cuts || [];
    var layerName = String(a.name || "FX_WHIP_CUTS");
    var adj = comp.layers.addSolid([1, 1, 1], layerName, comp.width, comp.height, 1, comp.duration);
    adj.adjustmentLayer = true;
    var arr = "[" + cuts.join(",") + "]";
    var sharpness = Number(a.sharpness || 220);
    var pre = "var c=" + arr + ";var mc=10;for(var i=0;i<c.length;i++){var dd=Math.abs(time-c[i]);if(dd<mc)mc=dd;}";
    var parade = adj.property("ADBE Effect Parade");
    var tile = parade.addProperty("ADBE Tile");
    tile.property("Output Width").setValue(140);
    tile.property("Output Height").setValue(140);
    tile.property("Mirror Edges").setValue(1);
    var opt = parade.addProperty("ADBE Optics Compensation");
    opt.property("Reverse Lens Distortion").setValue(1);
    opt.property("Field Of View (FOV)").expression = pre + Number(a.fovPeak || 48) + "*Math.exp(-mc*mc*" + sharpness + ");";
    var blur = parade.addProperty("CC Radial Fast Blur");
    blur.property("Center").setValue([comp.width / 2, comp.height / 2]);
    blur.property("Amount").expression = pre + Number(a.blurPeak || 52) + "*Math.exp(-mc*mc*" + (sharpness + 20) + ");";
    return { layer: adj.name, index: adj.index, cutsCount: cuts.length };
  });

  reg("motion.apply_flash_hits", function (a) {
    var comp = U.findComp(a.comp);
    var hits = a.hits || [];
    var col = a.color || [1.0, 0.92, 0.78];
    var peak = Number(a.peakOpacity || 75);
    var decay = Number(a.decaySec || 0.18);
    var solid = comp.layers.addSolid(col, String(a.name || "FX_FLASH_HITS"), comp.width, comp.height, 1, comp.duration);
    solid.blendingMode = BlendingMode.ADD;
    var op = solid.property("ADBE Transform Group").property("ADBE Opacity");
    var ts = [];
    var vs = [];
    for (var i = 0; i < hits.length; i++) {
      var t = Number(hits[i]);
      ts.push(Math.max(0, t - 0.017), t, t + decay);
      vs.push(0, peak, 0);
    }
    if (ts.length > 0) op.setValuesAtTimes(ts, vs);
    else op.setValue(0);
    return { layer: solid.name, index: solid.index, hitsCount: hits.length };
  });

  reg("motion.apply_text_reveal", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var t0 = Number(a.startTime !== undefined ? a.startTime : layer.inPoint);
    var dur = Number(a.duration || 0.42);
    var t1 = t0 + dur;
    var tf = layer.property("ADBE Transform Group");
    var pos = tf.property("ADBE Position");
    var curPos = pos.value;
    var slideY = Number(a.slideY !== undefined ? a.slideY : 48);
    var p0 = curPos.length >= 3 ? [curPos[0], curPos[1] + slideY, curPos[2]] : [curPos[0], curPos[1] + slideY];
    pos.setValuesAtTimes([t0, t1], [p0, curPos]);
    U.applyEasing(pos, 1, { preset: "linear" });
    U.applyEasing(pos, 2, { preset: "pop" });
    var op = tf.property("ADBE Opacity");
    op.setValuesAtTimes([t0, t0 + dur * 0.65], [0, 100]);
    U.applyEasing(op, 2, { preset: "easeOut" });
    if (a.blur !== false) {
      var b = layer.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
      b.name = "RevealBlur";
      var bp = b.property("Blurriness");
      bp.setValuesAtTimes([t0, t1], [Number(a.blurAmount || 24), 0]);
      U.applyEasing(bp, 2, { preset: "easeOut" });
    }
    return { layer: layer.name, startTime: t0, endTime: t1 };
  });

  reg("motion.apply_color_grade", function (a) {
    var comp = U.findComp(a.comp);
    var adj = comp.layers.addSolid([1, 1, 1], String(a.name || "FX_CINEMA_GRADE"), comp.width, comp.height, 1, comp.duration);
    adj.adjustmentLayer = true;
    var parade = adj.property("ADBE Effect Parade");
    if (a.bloom !== false) {
      var glow = parade.addProperty("ADBE Glo2");
      glow.name = "CinemaBloom";
      glow.property("Glow Based On").setValue(1);
      glow.property("Glow Threshold").setValue(Number(a.bloomThreshold || 82));
      glow.property("Glow Radius").setValue(Number(a.bloomRadius || 28));
      glow.property("Glow Intensity").setValue(Number(a.bloomIntensity || 0.32));
    }
    if (a.vignette !== false) {
      try {
        var vig = parade.addProperty("CS Vignette");
        vig.name = "CinemaVignette";
        vig.property("Amount").setValue(Number(a.vignetteAmount || 22));
      } catch (e) {}
    }
    if (a.grain !== false) {
      var noise = parade.addProperty("ADBE Noise2");
      noise.name = "FilmGrain";
      noise.property("Amount of Noise").setValue(Number(a.grainAmount || 2.2));
    }
    return { layer: adj.name, index: adj.index };
  });

  reg("motion.apply_camera_shake", function (a) {
    var comp = U.findComp(a.comp);
    var layer = U.findLayer(comp, a.layer);
    var freq = Number(a.frequency || 2.4);
    var amp = Number(a.amplitude || 18);
    var tf = layer.property("ADBE Transform Group");
    tf.property("ADBE Position").expression = "wiggle(" + freq + "," + amp + ");";
    if (a.rotationAmp) {
      tf.property("ADBE Rotate Z").expression = "wiggle(" + (freq * 0.8) + "," + Number(a.rotationAmp) + ");";
    }
    return { layer: layer.name, frequency: freq, amplitude: amp };
  });

  reg("motion.apply_subtitles", function (a) {
    var comp = U.findComp(a.comp);
    var cues = a.cues || [];
    var font = String(a.font || "SegoeUI-Bold");
    var fontSize = Number(a.fontSize || 64);
    var fill = a.fillColor || [1, 1, 1];
    var stroke = a.strokeColor || [0, 0, 0];
    var strokeW = Number(a.strokeWidth !== undefined ? a.strokeWidth : 6);
    var yPos = Number(a.y !== undefined ? a.y : comp.height * 0.80);
    var created = [];
    for (var i = 0; i < cues.length; i++) {
      var c = cues[i];
      var l = comp.layers.addText(String(c.text || ""));
      l.name = "SUB_" + (i + 1);
      var prop = l.property("ADBE Text Properties").property("ADBE Text Document");
      var td = prop.value;
      td.font = font;
      td.fontSize = fontSize;
      td.applyFill = true;
      td.fillColor = fill.slice(0, 3);
      if (strokeW > 0) {
        td.applyStroke = true;
        td.strokeColor = stroke.slice(0, 3);
        td.strokeWidth = strokeW;
      }
      td.justification = ParagraphJustification.CENTER_JUSTIFY;
      prop.setValue(td);
      var tf = l.property("ADBE Transform Group");
      tf.property("ADBE Position").setValue([comp.width / 2, yPos]);
      var st = Number(c.start);
      var en = Number(c.end);
      l.inPoint = st;
      l.outPoint = en;
      if (a.popIn !== false) {
        var sc = tf.property("ADBE Scale");
        sc.setValuesAtTimes([st, Math.min(en, st + 0.14)], [[82, 82], [100, 100]]);
        U.applyEasing(sc, 2, { preset: "pop" });
      }
      if (a.dropShadow !== false) {
        var ds = l.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow");
        ds.property("Opacity").setValue(85);
        ds.property("Distance").setValue(6);
        ds.property("Softness").setValue(18);
      }
      created.push({ index: l.index, name: l.name, start: st, end: en });
    }
    return { count: created.length, layers: created };
  });
})($.global);
