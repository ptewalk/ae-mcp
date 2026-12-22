(function buildPanel(hostObj) {
  var win = (hostObj instanceof Panel)
    ? hostObj
    : new Window("palette", "AE MCP Bridge", undefined, { resizeable: true });

  win.orientation = "column";
  win.alignChildren = ["fill", "top"];
  win.spacing = 6;
  win.margins = 10;

  var statusGrp = win.add("group");
  statusGrp.orientation = "row";
  statusGrp.add("statictext", undefined, "Status:");
  var statusLabel = statusGrp.add("statictext", undefined, "Idle");
  statusLabel.characters = 20;

  var countGrp = win.add("group");
  countGrp.orientation = "row";
  countGrp.add("statictext", undefined, "Handled:");
  var countLabel = countGrp.add("statictext", undefined, "0");
  countLabel.characters = 10;

  var toggleBtn = win.add("button", undefined, "Start File Bridge");
  var running = false;
  var taskId = 0;
  var handled = 0;
  var baseDir = Folder.temp.fsName + "/ae-mcp-ipc";

  function ensureDir() {
    var f = new Folder(baseDir);
    if (!f.exists) {
      f.create();
    }
  }

  function writeMeta() {
    ensureDir();
    var ver = String(app.version || "");
    var major = parseInt(ver.split(".")[0], 10);
    var year = isNaN(major) ? 0 : (major >= 22 ? 2000 + major : 2000 + major + 3);
    var metaFile = new File(baseDir + "/panel_" + year + ".ready");
    metaFile.encoding = "UTF-8";
    if (metaFile.open("w")) {
      metaFile.write(String(new Date().getTime()) + "|" + ver);
      metaFile.close();
    }
  }

  $.global.__AEMCP_PANEL_TICK__ = function () {
    if (!running) {
      return;
    }
    try {
      ensureDir();
      var ver = String(app.version || "");
      var major = parseInt(ver.split(".")[0], 10);
      var year = isNaN(major) ? 0 : (major >= 22 ? 2000 + major : 2000 + major + 3);
      var reqFile = new File(baseDir + "/job_" + year + ".jsx");
      if (!reqFile.exists) {
        reqFile = new File(baseDir + "/job_any.jsx");
      }
      if (reqFile.exists) {
        reqFile.encoding = "UTF-8";
        var code = "";
        if (reqFile.open("r")) {
          code = reqFile.read();
          reqFile.close();
        }
        reqFile.remove();
        if (code.length > 0) {
          statusLabel.text = "Executing";
          $.evalFile ? eval(code) : eval(code);
          handled += 1;
          countLabel.text = String(handled);
          statusLabel.text = "Listening (" + year + ")";
        }
      }
      writeMeta();
    } catch (e) {
      statusLabel.text = "Error: " + String(e);
    }
  };

  toggleBtn.onClick = function () {
    if (!running) {
      running = true;
      toggleBtn.text = "Stop File Bridge";
      statusLabel.text = "Listening";
      writeMeta();
      taskId = app.scheduleTask("$.global.__AEMCP_PANEL_TICK__()", 120, true);
    } else {
      running = false;
      if (taskId) {
        app.cancelTask(taskId);
        taskId = 0;
      }
      toggleBtn.text = "Start File Bridge";
      statusLabel.text = "Stopped";
    }
  };

  win.layout.layout(true);
  if (!(hostObj instanceof Panel)) {
    win.center();
    win.show();
  }
})(this);
