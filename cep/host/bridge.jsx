function __aemcp_host_meta__() {
  var ver = String(app.version || "");
  var major = parseInt(ver.split(".")[0], 10);
  var year = isNaN(major) ? 0 : (major >= 22 ? 2000 + major : 2000 + major + 3);
  var projPath = "";
  try {
    if (app.project && app.project.file) {
      projPath = app.project.file.fsName;
    }
  } catch (e) {}
  var esc = function (s) {
    return String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  };
  return '{"appVersion":"' + esc(ver) + '","major":' + (isNaN(major) ? 0 : major) + ',"year":' + year + ',"projectFile":"' + esc(projPath) + '"}';
}

function __aemcp_handle__(payloadJson) {
  if (typeof $.global.__AEMCP__ === "undefined") {
    return '{"ok":false,"error":"ENGINE_NOT_LOADED"}';
  }
  return $.global.__AEMCP__.handle(payloadJson);
}
