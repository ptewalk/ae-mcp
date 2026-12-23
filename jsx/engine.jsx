(function (globalObj) {
  function isArr(v) {
    return v instanceof Array || Object.prototype.toString.call(v) === "[object Array]";
  }

  function escapeJsonString(str) {
    var out = '"';
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      var code = s.charCodeAt(i);
      if (ch === '"') out += '\\"';
      else if (ch === "\\") out += "\\\\";
      else if (ch === "\b") out += "\\b";
      else if (ch === "\f") out += "\\f";
      else if (ch === "\n") out += "\\n";
      else if (ch === "\r") out += "\\r";
      else if (ch === "\t") out += "\\t";
      else if (code < 32) {
        var hex = code.toString(16);
        while (hex.length < 4) hex = "0" + hex;
        out += "\\u" + hex;
      } else {
        out += ch;
      }
    }
    return out + '"';
  }

  function jsonStringify(val) {
    if (val === null || val === undefined) return "null";
    var t = typeof val;
    if (t === "boolean") return val ? "true" : "false";
    if (t === "number") return (isNaN(val) || !isFinite(val)) ? "null" : String(val);
    if (t === "string") return escapeJsonString(val);
    if (isArr(val)) {
      var parts = [];
      for (var i = 0; i < val.length; i++) {
        parts.push(jsonStringify(val[i]));
      }
      return "[" + parts.join(",") + "]";
    }
    if (t === "object") {
      var pairs = [];
      for (var k in val) {
        if (val.hasOwnProperty(k) && val[k] !== undefined && typeof val[k] !== "function") {
          pairs.push(escapeJsonString(k) + ":" + jsonStringify(val[k]));
        }
      }
      return "{" + pairs.join(",") + "}";
    }
    return "null";
  }

  function jsonParse(text) {
    var s = String(text);
    var idx = 0;
    var len = s.length;

    function skipWs() {
      while (idx < len) {
        var c = s.charCodeAt(idx);
        if (c === 32 || c === 9 || c === 10 || c === 13) idx++;
        else break;
      }
    }

    function parseValue() {
      skipWs();
      if (idx >= len) throw new Error("Unexpected end of JSON");
      var ch = s.charAt(idx);
      if (ch === "{") return parseObject();
      if (ch === "[") return parseArray();
      if (ch === '"') return parseString();
      if (ch === "t") {
        if (s.substr(idx, 4) === "true") { idx += 4; return true; }
        throw new Error("Invalid token at " + idx);
      }
      if (ch === "f") {
        if (s.substr(idx, 5) === "false") { idx += 5; return false; }
        throw new Error("Invalid token at " + idx);
      }
      if (ch === "n") {
        if (s.substr(idx, 4) === "null") { idx += 4; return null; }
        throw new Error("Invalid token at " + idx);
      }
      return parseNumber();
    }

    function parseString() {
      idx++;
      var res = "";
      while (idx < len) {
        var ch = s.charAt(idx++);
        if (ch === '"') return res;
        if (ch === "\\") {
          if (idx >= len) throw new Error("Unterminated escape");
          var esc = s.charAt(idx++);
          if (esc === '"' || esc === "\\" || esc === "/") res += esc;
          else if (esc === "b") res += "\b";
          else if (esc === "f") res += "\f";
          else if (esc === "n") res += "\n";
          else if (esc === "r") res += "\r";
          else if (esc === "t") res += "\t";
          else if (esc === "u") {
            var hex = s.substr(idx, 4);
            idx += 4;
            res += String.fromCharCode(parseInt(hex, 16));
          } else {
            res += esc;
          }
        } else {
          res += ch;
        }
      }
      throw new Error("Unterminated string");
    }

    function parseNumber() {
      var start = idx;
      if (s.charAt(idx) === "-") idx++;
      while (idx < len && s.charAt(idx) >= "0" && s.charAt(idx) <= "9") idx++;
      if (idx < len && s.charAt(idx) === ".") {
        idx++;
        while (idx < len && s.charAt(idx) >= "0" && s.charAt(idx) <= "9") idx++;
      }
      if (idx < len && (s.charAt(idx) === "e" || s.charAt(idx) === "E")) {
        idx++;
        if (idx < len && (s.charAt(idx) === "+" || s.charAt(idx) === "-")) idx++;
        while (idx < len && s.charAt(idx) >= "0" && s.charAt(idx) <= "9") idx++;
      }
      var num = Number(s.slice(start, idx));
      if (isNaN(num)) throw new Error("Invalid number at " + start);
      return num;
    }

    function parseArray() {
      idx++;
      var arr = [];
      skipWs();
      if (idx < len && s.charAt(idx) === "]") { idx++; return arr; }
      while (idx < len) {
        arr.push(parseValue());
        skipWs();
        var ch = s.charAt(idx);
        if (ch === "]") { idx++; return arr; }
        if (ch !== ",") throw new Error("Expected , or ] at " + idx);
        idx++;
      }
      throw new Error("Unterminated array");
    }

    function parseObject() {
      idx++;
      var obj = {};
      skipWs();
      if (idx < len && s.charAt(idx) === "}") { idx++; return obj; }
      while (idx < len) {
        skipWs();
        if (s.charAt(idx) !== '"') throw new Error("Expected string key at " + idx);
        var key = parseString();
        skipWs();
        if (s.charAt(idx) !== ":") throw new Error("Expected : at " + idx);
        idx++;
        obj[key] = parseValue();
        skipWs();
        var ch = s.charAt(idx);
        if (ch === "}") { idx++; return obj; }
        if (ch !== ",") throw new Error("Expected , or } at " + idx);
        idx++;
      }
      throw new Error("Unterminated object");
    }

    return parseValue();
  }

  function ensureParentFolder(fsPath) {
    var f = new File(fsPath);
    var parent = f.parent;
    if (parent && !parent.exists) {
      parent.create();
    }
    return f;
  }

  function parseYearFromVersion(verStr) {
    var major = parseInt(String(verStr || "").split(".")[0], 10);
    if (isNaN(major)) return 0;
    return major >= 22 ? 2000 + major : 2000 + major + 3;
  }

  function safeVal(v, depth) {
    var d = depth || 0;
    if (v === null || v === undefined) return null;
    var t = typeof v;
    if (t === "number" || t === "string" || t === "boolean") return v;
    if (d > 4) return String(v);
    if (isArr(v)) {
      var out = [];
      for (var i = 0; i < v.length; i++) out.push(safeVal(v[i], d + 1));
      return out;
    }
    try {
      if (v instanceof TextDocument) {
        return {
          text: v.text,
          font: v.font,
          fontSize: v.fontSize,
          fillColor: v.applyFill ? safeVal(v.fillColor, d + 1) : null,
          strokeColor: v.applyStroke ? safeVal(v.strokeColor, d + 1) : null,
          tracking: v.tracking,
          leading: v.leading
        };
      }
    } catch (e) {}
    try {
      if (v instanceof Shape) {
        return {
          vertices: safeVal(v.vertices, d + 1),
          inTangents: safeVal(v.inTangents, d + 1),
          outTangents: safeVal(v.outTangents, d + 1),
          closed: v.closed
        };
      }
    } catch (e) {}
    try {
      if (v instanceof MarkerValue) {
        return {
          comment: v.comment,
          duration: v.duration,
          chapter: v.chapter,
          label: v.label
        };
      }
    } catch (e) {}
    if (t === "object") {
      try {
        var obj = {};
        var count = 0;
        for (var k in v) {
          if (v.hasOwnProperty(k) && typeof v[k] !== "function") {
            obj[k] = safeVal(v[k], d + 1);
            count += 1;
            if (count >= 64) break;
          }
        }
        if (count > 0) return obj;
      } catch (e) {}
    }
    return String(v);
  }

  function snapshotContext() {
    var proj = app.project;
    var filePath = null;
    try {
      if (proj && proj.file) filePath = proj.file.fsName;
    } catch (e) {}
    var activeComp = null;
    try {
      if (proj && proj.activeItem && proj.activeItem instanceof CompItem) {
        var ac = proj.activeItem;
        activeComp = {
          id: ac.id,
          name: ac.name,
          width: ac.width,
          height: ac.height,
          fps: ac.frameRate,
          duration: ac.duration,
          numLayers: ac.numLayers,
          time: ac.time
        };
      }
    } catch (e) {}
    return {
      appVersion: String(app.version || ""),
      year: parseYearFromVersion(app.version),
      buildName: String(app.buildName || ""),
      project: proj ? {
        numItems: proj.numItems,
        dirty: proj.dirty,
        file: filePath,
        bitsPerChannel: proj.bitsPerChannel
      } : null,
      activeComp: activeComp
    };
  }

  function findItem(ref) {
    if (!app.project) throw new Error("No open After Effects project");
    if (ref === null || ref === undefined) return null;
    if (typeof ref === "number") {
      for (var i = 1; i <= app.project.numItems; i++) {
        if (app.project.item(i).id === ref) return app.project.item(i);
      }
      throw new Error("Item ID not found: " + ref);
    }
    var target = String(ref);
    for (var j = 1; j <= app.project.numItems; j++) {
      var it = app.project.item(j);
      if (it.name === target) return it;
    }
    var asNum = parseInt(target, 10);
    if (!isNaN(asNum) && String(asNum) === target) {
      for (var k = 1; k <= app.project.numItems; k++) {
        if (app.project.item(k).id === asNum) return app.project.item(k);
      }
    }
    throw new Error("Project item not found: " + target);
  }

  function findComp(ref) {
    if (!app.project) throw new Error("No open After Effects project");
    if (ref === null || ref === undefined || ref === "" || ref === "active") {
      if (app.project.activeItem && app.project.activeItem instanceof CompItem) {
        return app.project.activeItem;
      }
      throw new Error("No active composition and no comp specified");
    }
    if (typeof ref === "number") {
      for (var i = 1; i <= app.project.numItems; i++) {
        var it = app.project.item(i);
        if (it instanceof CompItem && it.id === ref) return it;
      }
      throw new Error("Composition ID not found: " + ref);
    }
    var target = String(ref);
    for (var j = 1; j <= app.project.numItems; j++) {
      var item = app.project.item(j);
      if (item instanceof CompItem && item.name === target) return item;
    }
    throw new Error("Composition not found: " + target);
  }

  function findLayer(comp, ref) {
    if (ref === null || ref === undefined) throw new Error("Layer reference is required");
    if (typeof ref === "number") {
      if (ref < 1 || ref > comp.numLayers) {
        throw new Error("Layer index out of range: " + ref + " (1.." + comp.numLayers + ")");
      }
      return comp.layer(ref);
    }
    var name = String(ref);
    for (var i = 1; i <= comp.numLayers; i++) {
      if (comp.layer(i).name === name) return comp.layer(i);
    }
    var idx = parseInt(name, 10);
    if (!isNaN(idx) && String(idx) === name && idx >= 1 && idx <= comp.numLayers) {
      return comp.layer(idx);
    }
    throw new Error("Layer not found in '" + comp.name + "': " + name);
  }

  function findChildProp(group, segment) {
    if (typeof segment === "number") {
      return group.property(segment);
    }
    var key = String(segment);
    var direct = null;
    try {
      direct = group.property(key);
    } catch (e) {}
    if (direct) return direct;
    if (group.numProperties) {
      for (var i = 1; i <= group.numProperties; i++) {
        var p = group.property(i);
        if (p && (p.name === key || p.matchName === key)) return p;
      }
    }
    throw new Error("Property '" + key + "' not found under '" + group.name + "'");
  }

  function resolveProperty(layer, path) {
    var segs = isArr(path) ? path : [path];
    var cur = layer;
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (i === 0 && typeof seg === "string") {
        if (seg === "Transform" || seg === "ADBE Transform Group") {
          cur = layer.property("ADBE Transform Group");
          continue;
        }
        if (seg === "Effects" || seg === "ADBE Effect Parade") {
          cur = layer.property("ADBE Effect Parade");
          continue;
        }
        if (seg === "Contents" || seg === "ADBE Root Vectors Group") {
          cur = layer.property("ADBE Root Vectors Group");
          continue;
        }
        if (seg === "Masks" || seg === "ADBE Mask Parade") {
          cur = layer.property("ADBE Mask Parade");
          continue;
        }
        if (seg === "Text" || seg === "ADBE Text Properties") {
          cur = layer.property("ADBE Text Properties");
          continue;
        }
        if (seg === "Audio" || seg === "ADBE Audio Group") {
          cur = layer.property("ADBE Audio Group");
          continue;
        }
        if (segs.length === 1) {
          var tfGroup = layer.property("ADBE Transform Group");
          try {
            var tfProp = findChildProp(tfGroup, seg);
            if (tfProp) return tfProp;
          } catch (e) {}
        }
      }
      cur = findChildProp(cur, seg);
    }
    return cur;
  }

  function adaptValueForProperty(prop, val) {
    if (!isArr(val)) return val;
    var pvt = prop.propertyValueType;
    if (pvt === PropertyValueType.COLOR) {
      if (val.length === 3) return [val[0], val[1], val[2], 1];
      return val;
    }
    if (pvt === PropertyValueType.TwoD || pvt === PropertyValueType.TwoD_SPATIAL) {
      if (val.length >= 2) return [val[0], val[1]];
    }
    if (pvt === PropertyValueType.ThreeD || pvt === PropertyValueType.ThreeD_SPATIAL) {
      if (val.length === 2) {
        var cur = prop.value;
        var z = (isArr(cur) && cur.length >= 3) ? cur[2] : (prop.matchName === "ADBE Scale" ? 100 : 0);
        return [val[0], val[1], z];
      }
    }
    return val;
  }

  function setPropValue(prop, val) {
    var adapted = adaptValueForProperty(prop, val);
    prop.setValue(adapted);
  }

  function propDims(prop) {
    var pvt = prop.propertyValueType;
    if (pvt === PropertyValueType.ThreeD || pvt === PropertyValueType.ThreeD_SPATIAL) return 3;
    if (pvt === PropertyValueType.TwoD || pvt === PropertyValueType.TwoD_SPATIAL) return 2;
    return 1;
  }

  function makeEaseArray(count, speed, influence) {
    var clampedInf = Math.max(0.1, Math.min(100, influence));
    var arr = [];
    for (var i = 0; i < count; i++) {
      arr.push(new KeyframeEase(speed, clampedInf));
    }
    return arr;
  }

  function applyEasing(prop, keyIndex, args) {
    var preset = args.preset ? String(args.preset) : null;
    if (preset === "linear") {
      prop.setInterpolationTypeAtKey(keyIndex, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
      return;
    }
    var inInf = args.inInfluence !== undefined ? Number(args.inInfluence) : 33.33;
    var outInf = args.outInfluence !== undefined ? Number(args.outInfluence) : 33.33;
    var inSpd = args.inSpeed !== undefined ? Number(args.inSpeed) : 0;
    var outSpd = args.outSpeed !== undefined ? Number(args.outSpeed) : 0;

    if (preset === "ease") { inInf = 55; outInf = 55; }
    else if (preset === "easeIn") { inInf = 16; outInf = 78; }
    else if (preset === "easeOut") { inInf = 78; outInf = 16; }
    else if (preset === "pop") { inInf = 88; outInf = 12; }
    else if (preset === "whip") { inInf = 14; outInf = 88; }
    else if (preset === "overshoot") { inInf = 92; outInf = 25; }

    var dims = propDims(prop);
    var spatial = prop.propertyValueType === PropertyValueType.TwoD_SPATIAL ||
                  prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL;
    var easeCount = spatial ? 1 : dims;
    prop.setInterpolationTypeAtKey(keyIndex, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
    prop.setTemporalEaseAtKey(keyIndex, makeEaseArray(easeCount, inSpd, inInf), makeEaseArray(easeCount, outSpd, outInf));
  }

  var BLEND_MAP = {
    normal: BlendingMode.NORMAL,
    dissolve: BlendingMode.DISSOLVE,
    dancing_dissolve: BlendingMode.DANCING_DISSOLVE,
    darken: BlendingMode.DARKEN,
    multiply: BlendingMode.MULTIPLY,
    color_burn: BlendingMode.COLOR_BURN,
    classic_color_burn: BlendingMode.CLASSIC_COLOR_BURN,
    linear_burn: BlendingMode.LINEAR_BURN,
    darker_color: BlendingMode.DARKER_COLOR,
    add: BlendingMode.ADD,
    lighten: BlendingMode.LIGHTEN,
    screen: BlendingMode.SCREEN,
    color_dodge: BlendingMode.COLOR_DODGE,
    classic_color_dodge: BlendingMode.CLASSIC_COLOR_DODGE,
    linear_dodge: BlendingMode.ADD,
    lighter_color: BlendingMode.LIGHTER_COLOR,
    overlay: BlendingMode.OVERLAY,
    soft_light: BlendingMode.SOFT_LIGHT,
    hard_light: BlendingMode.HARD_LIGHT,
    linear_light: BlendingMode.LINEAR_LIGHT,
    vivid_light: BlendingMode.VIVID_LIGHT,
    pin_light: BlendingMode.PIN_LIGHT,
    hard_mix: BlendingMode.HARD_MIX,
    difference: BlendingMode.DIFFERENCE,
    classic_difference: BlendingMode.CLASSIC_DIFFERENCE,
    exclusion: BlendingMode.EXCLUSION,
    subtract: BlendingMode.SUBTRACT,
    divide: BlendingMode.DIVIDE,
    hue: BlendingMode.HUE,
    saturation: BlendingMode.SATURATION,
    color: BlendingMode.COLOR,
    luminosity: BlendingMode.LUMINOSITY,
    stencil_alpha: BlendingMode.STENCIL_ALPHA,
    stencil_luma: BlendingMode.STENCIL_LUMA,
    silhouette_alpha: BlendingMode.SILHOUETTE_ALPHA,
    silhouette_luma: BlendingMode.SILHOUETTE_LUMA,
    alpha_add: BlendingMode.ALPHA_ADD
  };

  var MATTE_MAP = {
    none: TrackMatteType.NO_TRACK_MATTE,
    alpha: TrackMatteType.ALPHA,
    alpha_inverted: TrackMatteType.ALPHA_INVERTED,
    luma: TrackMatteType.LUMA,
    luma_inverted: TrackMatteType.LUMA_INVERTED
  };

  var JUST_MAP = {
    left: ParagraphJustification.LEFT_JUSTIFY,
    right: ParagraphJustification.RIGHT_JUSTIFY,
    center: ParagraphJustification.CENTER_JUSTIFY,
    full_left: ParagraphJustification.FULL_JUSTIFY_LASTLINE_LEFT,
    full_right: ParagraphJustification.FULL_JUSTIFY_LASTLINE_RIGHT,
    full_center: ParagraphJustification.FULL_JUSTIFY_LASTLINE_CENTER,
    full: ParagraphJustification.FULL_JUSTIFY_LASTLINE_FULL
  };

  var MASK_MODE_MAP = {
    none: MaskMode.NONE,
    add: MaskMode.ADD,
    subtract: MaskMode.SUBTRACT,
    intersect: MaskMode.INTERSECT,
    lighten: MaskMode.LIGHTEN,
    darken: MaskMode.DARKEN,
    difference: MaskMode.DIFFERENCE
  };

  function serializePropGroup(group, includeValues, maxDepth, depth) {
    if (depth > maxDepth) return null;
    var props = [];
    var groups = [];
    for (var i = 1; i <= group.numProperties; i++) {
      var p = group.property(i);
      if (!p) continue;
      if (p.propertyType === PropertyType.PROPERTY) {
        var entry = {
          name: p.name,
          matchName: p.matchName,
          numKeys: p.numKeys
        };
        if (includeValues) {
          try {
            if (p.propertyValueType !== PropertyValueType.NO_VALUE && p.propertyValueType !== PropertyValueType.CUSTOM_VALUE) {
              entry.value = safeVal(p.value);
            }
          } catch (e) {}
          if (p.expression && p.expression.length > 0) {
            entry.expression = p.expression;
            entry.expressionEnabled = p.expressionEnabled;
            if (p.expressionError && p.expressionError.length > 0) {
              entry.expressionError = p.expressionError;
            }
          }
          if (p.numKeys > 0 && p.numKeys <= 64) {
            var keys = [];
            for (var k = 1; k <= p.numKeys; k++) {
              keys.push({ time: p.keyTime(k), value: safeVal(p.keyValue(k)) });
            }
            entry.keyframes = keys;
          }
        }
        props.push(entry);
      } else {
        var sub = serializePropGroup(p, includeValues, maxDepth, depth + 1);
        if (sub) groups.push(sub);
      }
    }
    return {
      name: group.name,
      matchName: group.matchName,
      properties: props,
      groups: groups
    };
  }

  function serializeLayer(layer, includeProps) {
    var info = {
      index: layer.index,
      name: layer.name,
      enabled: layer.enabled,
      solo: layer.solo,
      shy: layer.shy,
      locked: layer.locked,
      inPoint: layer.inPoint,
      outPoint: layer.outPoint,
      startTime: layer.startTime,
      stretch: layer.stretch,
      label: layer.label,
      threeDLayer: false,
      adjustmentLayer: false,
      motionBlur: false,
      parentIndex: layer.parent ? layer.parent.index : null,
      parentName: layer.parent ? layer.parent.name : null
    };
    try { info.threeDLayer = Boolean(layer.threeDLayer); } catch (e) {}
    try { info.adjustmentLayer = Boolean(layer.adjustmentLayer); } catch (e) {}
    try { info.motionBlur = Boolean(layer.motionBlur); } catch (e) {}
    try {
      if (layer.source) {
        info.sourceId = layer.source.id;
        info.sourceName = layer.source.name;
      }
    } catch (e) {}
    if (layer instanceof TextLayer) {
      info.type = "TextLayer";
      try {
        var td = layer.property("ADBE Text Properties").property("ADBE Text Document").value;
        info.text = td.text;
        info.font = td.font;
        info.fontSize = td.fontSize;
      } catch (e) {}
    } else if (layer instanceof ShapeLayer) {
      info.type = "ShapeLayer";
    } else if (layer instanceof CameraLayer) {
      info.type = "CameraLayer";
    } else if (layer instanceof LightLayer) {
      info.type = "LightLayer";
    } else if (layer instanceof AVLayer) {
      info.type = "AVLayer";
      info.hasVideo = layer.hasVideo;
      info.hasAudio = layer.hasAudio;
      info.width = layer.width;
      info.height = layer.height;
    } else {
      info.type = "Layer";
    }
    if (includeProps) {
      try { info.transform = serializePropGroup(layer.property("ADBE Transform Group"), true, 2, 0); } catch (e) {}
      try { info.effects = serializePropGroup(layer.property("ADBE Effect Parade"), true, 3, 0); } catch (e) {}
      try { info.masks = serializePropGroup(layer.property("ADBE Mask Parade"), true, 2, 0); } catch (e) {}
    }
    return info;
  }

  function applyLayerProps(layer, props) {
    if (props.threeDLayer !== undefined) layer.threeDLayer = Boolean(props.threeDLayer);
    if (props.startTime !== undefined) layer.startTime = Number(props.startTime);
    if (props.stretch !== undefined) layer.stretch = Number(props.stretch);
    if (props.inPoint !== undefined) layer.inPoint = Number(props.inPoint);
    if (props.outPoint !== undefined) layer.outPoint = Number(props.outPoint);
    if (props.motionBlur !== undefined) layer.motionBlur = Boolean(props.motionBlur);
    if (props.adjustmentLayer !== undefined) layer.adjustmentLayer = Boolean(props.adjustmentLayer);
    if (props.enabled !== undefined) layer.enabled = Boolean(props.enabled);
    if (props.shy !== undefined) layer.shy = Boolean(props.shy);
    if (props.locked !== undefined) layer.locked = Boolean(props.locked);
    if (props.solo !== undefined) layer.solo = Boolean(props.solo);
    if (props.collapseTransformation !== undefined) layer.collapseTransformation = Boolean(props.collapseTransformation);
    if (props.guideLayer !== undefined) layer.guideLayer = Boolean(props.guideLayer);
    if (props.name !== undefined) layer.name = String(props.name);
    if (props.label !== undefined) layer.label = Number(props.label);
    if (props.comment !== undefined) layer.comment = String(props.comment);
    if (props.audioEnabled !== undefined) layer.audioEnabled = Boolean(props.audioEnabled);
  }

  function auditGroupExpressions(compName, layerName, group, pathParts, outList) {
    for (var i = 1; i <= group.numProperties; i++) {
      var p = group.property(i);
      if (!p) continue;
      var nextPath = pathParts.concat([p.name]);
      if (p.propertyType === PropertyType.PROPERTY) {
        if (p.canSetExpression && p.expression && p.expression.length > 0) {
          outList.push({
            comp: compName,
            layer: layerName,
            property: nextPath,
            enabled: p.expressionEnabled,
            error: p.expressionError || "",
            expression: p.expression
          });
        }
      } else {
        auditGroupExpressions(compName, layerName, p, nextPath, outList);
      }
    }
  }

  function toggleGroupExpressions(group, enableFlag, counter) {
    for (var i = 1; i <= group.numProperties; i++) {
      var p = group.property(i);
      if (!p) continue;
      if (p.propertyType === PropertyType.PROPERTY) {
        if (p.canSetExpression && p.expression && p.expression.length > 0) {
          p.expressionEnabled = enableFlag;
          counter.count += 1;
        }
      } else {
        toggleGroupExpressions(p, enableFlag, counter);
      }
    }
  }

  function getShapeTargetGroup(layer, groupIndex, groupName) {
    var root = layer.property("ADBE Root Vectors Group");
    if (groupName) {
      var gByName = findChildProp(root, groupName);
      return gByName.property("ADBE Vectors Group");
    }
    if (groupIndex !== undefined && groupIndex !== null) {
      var gByIdx = root.property(Number(groupIndex));
      return gByIdx.property("ADBE Vectors Group");
    }
    return root;
  }

  var HANDLERS = {};

  HANDLERS["project.new"] = function (a) {
    if (app.project) {
      app.project.close(a.save ? CloseOptions.SAVE_CHANGES : CloseOptions.DO_NOT_SAVE_CHANGES);
    }
    app.newProject();
    return { created: true };
  };

  HANDLERS["project.open"] = function (a) {
    var f = new File(String(a.path));
    if (!f.exists) throw new Error("Project file not found: " + f.fsName);
    app.open(f);
    return { opened: f.fsName };
  };

  HANDLERS["project.save"] = function (a) {
    if (!app.project) throw new Error("No open project");
    if (a && a.path) {
      var f = ensureParentFolder(String(a.path));
      app.project.save(f);
      return { saved: f.fsName };
    }
    app.project.save();
    return { saved: app.project.file ? app.project.file.fsName : null };
  };

  HANDLERS["project.info"] = function () {
    var proj = app.project;
    if (!proj) return { items: [], numItems: 0, file: null };
    var items = [];
    for (var i = 1; i <= proj.numItems; i++) {
      var it = proj.item(i);
      var row = {
        id: it.id,
        name: it.name,
        parentFolderId: it.parentFolder ? it.parentFolder.id : 0,
        parentFolderName: it.parentFolder ? it.parentFolder.name : "Root",
        label: it.label,
        comment: it.comment
      };
      if (it instanceof CompItem) {
        row.type = "CompItem";
        row.width = it.width;
        row.height = it.height;
        row.fps = it.frameRate;
        row.duration = it.duration;
        row.numLayers = it.numLayers;
      } else if (it instanceof FolderItem) {
        row.type = "FolderItem";
        row.numItems = it.numItems;
      } else if (it instanceof FootageItem) {
        row.type = "FootageItem";
        row.width = it.width;
        row.height = it.height;
        row.duration = it.duration;
        row.footageMissing = it.footageMissing;
        try {
          row.file = it.file ? it.file.fsName : null;
        } catch (e) {
          row.file = null;
        }
      } else {
        row.type = "Item";
      }
      items.push(row);
    }
    return {
      file: proj.file ? proj.file.fsName : null,
      dirty: proj.dirty,
      bitsPerChannel: proj.bitsPerChannel,
      numItems: proj.numItems,
      items: items
    };
  };

  HANDLERS["project.import_file"] = function (a) {
    var f = new File(String(a.path));
    if (!f.exists) throw new Error("Media file not found: " + f.fsName);
    var opts = new ImportOptions(f);
    if (a.sequence) opts.sequence = true;
    var imported = app.project.importFile(opts);
    if (a.name) imported.name = String(a.name);
    if (a.folder) {
      var fld = findItem(a.folder);
      if (fld instanceof FolderItem) imported.parentFolder = fld;
    }
    return { id: imported.id, name: imported.name, width: imported.width, height: imported.height, duration: imported.duration };
  };

  HANDLERS["project.delete_item"] = function (a) {
    var it = findItem(a.item);
    var name = it.name;
    it.remove();
    return { deleted: name };
  };

  HANDLERS["project.purge"] = function (a) {
    var target = String((a && a.target) || "all").toLowerCase();
    var pt = PurgeTarget.ALL_CACHES;
    if (target === "undo") pt = PurgeTarget.UNDO_CACHES;
    else if (target === "image") pt = PurgeTarget.IMAGE_CACHES;
    else if (target === "snapshot") pt = PurgeTarget.SNAPSHOT_CACHES;
    app.purge(pt);
    return { purged: target, memoryInUse: app.memoryInUse };
  };

  HANDLERS["project.reduce"] = function (a) {
    var keep = [];
    if (isArr(a.items)) {
      for (var i = 0; i < a.items.length; i++) keep.push(findItem(a.items[i]));
    }
    var removed = app.project.reduceProject(keep);
    return { removedCount: removed };
  };

  HANDLERS["project.remove_unused_footage"] = function () {
    return { removedCount: app.project.removeUnusedFootage() };
  };

  HANDLERS["project.consolidate_footage"] = function () {
    return { consolidatedCount: app.project.consolidateFootage() };
  };

  HANDLERS["project.undo"] = function () {
    app.executeCommand(16);
    return { undone: true };
  };

  HANDLERS["project.get_settings"] = function () {
    var p = app.project;
    return {
      bitsPerChannel: p.bitsPerChannel,
      workingSpace: p.workingSpace,
      linearizeWorkingSpace: p.linearizeWorkingSpace,
      expressionEngine: p.expressionEngine
    };
  };

  HANDLERS["project.set_settings"] = function (a) {
    var p = app.project;
    if (a.bitsPerChannel !== undefined) p.bitsPerChannel = Number(a.bitsPerChannel);
    if (a.workingSpace !== undefined) p.workingSpace = String(a.workingSpace);
    if (a.linearizeWorkingSpace !== undefined) p.linearizeWorkingSpace = Boolean(a.linearizeWorkingSpace);
    if (a.expressionEngine !== undefined) p.expressionEngine = String(a.expressionEngine);
    return HANDLERS["project.get_settings"]();
  };

  HANDLERS["project.find_layers"] = function (a) {
    var query = String(a.query || "").toLowerCase();
    var matches = [];
    for (var i = 1; i <= app.project.numItems; i++) {
      var it = app.project.item(i);
      if (!(it instanceof CompItem)) continue;
      for (var j = 1; j <= it.numLayers; j++) {
        var l = it.layer(j);
        if (!query || l.name.toLowerCase().indexOf(query) !== -1) {
          matches.push({ comp: it.name, compId: it.id, index: l.index, name: l.name });
        }
      }
    }
    return { count: matches.length, layers: matches };
  };

  HANDLERS["project.list_effects"] = function (a) {
    var q = a && a.query ? String(a.query).toLowerCase() : "";
    var out = [];
    var fx = app.effects;
    for (var i = 0; i < fx.length; i++) {
      var e = fx[i];
      if (!q || e.displayName.toLowerCase().indexOf(q) !== -1 || e.matchName.toLowerCase().indexOf(q) !== -1) {
        out.push({ displayName: e.displayName, matchName: e.matchName, category: e.category });
      }
    }
    return { count: out.length, effects: out };
  };

  HANDLERS["folder.create"] = function (a) {
    var parent = a.parent ? findItem(a.parent) : app.project.rootFolder;
    var fld = app.project.items.addFolder(String(a.name));
    if (parent instanceof FolderItem) fld.parentFolder = parent;
    return { id: fld.id, name: fld.name };
  };

  HANDLERS["item.move_to_folder"] = function (a) {
    var it = findItem(a.item);
    var fld = a.folder === "Root" ? app.project.rootFolder : findItem(a.folder);
    if (!(fld instanceof FolderItem)) throw new Error("Target is not a folder");
    it.parentFolder = fld;
    return { item: it.name, folder: fld.name };
  };

  HANDLERS["item.set_props"] = function (a) {
    var it = findItem(a.item);
    if (a.name !== undefined) it.name = String(a.name);
    if (a.label !== undefined) it.label = Number(a.label);
    if (a.comment !== undefined) it.comment = String(a.comment);
    return { id: it.id, name: it.name, label: it.label };
  };

  HANDLERS["item.list"] = function () {
    return HANDLERS["project.info"]().items;
  };

  HANDLERS["item.usages"] = function (a) {
    var it = findItem(a.item);
    var used = [];
    if (it.usedIn) {
      for (var i = 0; i < it.usedIn.length; i++) {
        used.push({ id: it.usedIn[i].id, name: it.usedIn[i].name });
      }
    }
    return { item: it.name, usedIn: used };
  };

  HANDLERS["footage.replace"] = function (a) {
    var it = findItem(a.item);
    if (!(it instanceof FootageItem)) throw new Error("Item is not footage: " + it.name);
    var f = new File(String(a.path));
    if (!f.exists) throw new Error("Replacement file not found: " + f.fsName);
    it.replace(f);
    return { id: it.id, name: it.name, file: it.file ? it.file.fsName : f.fsName };
  };

  HANDLERS["footage.reload"] = function (a) {
    var it = findItem(a.item);
    if (!(it instanceof FootageItem)) throw new Error("Item is not footage");
    it.mainSource.reload();
    return { reloaded: it.name };
  };

  HANDLERS["footage.interpret"] = function (a) {
    var it = findItem(a.item);
    if (!(it instanceof FootageItem)) throw new Error("Item is not footage");
    var src = it.mainSource;
    if (a.conformFrameRate !== undefined) src.conformFrameRate = Number(a.conformFrameRate);
    if (a.loop !== undefined) src.loop = Number(a.loop);
    if (a.alphaMode !== undefined) {
      var m = String(a.alphaMode).toLowerCase();
      if (m === "straight") src.alphaMode = AlphaMode.STRAIGHT;
      else if (m === "premultiplied") src.alphaMode = AlphaMode.PREMULTIPLIED;
      else if (m === "ignore") src.alphaMode = AlphaMode.IGNORE;
    }
    return { item: it.name, conformFrameRate: src.conformFrameRate, loop: src.loop };
  };

  HANDLERS["footage.list_missing"] = function () {
    var missing = [];
    for (var i = 1; i <= app.project.numItems; i++) {
      var it = app.project.item(i);
      if (it instanceof FootageItem && it.footageMissing) {
        missing.push({ id: it.id, name: it.name, file: it.file ? it.file.fsName : null });
      }
    }
    return { count: missing.length, missing: missing };
  };

  HANDLERS["footage.replace_with_solid"] = function (a) {
    var it = findItem(a.item);
    if (!(it instanceof FootageItem)) throw new Error("Item is not footage");
    var color = a.color || [0, 0, 0];
    it.replaceWithSolid(color, String(a.name || it.name), Number(a.width || 1920), Number(a.height || 1080), Number(a.pixelAspect || 1));
    return { id: it.id, name: it.name };
  };

  HANDLERS["footage.set_proxy"] = function (a) {
    var it = findItem(a.item);
    var f = new File(String(a.path));
    if (!f.exists) throw new Error("Proxy file not found: " + f.fsName);
    it.setProxy(f);
    return { item: it.name, proxy: f.fsName };
  };

  HANDLERS["comp.create"] = function (a) {
    var w = Number(a.width || 1920);
    var h = Number(a.height || 1080);
    var par = Number(a.pixelAspect || 1);
    var dur = Number(a.duration || 10);
    var fps = Number(a.fps || 30);
    var comp = app.project.items.addComp(String(a.name || "Comp 1"), w, h, par, dur, fps);
    if (a.bgColor) comp.bgColor = a.bgColor;
    if (a.folder) {
      var fld = findItem(a.folder);
      if (fld instanceof FolderItem) comp.parentFolder = fld;
    }
    return { id: comp.id, name: comp.name, width: comp.width, height: comp.height, fps: comp.frameRate, duration: comp.duration };
  };

  HANDLERS["comp.info"] = function (a) {
    var comp = findComp(a && a.comp);
    var layers = [];
    for (var i = 1; i <= comp.numLayers; i++) {
      layers.push(serializeLayer(comp.layer(i), false));
    }
    return {
      id: comp.id,
      name: comp.name,
      width: comp.width,
      height: comp.height,
      fps: comp.frameRate,
      duration: comp.duration,
      workAreaStart: comp.workAreaStart,
      workAreaDuration: comp.workAreaDuration,
      bgColor: safeVal(comp.bgColor),
      motionBlur: comp.motionBlur,
      shutterAngle: comp.shutterAngle,
      renderer: comp.renderer,
      time: comp.time,
      numLayers: comp.numLayers,
      layers: layers
    };
  };

  HANDLERS["comp.duplicate"] = function (a) {
    var comp = findComp(a.comp);
    var dup = comp.duplicate();
    if (a.newName) dup.name = String(a.newName);
    return { id: dup.id, name: dup.name };
  };

  HANDLERS["comp.delete"] = function (a) {
    var comp = findComp(a.comp);
    var name = comp.name;
    comp.remove();
    return { deleted: name };
  };

  HANDLERS["comp.precompose"] = function (a) {
    var comp = findComp(a.comp);
    var indices = [];
    for (var i = 0; i < a.layers.length; i++) {
      indices.push(findLayer(comp, a.layers[i]).index);
    }
    var pre = comp.layers.precompose(indices, String(a.name || "Pre-comp"), a.moveAllAttributes !== false);
    return { id: pre.id, name: pre.name };
  };

  HANDLERS["comp.set_props"] = function (a) {
    var comp = findComp(a.comp);
    var p = a.props || a;
    if (p.name !== undefined) comp.name = String(p.name);
    if (p.width !== undefined) comp.width = Number(p.width);
    if (p.height !== undefined) comp.height = Number(p.height);
    if (p.duration !== undefined) comp.duration = Number(p.duration);
    if (p.fps !== undefined) comp.frameRate = Number(p.fps);
    if (p.bgColor !== undefined) comp.bgColor = p.bgColor;
    if (p.motionBlur !== undefined) comp.motionBlur = Boolean(p.motionBlur);
    if (p.shutterAngle !== undefined) comp.shutterAngle = Number(p.shutterAngle);
    if (p.shutterPhase !== undefined) comp.shutterPhase = Number(p.shutterPhase);
    if (p.frameBlending !== undefined) comp.frameBlending = Boolean(p.frameBlending);
    if (p.hideShyLayers !== undefined) comp.hideShyLayers = Boolean(p.hideShyLayers);
    return { id: comp.id, name: comp.name, width: comp.width, height: comp.height, fps: comp.frameRate, duration: comp.duration };
  };

  HANDLERS["comp.set_work_area"] = function (a) {
    var comp = findComp(a.comp);
    comp.workAreaStart = Number(a.start);
    comp.workAreaDuration = Number(a.duration);
    return { workAreaStart: comp.workAreaStart, workAreaDuration: comp.workAreaDuration };
  };

  HANDLERS["comp.set_renderer"] = function (a) {
    var comp = findComp(a.comp);
    comp.renderer = String(a.renderer);
    return { renderer: comp.renderer };
  };

  HANDLERS["comp.list_renderers"] = function (a) {
    var comp = findComp(a && a.comp);
    return { active: comp.renderer, renderers: comp.renderers };
  };

  HANDLERS["comp.add_guide"] = function (a) {
    var comp = findComp(a.comp);
    var orient = String(a.orientation || "horizontal").toLowerCase() === "vertical" ? 1 : 0;
    var idx = comp.addGuide(orient, Number(a.position));
    return { index: idx };
  };

  HANDLERS["comp.remove_guide"] = function (a) {
    var comp = findComp(a.comp);
    comp.removeGuide(Number(a.index));
    return { removed: Number(a.index) };
  };

  HANDLERS["comp.list_guides"] = function (a) {
    var comp = findComp(a && a.comp);
    return { guides: comp.guides };
  };

  HANDLERS["layer.create_solid"] = function (a) {
    var comp = findComp(a.comp);
    var color = a.color || [0, 0, 0];
    var w = Number(a.width || comp.width);
    var h = Number(a.height || comp.height);
    var dur = Number(a.duration || comp.duration);
    var layer = comp.layers.addSolid(color, String(a.name || "Solid"), w, h, 1, dur);
    if (a.adjustmentLayer) layer.adjustmentLayer = true;
    if (a.props) applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.create_shape"] = function (a) {
    var comp = findComp(a.comp);
    var layer = comp.layers.addShape();
    if (a.name) layer.name = String(a.name);
    if (a.props) applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.create_text"] = function (a) {
    var comp = findComp(a.comp);
    var layer = a.boxSize
      ? comp.layers.addBoxText(a.boxSize, String(a.text || ""))
      : comp.layers.addText(String(a.text || ""));
    if (a.name) layer.name = String(a.name);
    if (a.props) applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.create_null"] = function (a) {
    var comp = findComp(a.comp);
    var layer = comp.layers.addNull(Number(a.duration || comp.duration));
    if (a.name) layer.name = String(a.name);
    if (a.threeDLayer) layer.threeDLayer = true;
    if (a.props) applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.create_footage"] = function (a) {
    var comp = findComp(a.comp);
    var src = findItem(a.sourceItemId !== undefined ? a.sourceItemId : a.source);
    var layer = comp.layers.add(src);
    if (a.name) layer.name = String(a.name);
    if (a.props) applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.create_camera"] = function (a) {
    var comp = findComp(a.comp);
    var center = a.centerPoint || [comp.width / 2, comp.height / 2];
    var layer = comp.layers.addCamera(String(a.name || "Camera"), center);
    if (a.props) applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.create_light"] = function (a) {
    var comp = findComp(a.comp);
    var center = a.centerPoint || [comp.width / 2, comp.height / 2];
    var layer = comp.layers.addLight(String(a.name || "Light"), center);
    if (a.lightType) {
      var lt = String(a.lightType).toLowerCase();
      if (lt === "parallel") layer.lightType = LightType.PARALLEL;
      else if (lt === "spot") layer.lightType = LightType.SPOT;
      else if (lt === "point") layer.lightType = LightType.POINT;
      else if (lt === "ambient") layer.lightType = LightType.AMBIENT;
    }
    if (a.props) applyLayerProps(layer, a.props);
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.delete"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var name = layer.name;
    layer.remove();
    return { deleted: name };
  };

  HANDLERS["layer.duplicate"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var dup = layer.duplicate();
    if (a.newName) dup.name = String(a.newName);
    return { index: dup.index, name: dup.name };
  };

  HANDLERS["layer.move"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    if (a.toBeginning) layer.moveToBeginning();
    else if (a.toEnd) layer.moveToEnd();
    else if (a.before !== undefined) layer.moveBefore(findLayer(comp, a.before));
    else if (a.after !== undefined) layer.moveAfter(findLayer(comp, a.after));
    return { index: layer.index, name: layer.name };
  };

  HANDLERS["layer.set_parent"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    layer.parent = (a.parent === null || a.parent === undefined || a.parent === "") ? null : findLayer(comp, a.parent);
    return { layer: layer.name, parent: layer.parent ? layer.parent.name : null };
  };

  HANDLERS["layer.set_props"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    applyLayerProps(layer, a.props || a);
    return { index: layer.index, name: layer.name, inPoint: layer.inPoint, outPoint: layer.outPoint, startTime: layer.startTime };
  };

  HANDLERS["layer.set_enabled"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    layer.enabled = Boolean(a.enabled);
    return { layer: layer.name, enabled: layer.enabled };
  };

  HANDLERS["layer.set_blend_mode"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var key = String(a.mode || "normal").toLowerCase().replace(/\s+/g, "_");
    var mode = BLEND_MAP[key];
    if (mode === undefined) throw new Error("Unknown blend mode: " + a.mode);
    layer.blendingMode = mode;
    return { layer: layer.name, mode: key };
  };

  HANDLERS["layer.set_track_matte"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var mKey = String(a.matteType || "alpha").toLowerCase();
    var mType = MATTE_MAP[mKey];
    if (mType === undefined) throw new Error("Unknown track matte type: " + a.matteType);
    if (mType === TrackMatteType.NO_TRACK_MATTE) {
      if (typeof layer.removeTrackMatte === "function") layer.removeTrackMatte();
      else layer.trackMatteType = TrackMatteType.NO_TRACK_MATTE;
      return { layer: layer.name, matteType: "none" };
    }
    var matteLayer = a.matteLayer !== undefined ? findLayer(comp, a.matteLayer) : null;
    if (matteLayer && typeof layer.setTrackMatte === "function") {
      layer.setTrackMatte(matteLayer, mType);
    } else {
      if (matteLayer) matteLayer.moveBefore(layer);
      layer.trackMatteType = mType;
    }
    return { layer: layer.name, matteLayer: matteLayer ? matteLayer.name : null, matteType: mKey };
  };

  HANDLERS["layer.replace_source"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var src = findItem(a.source);
    layer.replaceSource(src, a.fixExpressions !== false);
    return { layer: layer.name, source: src.name };
  };

  HANDLERS["layer.split"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var t = Number(a.time);
    var origOut = layer.outPoint;
    var dup = layer.duplicate();
    layer.outPoint = t;
    dup.inPoint = t;
    dup.outPoint = origOut;
    if (a.newName) dup.name = String(a.newName);
    return { first: { index: layer.index, name: layer.name }, second: { index: dup.index, name: dup.name } };
  };

  HANDLERS["layer.bounds"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var t = a.time !== undefined ? Number(a.time) : comp.time;
    var r = layer.sourceRectAtTime(t, Boolean(a.extents));
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };

  HANDLERS["layer.info"] = function (a) {
    var comp = findComp(a && a.comp);
    var includeProps = Boolean(a && a.includeProperties);
    if (!a || a.layer === "all" || a.layerIndex === "all") {
      var list = [];
      for (var i = 1; i <= comp.numLayers; i++) {
        list.push(serializeLayer(comp.layer(i), includeProps));
      }
      return { comp: comp.name, count: list.length, layers: list };
    }
    var ref = a.layer !== undefined ? a.layer : a.layerIndex;
    return serializeLayer(findLayer(comp, ref), includeProps);
  };

  HANDLERS["layer.apply_preset"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var f = new File(String(a.path));
    if (!f.exists) throw new Error("Preset file not found: " + f.fsName);
    layer.applyPreset(f);
    return { layer: layer.name, preset: f.fsName };
  };

  HANDLERS["transform.set"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tf = layer.property("ADBE Transform Group");
    var pairs = [
      ["anchorPoint", "ADBE Anchor Point"],
      ["position", "ADBE Position"],
      ["scale", "ADBE Scale"],
      ["rotation", "ADBE Rotate Z"],
      ["zRotation", "ADBE Rotate Z"],
      ["xRotation", "ADBE Rotate X"],
      ["yRotation", "ADBE Rotate Y"],
      ["orientation", "ADBE Orientation"],
      ["opacity", "ADBE Opacity"]
    ];
    for (var i = 0; i < pairs.length; i++) {
      var k = pairs[i][0];
      if (a[k] !== undefined) {
        setPropValue(tf.property(pairs[i][1]), a[k]);
      }
    }
    return { layer: layer.name };
  };

  HANDLERS["property.get"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    var val = a.time !== undefined ? prop.valueAtTime(Number(a.time), Boolean(a.preExpression)) : prop.value;
    return {
      name: prop.name,
      matchName: prop.matchName,
      value: safeVal(val),
      numKeys: prop.numKeys,
      expression: prop.expression || "",
      expressionEnabled: Boolean(prop.expressionEnabled)
    };
  };

  HANDLERS["property.set"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    setPropValue(prop, a.value);
    return { property: prop.name, value: safeVal(prop.value) };
  };

  HANDLERS["property.list"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var target = a.group ? resolveProperty(layer, a.group) : layer;
    return serializePropGroup(target, Boolean(a.includeValues), Number(a.maxDepth || 3), 0);
  };

  HANDLERS["property.separate_dimensions"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property || ["Transform", "Position"]);
    prop.dimensionsSeparated = a.separate !== false;
    return { property: prop.name, separated: prop.dimensionsSeparated };
  };

  HANDLERS["keyframe.add"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    var t = Number(a.time);
    prop.setValueAtTime(t, adaptValueForProperty(prop, a.value));
    var idx = prop.nearestKeyIndex(t);
    if (a.preset || a.inInfluence !== undefined || a.outInfluence !== undefined) {
      applyEasing(prop, idx, a);
    }
    return { keyIndex: idx, time: t };
  };

  HANDLERS["keyframe.remove"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    if (a.keyIndex !== undefined) {
      prop.removeKey(Number(a.keyIndex));
    } else if (a.time !== undefined) {
      prop.removeKey(prop.nearestKeyIndex(Number(a.time)));
    }
    return { numKeys: prop.numKeys };
  };

  HANDLERS["keyframe.clear"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    while (prop.numKeys > 0) {
      prop.removeKey(prop.numKeys);
    }
    return { cleared: true };
  };

  HANDLERS["keyframe.set_batch"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    if (a.clear) {
      while (prop.numKeys > 0) prop.removeKey(prop.numKeys);
    }
    var times = a.times;
    var vals = a.values;
    if (!isArr(times) || !isArr(vals) || times.length !== vals.length) {
      throw new Error("times and values arrays must have identical length");
    }
    var adapted = [];
    for (var i = 0; i < vals.length; i++) {
      adapted.push(adaptValueForProperty(prop, vals[i]));
    }
    prop.setValuesAtTimes(times, adapted);
    if (a.eases && isArr(a.eases)) {
      for (var j = 0; j < a.eases.length && j < times.length; j++) {
        var ez = a.eases[j];
        if (!ez) continue;
        var ki = prop.nearestKeyIndex(times[j]);
        if (typeof ez === "string") applyEasing(prop, ki, { preset: ez });
        else applyEasing(prop, ki, ez);
      }
    }
    return { numKeys: prop.numKeys };
  };

  HANDLERS["keyframe.set_easing"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    var ki = a.keyIndex !== undefined ? Number(a.keyIndex) : prop.nearestKeyIndex(Number(a.time));
    applyEasing(prop, ki, a);
    return { keyIndex: ki };
  };

  HANDLERS["keyframe.set_interpolation"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    var ki = a.keyIndex !== undefined ? Number(a.keyIndex) : prop.nearestKeyIndex(Number(a.time));
    var map = { linear: KeyframeInterpolationType.LINEAR, bezier: KeyframeInterpolationType.BEZIER, hold: KeyframeInterpolationType.HOLD };
    var inT = map[String(a.inType || "bezier").toLowerCase()] || KeyframeInterpolationType.BEZIER;
    var outT = map[String(a.outType || a.inType || "bezier").toLowerCase()] || KeyframeInterpolationType.BEZIER;
    prop.setInterpolationTypeAtKey(ki, inT, outT);
    return { keyIndex: ki };
  };

  HANDLERS["keyframe.set_spatial"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    var ki = a.keyIndex !== undefined ? Number(a.keyIndex) : prop.nearestKeyIndex(Number(a.time));
    if (a.autoBezier !== undefined) prop.setSpatialAutoBezierAtKey(ki, Boolean(a.autoBezier));
    if (a.continuous !== undefined) prop.setSpatialContinuousAtKey(ki, Boolean(a.continuous));
    if (a.inTangent && a.outTangent) prop.setSpatialTangentsAtKey(ki, a.inTangent, a.outTangent);
    return { keyIndex: ki };
  };

  HANDLERS["keyframe.shift"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    var delta = Number(a.delta);
    var n = prop.numKeys;
    var ts = [];
    var vs = [];
    for (var i = 1; i <= n; i++) {
      ts.push(prop.keyTime(i) + delta);
      vs.push(prop.keyValue(i));
    }
    while (prop.numKeys > 0) prop.removeKey(prop.numKeys);
    if (ts.length > 0) prop.setValuesAtTimes(ts, vs);
    return { shifted: ts.length };
  };

  HANDLERS["expression.set"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    prop.expression = String(a.expression);
    if (a.enabled !== undefined) prop.expressionEnabled = Boolean(a.enabled);
    return { property: prop.name, enabled: prop.expressionEnabled, error: prop.expressionError || "" };
  };

  HANDLERS["expression.remove"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = resolveProperty(layer, a.property);
    prop.expression = "";
    return { property: prop.name, removed: true };
  };

  HANDLERS["expression.disable_all"] = function (a) {
    var comp = findComp(a && a.comp);
    var c = { count: 0 };
    for (var i = 1; i <= comp.numLayers; i++) toggleGroupExpressions(comp.layer(i), false, c);
    return { disabled: c.count };
  };

  HANDLERS["expression.restore_all"] = function (a) {
    var comp = findComp(a && a.comp);
    var c = { count: 0 };
    for (var i = 1; i <= comp.numLayers; i++) toggleGroupExpressions(comp.layer(i), true, c);
    return { restored: c.count };
  };

  HANDLERS["expression.audit"] = function (a) {
    var comps = [];
    if (a && a.comp) {
      comps.push(findComp(a.comp));
    } else {
      for (var i = 1; i <= app.project.numItems; i++) {
        if (app.project.item(i) instanceof CompItem) comps.push(app.project.item(i));
      }
    }
    var allExpr = [];
    var broken = [];
    for (var ci = 0; ci < comps.length; ci++) {
      var comp = comps[ci];
      var origTime = comp.time;
      var sampleTimes = (a && isArr(a.times) && a.times.length > 0)
        ? a.times
        : [0, comp.duration * 0.5, Math.max(0, comp.duration - 0.05)];
      var list = [];
      for (var li = 1; li <= comp.numLayers; li++) {
        auditGroupExpressions(comp.name, comp.layer(li).name, comp.layer(li), [], list);
      }
      for (var ti = 0; ti < sampleTimes.length; ti++) {
        comp.time = Number(sampleTimes[ti]);
        for (var ei = 0; ei < list.length; ei++) {
          var rec = list[ei];
          if (!rec.error) {
            try {
              var pr = resolveProperty(findLayer(comp, rec.layer), rec.property);
              if (pr.expressionError && pr.expressionError.length > 0) {
                rec.error = pr.expressionError;
                rec.errorAtTime = sampleTimes[ti];
              }
            } catch (e) {}
          }
        }
      }
      comp.time = origTime;
      for (var k = 0; k < list.length; k++) {
        allExpr.push(list[k]);
        if (list[k].error && list[k].error.length > 0) broken.push(list[k]);
      }
    }
    return { totalExpressions: allExpr.length, brokenCount: broken.length, broken: broken, expressions: allExpr };
  };

  HANDLERS["effect.add"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var parade = layer.property("ADBE Effect Parade");
    var fx = parade.addProperty(String(a.matchName));
    if (a.name) fx.name = String(a.name);
    if (a.props) {
      for (var k in a.props) {
        if (a.props.hasOwnProperty(k)) {
          setPropValue(findChildProp(fx, k), a.props[k]);
        }
      }
    }
    return { index: fx.propertyIndex, name: fx.name, matchName: fx.matchName };
  };

  HANDLERS["effect.remove"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var fx = findChildProp(layer.property("ADBE Effect Parade"), a.effect);
    var name = fx.name;
    fx.remove();
    return { removed: name };
  };

  HANDLERS["effect.list_on_layer"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var parade = layer.property("ADBE Effect Parade");
    var out = [];
    for (var i = 1; i <= parade.numProperties; i++) {
      var fx = parade.property(i);
      out.push({ index: i, name: fx.name, matchName: fx.matchName, enabled: fx.enabled });
    }
    return { count: out.length, effects: out };
  };

  HANDLERS["effect.set_property"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var fx = findChildProp(layer.property("ADBE Effect Parade"), a.effect);
    var p = findChildProp(fx, a.property);
    setPropValue(p, a.value);
    return { effect: fx.name, property: p.name, value: safeVal(p.value) };
  };

  HANDLERS["effect.set_properties"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var fx = findChildProp(layer.property("ADBE Effect Parade"), a.effect);
    var updated = [];
    for (var k in a.props) {
      if (a.props.hasOwnProperty(k)) {
        setPropValue(findChildProp(fx, k), a.props[k]);
        updated.push(k);
      }
    }
    return { effect: fx.name, updated: updated };
  };

  HANDLERS["effect.move"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var fx = findChildProp(layer.property("ADBE Effect Parade"), a.effect);
    fx.moveTo(Number(a.toIndex));
    return { effect: fx.name, index: fx.propertyIndex };
  };

  HANDLERS["shape.add_group"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var root = layer.property("ADBE Root Vectors Group");
    var g = root.addProperty("ADBE Vector Group");
    if (a.name) g.name = String(a.name);
    return { index: g.propertyIndex, name: g.name };
  };

  HANDLERS["shape.add_rect"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var r = tgt.addProperty("ADBE Vector Shape - Rect");
    if (a.size) r.property("ADBE Vector Rect Size").setValue(a.size);
    if (a.position) r.property("ADBE Vector Rect Position").setValue(a.position);
    if (a.roundness !== undefined) r.property("ADBE Vector Rect Roundness").setValue(Number(a.roundness));
    return { name: r.name };
  };

  HANDLERS["shape.add_ellipse"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var el = tgt.addProperty("ADBE Vector Shape - Ellipse");
    if (a.size) el.property("ADBE Vector Ellipse Size").setValue(a.size);
    if (a.position) el.property("ADBE Vector Ellipse Position").setValue(a.position);
    return { name: el.name };
  };

  HANDLERS["shape.add_polystar"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var ps = tgt.addProperty("ADBE Vector Shape - Star");
    if (a.starType !== undefined) ps.property("ADBE Vector Star Type").setValue(Number(a.starType));
    if (a.points !== undefined) ps.property("ADBE Vector Star Points").setValue(Number(a.points));
    if (a.outerRadius !== undefined) ps.property("ADBE Vector Star Outer Radius").setValue(Number(a.outerRadius));
    if (a.innerRadius !== undefined) ps.property("ADBE Vector Star Inner Radius").setValue(Number(a.innerRadius));
    if (a.position) ps.property("ADBE Vector Star Position").setValue(a.position);
    return { name: ps.name };
  };

  HANDLERS["shape.add_path"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var p = tgt.addProperty("ADBE Vector Shape - Group");
    var shp = new Shape();
    shp.vertices = a.vertices;
    if (a.inTangents) shp.inTangents = a.inTangents;
    if (a.outTangents) shp.outTangents = a.outTangents;
    shp.closed = a.closed !== false;
    p.property("ADBE Vector Shape").setValue(shp);
    return { name: p.name };
  };

  HANDLERS["shape.add_fill"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var f = tgt.addProperty("ADBE Vector Graphic - Fill");
    if (a.color) setPropValue(f.property("ADBE Vector Fill Color"), a.color);
    if (a.opacity !== undefined) f.property("ADBE Vector Fill Opacity").setValue(Number(a.opacity));
    return { name: f.name };
  };

  HANDLERS["shape.add_stroke"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var st = tgt.addProperty("ADBE Vector Graphic - Stroke");
    if (a.color) setPropValue(st.property("ADBE Vector Stroke Color"), a.color);
    if (a.width !== undefined) st.property("ADBE Vector Stroke Width").setValue(Number(a.width));
    if (a.opacity !== undefined) st.property("ADBE Vector Stroke Opacity").setValue(Number(a.opacity));
    if (a.lineCap !== undefined) st.property("ADBE Vector Stroke Line Cap").setValue(Number(a.lineCap));
    if (a.lineJoin !== undefined) st.property("ADBE Vector Stroke Line Join").setValue(Number(a.lineJoin));
    return { name: st.name };
  };

  HANDLERS["shape.add_gradient_fill"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var g = tgt.addProperty("ADBE Vector Graphic - G-Fill");
    if (a.type !== undefined) g.property("ADBE Vector Grad Type").setValue(Number(a.type));
    if (a.startPoint) g.property("ADBE Vector Grad Start Pt").setValue(a.startPoint);
    if (a.endPoint) g.property("ADBE Vector Grad End Pt").setValue(a.endPoint);
    return { name: g.name };
  };

  HANDLERS["shape.add_gradient_stroke"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var g = tgt.addProperty("ADBE Vector Graphic - G-Stroke");
    if (a.width !== undefined) g.property("ADBE Vector Stroke Width").setValue(Number(a.width));
    if (a.startPoint) g.property("ADBE Vector Grad Start Pt").setValue(a.startPoint);
    if (a.endPoint) g.property("ADBE Vector Grad End Pt").setValue(a.endPoint);
    return { name: g.name };
  };

  HANDLERS["shape.add_trim_paths"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var tr = tgt.addProperty("ADBE Vector Filter - Trim");
    if (a.start !== undefined) tr.property("ADBE Vector Trim Start").setValue(Number(a.start));
    if (a.end !== undefined) tr.property("ADBE Vector Trim End").setValue(Number(a.end));
    if (a.offset !== undefined) tr.property("ADBE Vector Trim Offset").setValue(Number(a.offset));
    return { name: tr.name };
  };

  HANDLERS["shape.add_repeater"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var rp = tgt.addProperty("ADBE Vector Filter - Repeater");
    if (a.copies !== undefined) rp.property("ADBE Vector Repeater Copies").setValue(Number(a.copies));
    if (a.offset !== undefined) rp.property("ADBE Vector Repeater Offset").setValue(Number(a.offset));
    var rtf = rp.property("ADBE Vector Repeater Transform");
    if (a.position) rtf.property("ADBE Vector Repeater Position").setValue(a.position);
    if (a.rotation !== undefined) rtf.property("ADBE Vector Repeater Rotation").setValue(Number(a.rotation));
    if (a.scale) rtf.property("ADBE Vector Repeater Scale").setValue(a.scale);
    return { name: rp.name };
  };

  HANDLERS["shape.add_rounded_corners"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var rc = tgt.addProperty("ADBE Vector Filter - RC");
    if (a.radius !== undefined) rc.property("ADBE Vector RoundCorner Radius").setValue(Number(a.radius));
    return { name: rc.name };
  };

  HANDLERS["shape.add_merge_paths"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var mp = tgt.addProperty("ADBE Vector Filter - Merge");
    if (a.mode !== undefined) mp.property("ADBE Vector Merge Type").setValue(Number(a.mode));
    return { name: mp.name };
  };

  HANDLERS["shape.add_offset_paths"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var op = tgt.addProperty("ADBE Vector Filter - Offset");
    if (a.amount !== undefined) op.property("ADBE Vector Offset Amount").setValue(Number(a.amount));
    return { name: op.name };
  };

  HANDLERS["shape.add_wiggle_paths"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var tgt = getShapeTargetGroup(layer, a.groupIndex, a.groupName);
    var wp = tgt.addProperty("ADBE Vector Filter - Roughen");
    if (a.size !== undefined) wp.property("ADBE Vector Roughen Size").setValue(Number(a.size));
    if (a.detail !== undefined) wp.property("ADBE Vector Roughen Detail").setValue(Number(a.detail));
    return { name: wp.name };
  };

  HANDLERS["text.set_content"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = prop.value;
    td.text = String(a.text);
    prop.setValue(td);
    return { layer: layer.name, text: td.text };
  };

  HANDLERS["text.set_style"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = prop.value;
    if (a.text !== undefined) td.text = String(a.text);
    if (a.font !== undefined) td.font = String(a.font);
    if (a.fontSize !== undefined) td.fontSize = Number(a.fontSize);
    if (a.applyFill !== undefined) td.applyFill = Boolean(a.applyFill);
    if (a.fillColor !== undefined) { td.applyFill = true; td.fillColor = a.fillColor.slice(0, 3); }
    if (a.applyStroke !== undefined) td.applyStroke = Boolean(a.applyStroke);
    if (a.strokeColor !== undefined) { td.applyStroke = true; td.strokeColor = a.strokeColor.slice(0, 3); }
    if (a.strokeWidth !== undefined) td.strokeWidth = Number(a.strokeWidth);
    if (a.tracking !== undefined) td.tracking = Number(a.tracking);
    if (a.leading !== undefined) td.leading = Number(a.leading);
    if (a.allCaps !== undefined) td.allCaps = Boolean(a.allCaps);
    if (a.fauxBold !== undefined) td.fauxBold = Boolean(a.fauxBold);
    if (a.fauxItalic !== undefined) td.fauxItalic = Boolean(a.fauxItalic);
    if (a.justification !== undefined) {
      var jk = JUST_MAP[String(a.justification).toLowerCase()];
      if (jk !== undefined) td.justification = jk;
    }
    prop.setValue(td);
    return { layer: layer.name, font: td.font, fontSize: td.fontSize };
  };

  HANDLERS["text.set_style_range"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var prop = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var td = prop.value;
    var range = td.characterRange(Number(a.start), Number(a.end));
    if (a.font !== undefined) range.font = String(a.font);
    if (a.fontSize !== undefined) range.fontSize = Number(a.fontSize);
    if (a.fillColor !== undefined) range.fillColor = a.fillColor.slice(0, 3);
    if (a.tracking !== undefined) range.tracking = Number(a.tracking);
    prop.setValue(td);
    return { layer: layer.name, start: a.start, end: a.end };
  };

  HANDLERS["text.measure"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var t = a.time !== undefined ? Number(a.time) : comp.time;
    var r = layer.sourceRectAtTime(t, false);
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };

  HANDLERS["text.add_animator"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    var anim = anims.addProperty("ADBE Text Animator");
    if (a.name) anim.name = String(a.name);
    var animName = anim.name;
    var sel = anim.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var selName = sel.name;
    var ap = anim.property("ADBE Text Animator Properties");
    if (isArr(a.properties)) {
      for (var i = 0; i < a.properties.length; i++) {
        ap.addProperty(String(a.properties[i]));
      }
    }
    return { name: animName, selector: selName };
  };

  HANDLERS["mask.add"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var masks = layer.property("ADBE Mask Parade");
    var m = masks.addProperty("ADBE Mask Atom");
    if (a.name) m.name = String(a.name);
    var shp = new Shape();
    if (a.rect) {
      var x = Number(a.rect[0]), y = Number(a.rect[1]), w = Number(a.rect[2]), h = Number(a.rect[3]);
      shp.vertices = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      shp.closed = true;
    } else if (a.vertices) {
      shp.vertices = a.vertices;
      if (a.inTangents) shp.inTangents = a.inTangents;
      if (a.outTangents) shp.outTangents = a.outTangents;
      shp.closed = a.closed !== false;
    }
    m.property("ADBE Mask Shape").setValue(shp);
    if (a.mode) {
      var mm = MASK_MODE_MAP[String(a.mode).toLowerCase()];
      if (mm !== undefined) m.maskMode = mm;
    }
    if (a.inverted !== undefined) m.inverted = Boolean(a.inverted);
    if (a.feather !== undefined) {
      var fv = isArr(a.feather) ? a.feather : [Number(a.feather), Number(a.feather)];
      m.property("ADBE Mask Feather").setValue(fv);
    }
    if (a.opacity !== undefined) m.property("ADBE Mask Opacity").setValue(Number(a.opacity));
    if (a.expansion !== undefined) m.property("ADBE Mask Offset").setValue(Number(a.expansion));
    return { index: m.propertyIndex, name: m.name };
  };

  HANDLERS["mask.set_path"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var m = findChildProp(layer.property("ADBE Mask Parade"), a.mask);
    var shp = new Shape();
    shp.vertices = a.vertices;
    if (a.inTangents) shp.inTangents = a.inTangents;
    if (a.outTangents) shp.outTangents = a.outTangents;
    shp.closed = a.closed !== false;
    m.property("ADBE Mask Shape").setValue(shp);
    return { mask: m.name };
  };

  HANDLERS["mask.set_props"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var m = findChildProp(layer.property("ADBE Mask Parade"), a.mask);
    if (a.mode) {
      var mm = MASK_MODE_MAP[String(a.mode).toLowerCase()];
      if (mm !== undefined) m.maskMode = mm;
    }
    if (a.inverted !== undefined) m.inverted = Boolean(a.inverted);
    if (a.feather !== undefined) {
      var fv = isArr(a.feather) ? a.feather : [Number(a.feather), Number(a.feather)];
      m.property("ADBE Mask Feather").setValue(fv);
    }
    if (a.opacity !== undefined) m.property("ADBE Mask Opacity").setValue(Number(a.opacity));
    if (a.expansion !== undefined) m.property("ADBE Mask Offset").setValue(Number(a.expansion));
    return { mask: m.name };
  };

  HANDLERS["mask.remove"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var m = findChildProp(layer.property("ADBE Mask Parade"), a.mask);
    var name = m.name;
    m.remove();
    return { removed: name };
  };

  HANDLERS["marker.add_comp"] = function (a) {
    var comp = findComp(a.comp);
    var mv = new MarkerValue(String(a.comment || ""));
    if (a.duration !== undefined) mv.duration = Number(a.duration);
    if (a.label !== undefined) mv.label = Number(a.label);
    comp.markerProperty.setValueAtTime(Number(a.time), mv);
    return { time: Number(a.time), comment: mv.comment };
  };

  HANDLERS["marker.add_layer"] = function (a) {
    var comp = findComp(a.comp);
    var layer = findLayer(comp, a.layer);
    var mv = new MarkerValue(String(a.comment || ""));
    if (a.duration !== undefined) mv.duration = Number(a.duration);
    if (a.label !== undefined) mv.label = Number(a.label);
    layer.marker.setValueAtTime(Number(a.time), mv);
    return { layer: layer.name, time: Number(a.time), comment: mv.comment };
  };

  HANDLERS["marker.remove"] = function (a) {
    var comp = findComp(a.comp);
    var mp = a.layer !== undefined ? findLayer(comp, a.layer).marker : comp.markerProperty;
    var ki = a.index !== undefined ? Number(a.index) : mp.nearestKeyIndex(Number(a.time));
    mp.removeKey(ki);
    return { remaining: mp.numKeys };
  };

  HANDLERS["marker.list"] = function (a) {
    var comp = findComp(a && a.comp);
    var mp = (a && a.layer !== undefined) ? findLayer(comp, a.layer).marker : comp.markerProperty;
    var out = [];
    for (var i = 1; i <= mp.numKeys; i++) {
      var mv = mp.keyValue(i);
      out.push({ index: i, time: mp.keyTime(i), comment: mv.comment, duration: mv.duration, label: mv.label });
    }
    return { count: out.length, markers: out };
  };

  HANDLERS["timeline.set_time"] = function (a) {
    var comp = findComp(a.comp);
    comp.time = Number(a.time);
    return { comp: comp.name, time: comp.time };
  };

  HANDLERS["timeline.set_active_comp"] = function (a) {
    var comp = findComp(a.comp);
    comp.openInViewer();
    return { comp: comp.name, id: comp.id };
  };

  HANDLERS["timeline.select_layers"] = function (a) {
    var comp = findComp(a.comp);
    for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    var targets = isArr(a.layers) ? a.layers : [a.layers];
    for (var j = 0; j < targets.length; j++) {
      findLayer(comp, targets[j]).selected = true;
    }
    return { selectedCount: targets.length };
  };

  HANDLERS["render.frame"] = function (a) {
    var comp = findComp(a.comp);
    var t = Number(a.time || 0);
    var normPath = String(a.outPath).replace(/\\/g, "/");
    var outFile = ensureParentFolder(normPath);
    if (outFile.exists) outFile.remove();
    comp.openInViewer();
    comp.saveFrameToPng(t, outFile);
    return { comp: comp.name, time: t, path: outFile.fsName, exists: outFile.exists };
  };

  HANDLERS["render.frames_batch"] = function (a) {
    var comp = findComp(a.comp);
    var items = a.frames;
    var saved = [];
    comp.openInViewer();
    for (var i = 0; i < items.length; i++) {
      var entry = items[i];
      var normPath = String(entry.outPath).replace(/\\/g, "/");
      var outFile = ensureParentFolder(normPath);
      if (outFile.exists) outFile.remove();
      comp.saveFrameToPng(Number(entry.time), outFile);
      saved.push({ time: Number(entry.time), path: outFile.fsName, exists: outFile.exists });
    }
    return { comp: comp.name, count: saved.length, frames: saved };
  };

  HANDLERS["render.clear_queue"] = function () {
    var rq = app.project.renderQueue;
    var removed = 0;
    while (rq.numItems > 0) {
      rq.item(rq.numItems).remove();
      removed += 1;
    }
    return { removed: removed };
  };

  HANDLERS["render.add_to_queue"] = function (a) {
    var comp = findComp(a.comp);
    var rqi = app.project.renderQueue.items.add(comp);
    return { index: rqi.index, comp: comp.name };
  };

  HANDLERS["render.set_output"] = function (a) {
    var rq = app.project.renderQueue;
    var idx = a.index !== undefined ? Number(a.index) : rq.numItems;
    if (idx < 1 || idx > rq.numItems) throw new Error("Render queue item not found: " + idx);
    var rqi = rq.item(idx);
    if (a.renderTemplate) rqi.applyTemplate(String(a.renderTemplate));
    if (a.timeSpanStart !== undefined) rqi.timeSpanStart = Number(a.timeSpanStart);
    if (a.timeSpanDuration !== undefined) rqi.timeSpanDuration = Number(a.timeSpanDuration);
    var om = rqi.outputModule(1);
    if (a.outputTemplate) om.applyTemplate(String(a.outputTemplate));
    if (a.outputPath) {
      var f = ensureParentFolder(String(a.outputPath));
      om.file = f;
    }
    return {
      index: idx,
      outputPath: om.file ? om.file.fsName : null,
      timeSpanStart: rqi.timeSpanStart,
      timeSpanDuration: rqi.timeSpanDuration
    };
  };

  HANDLERS["render.start"] = function () {
    var rq = app.project.renderQueue;
    rq.render();
    var statuses = [];
    for (var i = 1; i <= rq.numItems; i++) {
      var item = rq.item(i);
      statuses.push({
        index: i,
        comp: item.comp.name,
        status: String(item.status),
        file: item.outputModule(1).file ? item.outputModule(1).file.fsName : null
      });
    }
    return { rendered: statuses.length, items: statuses };
  };

  HANDLERS["render.status"] = function () {
    var rq = app.project.renderQueue;
    var items = [];
    for (var i = 1; i <= rq.numItems; i++) {
      var it = rq.item(i);
      items.push({
        index: i,
        comp: it.comp.name,
        status: String(it.status),
        file: it.outputModule(1).file ? it.outputModule(1).file.fsName : null
      });
    }
    return { rendering: rq.rendering, numItems: rq.numItems, items: items };
  };

  HANDLERS["render.list_templates"] = function () {
    var rq = app.project.renderQueue;
    var tempComp = null;
    var rqi = null;
    var createdTemp = false;
    if (rq.numItems > 0) {
      rqi = rq.item(1);
    } else {
      tempComp = app.project.items.addComp("__aemcp_tpl_probe__", 64, 64, 1, 1, 30);
      rqi = rq.items.add(tempComp);
      createdTemp = true;
    }
    var rTpls = [];
    var omTpls = [];
    for (var i = 0; i < rqi.templates.length; i++) rTpls.push(rqi.templates[i]);
    var om = rqi.outputModule(1);
    for (var j = 0; j < om.templates.length; j++) omTpls.push(om.templates[j]);
    if (createdTemp) {
      rqi.remove();
      tempComp.remove();
    }
    return { renderTemplates: rTpls, outputTemplates: omTpls };
  };

  HANDLERS["render.remove_item"] = function (a) {
    var rq = app.project.renderQueue;
    var idx = Number(a.index || rq.numItems);
    rq.item(idx).remove();
    return { remaining: rq.numItems };
  };

  HANDLERS["motion.apply_beat_shake"] = function (a) {
    var comp = findComp(a.comp);
    var beats = a.beats || [];
    var drops = a.drops || beats;
    var layerName = String(a.name || "FX_BEAT_PUNCH");
    var adj = comp.layers.addSolid([1, 1, 1], layerName, comp.width, comp.height, 1, comp.duration);
    adj.adjustmentLayer = true;

    var bArr = "[" + beats.join(",") + "]";
    var dArr = "[" + drops.join(",") + "]";
    var amp = Number(a.shakeAmp || 22);
    var scaleBoost = Number(a.scaleBoost || 10);
    var fovPeak = Number(a.fovPeak || 38);
    var blurPeak = Number(a.blurPeak || 40);
    var expPeak = Number(a.exposurePeak || 0.36);

    var preB = "var h=" + bArr + ";var dk=10;for(var i=0;i<h.length;i++){if(time>=h[i])dk=time-h[i];}";
    var preD = "var d=" + dArr + ";var db=10;for(var i=0;i<d.length;i++){if(time>=d[i])db=time-d[i];}";
    var preC = "var c=" + dArr + ";var mc=10;for(var i=0;i<c.length;i++){var dd=Math.abs(time-c[i]);if(dd<mc)mc=dd;}";

    var parade = adj.property("ADBE Effect Parade");
    var tile = parade.addProperty("ADBE Tile");
    tile.name = "SafeEdges";
    tile.property("Output Width").setValue(135);
    tile.property("Output Height").setValue(135);
    tile.property("Mirror Edges").setValue(1);

    var geo = parade.addProperty("ADBE Geometry2");
    geo.name = "BeatPunch";
    geo.property("Position").expression = preB + preD + "var a=" + (amp * 0.35) + "*Math.exp(-dk*18)+" + amp + "*Math.exp(-db*13);value+[noise(time*41)*a,noise(time*37+53)*a];";
    geo.property("Scale Height").expression = preB + preD + "value+" + (scaleBoost * 0.45) + "*Math.exp(-dk*18)+" + scaleBoost + "*Math.exp(-db*14);";

    var opt = parade.addProperty("ADBE Optics Compensation");
    opt.name = "LensWarp";
    opt.property("Reverse Lens Distortion").setValue(1);
    opt.property("Field Of View (FOV)").expression = preC + fovPeak + "*Math.exp(-mc*mc*210);";

    var blur = parade.addProperty("CC Radial Fast Blur");
    blur.name = "CutZoom";
    blur.property("Center").setValue([comp.width / 2, comp.height / 2]);
    blur.property("Amount").expression = preC + blurPeak + "*Math.exp(-mc*mc*230);";

    var exp = parade.addProperty("ADBE Exposure2");
    exp.name = "BeatExposure";
    exp.property("Exposure").expression = preD + expPeak + "*Math.exp(-db*16);";

    return { layer: adj.name, index: adj.index, beatsCount: beats.length, dropsCount: drops.length };
  };

  HANDLERS["motion.apply_glow_card"] = function (a) {
    var src = findItem(a.source);
    var pad = Number(a.padding || 80);
    var tw = Number(a.width || src.width);
    var th = Number(a.height || src.height);
    var pw = tw + pad * 2;
    var ph = th + pad * 2;
    var rnd = Number(a.roundness || 14);
    var fps = Number(a.fps || 60);
    var dur = Number(a.duration || Math.max(src.duration || 5, 5));
    var accent = a.accentColor || [1.0, 0.55, 0.1];
    var hot = a.hotColor || [1.0, 0.86, 0.5];

    var card = app.project.items.addComp(String(a.name || ("CARD_" + src.name)), pw, ph, 1, dur, fps);

    var sh = card.layers.addShape();
    sh.name = "SHADOW";
    sh.property("ADBE Transform Group").property("ADBE Position").setValue([pw / 2, ph / 2 + 16]);
    sh.property("ADBE Transform Group").property("ADBE Opacity").setValue(88);
    var sg = sh.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
    var sr = sg.addProperty("ADBE Vector Shape - Rect");
    sr.property("ADBE Vector Rect Size").setValue([tw + 14, th + 14]);
    sr.property("ADBE Vector Rect Roundness").setValue(rnd + 4);
    sg.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([0, 0, 0, 1]);
    var sb = sh.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
    sb.property("Blurriness").setValue(44);

    var vid = card.layers.add(src);
    vid.name = "CONTENT";
    vid.property("ADBE Transform Group").property("ADBE Position").setValue([pw / 2, ph / 2]);

    var matte = card.layers.addShape();
    matte.name = "ROUNDED_MATTE";
    matte.property("ADBE Transform Group").property("ADBE Position").setValue([pw / 2, ph / 2]);
    var mg = matte.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
    var mr = mg.addProperty("ADBE Vector Shape - Rect");
    mr.property("ADBE Vector Rect Size").setValue([tw - 2, th - 2]);
    mr.property("ADBE Vector Rect Roundness").setValue(rnd);
    mg.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([1, 1, 1, 1]);
    if (typeof vid.setTrackMatte === "function") {
      vid.setTrackMatte(matte, TrackMatteType.ALPHA);
    } else {
      matte.moveBefore(vid);
      vid.trackMatteType = TrackMatteType.ALPHA;
    }

    var aura = card.layers.addShape();
    aura.name = "GLOW_AURA";
    aura.property("ADBE Transform Group").property("ADBE Position").setValue([pw / 2, ph / 2]);
    aura.property("ADBE Transform Group").property("ADBE Opacity").setValue(72);
    aura.blendingMode = BlendingMode.ADD;
    var ag = aura.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
    var ar = ag.addProperty("ADBE Vector Shape - Rect");
    ar.property("ADBE Vector Rect Size").setValue([tw + 4, th + 4]);
    ar.property("ADBE Vector Rect Roundness").setValue(rnd + 2);
    var as = ag.addProperty("ADBE Vector Graphic - Stroke");
    as.property("ADBE Vector Stroke Color").setValue([accent[0], accent[1], accent[2], 1]);
    as.property("ADBE Vector Stroke Width").setValue(10);
    var ab = aura.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
    ab.property("Blurriness").setValue(30);

    var rim = card.layers.addShape();
    rim.name = "GLOW_RIM";
    rim.property("ADBE Transform Group").property("ADBE Position").setValue([pw / 2, ph / 2]);
    rim.blendingMode = BlendingMode.ADD;
    var rg = rim.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
    var rr = rg.addProperty("ADBE Vector Shape - Rect");
    rr.property("ADBE Vector Rect Size").setValue([tw + 1, th + 1]);
    rr.property("ADBE Vector Rect Roundness").setValue(rnd);
    var rs = rg.addProperty("ADBE Vector Graphic - Stroke");
    rs.property("ADBE Vector Stroke Color").setValue([hot[0], hot[1], hot[2], 1]);
    rs.property("ADBE Vector Stroke Width").setValue(2.4);

    var laser = card.layers.addShape();
    laser.name = "NEON_LASER";
    laser.property("ADBE Transform Group").property("ADBE Position").setValue([pw / 2, ph / 2]);
    laser.blendingMode = BlendingMode.ADD;
    var lg = laser.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    lg.name = "L";
    var lvg = lg.property("ADBE Vectors Group");
    var lr = lvg.addProperty("ADBE Vector Shape - Rect");
    lr.property("ADBE Vector Rect Size").setValue([tw + 2, th + 2]);
    lr.property("ADBE Vector Rect Roundness").setValue(rnd);
    var lt = lvg.addProperty("ADBE Vector Filter - Trim");
    lt.property("ADBE Vector Trim Start").setValue(0);
    lt.property("ADBE Vector Trim End").setValue(16);
    lt.property("ADBE Vector Trim Offset").expression = "time*" + Number(a.laserSpeed || 180);
    var ls = lvg.addProperty("ADBE Vector Graphic - Stroke");
    ls.property("ADBE Vector Stroke Color").setValue([hot[0], hot[1], hot[2], 1]);
    ls.property("ADBE Vector Stroke Width").setValue(4.2);

    return { id: card.id, name: card.name, width: pw, height: ph };
  };

  function executeSingle(op, args) {
    var fn = HANDLERS[op];
    if (!fn) {
      throw new Error("UNKNOWN_OPERATION: " + op);
    }
    return fn(args || {});
  }

  function handleRequest(payloadJson) {
    var started = new Date().getTime();
    try {
      var req = jsonParse(payloadJson);
      var mode = req.mode || "single";

      if (mode === "eval") {
        var evalOut = eval(String(req.code || ""));
        return jsonStringify({
          ok: true,
          result: safeVal(evalOut),
          context: snapshotContext(),
          durationMs: new Date().getTime() - started
        });
      }

      if (mode === "batch") {
        var ops = req.operations || [];
        var stopOnError = req.stopOnError !== false;
        var results = [];
        var failed = 0;
        app.beginUndoGroup(String(req.undoLabel || "ae-mcp batch"));
        try {
          for (var i = 0; i < ops.length; i++) {
            var item = ops[i];
            try {
              var res = executeSingle(item.operation, item.args || {});
              results.push({ index: i, operation: item.operation, ok: true, result: res });
            } catch (opErr) {
              failed += 1;
              results.push({
                index: i,
                operation: item.operation,
                ok: false,
                error: String(opErr.message || opErr)
              });
              if (stopOnError) break;
            }
          }
        } finally {
          app.endUndoGroup();
        }
        return jsonStringify({
          ok: failed === 0,
          total: ops.length,
          executed: results.length,
          failed: failed,
          results: results,
          context: snapshotContext(),
          durationMs: new Date().getTime() - started
        });
      }

      var op = String(req.operation || "");
      var noUndo = op === "project.undo" || op === "project.info" || op === "comp.info" ||
                   op === "layer.info" || op === "render.frame" || op === "render.frames_batch" ||
                   op === "render.status" || op === "expression.audit";
      var singleRes;
      if (noUndo) {
        singleRes = executeSingle(op, req.args || {});
      } else {
        app.beginUndoGroup("ae-mcp: " + op);
        try {
          singleRes = executeSingle(op, req.args || {});
        } finally {
          app.endUndoGroup();
        }
      }
      return jsonStringify({
        ok: true,
        operation: op,
        result: singleRes,
        context: snapshotContext(),
        durationMs: new Date().getTime() - started
      });
    } catch (err) {
      return jsonStringify({
        ok: false,
        error: String(err && err.message ? err.message : err),
        line: err && err.line ? err.line : null,
        context: snapshotContext(),
        durationMs: new Date().getTime() - started
      });
    }
  }

  globalObj.__AEMCP__ = {
    version: "0.2.1",
    handle: handleRequest,
    stringify: jsonStringify,
    parse: jsonParse,
    register: function (name, fn) {
      HANDLERS[name] = fn;
    },
    util: {
      isArr: isArr,
      findItem: findItem,
      findComp: findComp,
      findLayer: findLayer,
      findChildProp: findChildProp,
      resolveProperty: resolveProperty,
      adaptValueForProperty: adaptValueForProperty,
      setPropValue: setPropValue,
      applyEasing: applyEasing,
      applyLayerProps: applyLayerProps,
      safeVal: safeVal,
      ensureParentFolder: ensureParentFolder,
      getShapeTargetGroup: getShapeTargetGroup,
      serializeLayer: serializeLayer,
      JUST_MAP: JUST_MAP
    }
  };
})($.global);
