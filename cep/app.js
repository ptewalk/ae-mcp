(function () {
  var statusDot = document.getElementById("statusDot");
  var versionBadge = document.getElementById("versionBadge");
  var stateText = document.getElementById("stateText");
  var portInput = document.getElementById("portInput");
  var cmdCountEl = document.getElementById("cmdCount");
  var latencyEl = document.getElementById("latencyText");
  var logBox = document.getElementById("logBox");
  var reconnectBtn = document.getElementById("reconnectBtn");
  var clearLogBtn = document.getElementById("clearLogBtn");

  var sessionId = "cep-" + Math.random().toString(36).slice(2) + "-" + Date.now().toString(36);
  var activePort = parseInt(localStorage.getItem("aemcp_port") || "48721", 10) || 48721;
  portInput.value = String(activePort);

  var aeMeta = { appVersion: "unknown", major: 0, projectFile: "" };
  var cmdCount = 0;
  var pollEpoch = 0;
  var currentAbort = null;

  function pushLog(msg) {
    var now = new Date();
    var ts = now.toTimeString().slice(0, 8);
    var line = document.createElement("div");
    line.textContent = "[" + ts + "] " + msg;
    logBox.appendChild(line);
    while (logBox.childNodes.length > 60) {
      logBox.removeChild(logBox.firstChild);
    }
    logBox.scrollTop = logBox.scrollHeight;
  }

  function setStatus(mode, text) {
    statusDot.className = "dot " + mode;
    stateText.textContent = text;
  }

  function evalHost(script) {
    return new Promise(function (resolve) {
      if (window.__adobe_cep__ && typeof window.__adobe_cep__.evalScript === "function") {
        window.__adobe_cep__.evalScript(script, function (res) {
          resolve(res);
        });
      } else {
        resolve(JSON.stringify({ ok: false, error: "CEP host interface unavailable" }));
      }
    });
  }

  function refreshHostMeta() {
    return evalHost("__aemcp_host_meta__()").then(function (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.appVersion) {
          aeMeta = parsed;
          versionBadge.textContent = "AE " + (parsed.year || parsed.appVersion);
        }
      } catch (e) {}
    });
  }

  function baseUrl() {
    return "http://127.0.0.1:" + String(activePort);
  }

  function encodePayloadForEval(jsonText) {
    return "__aemcp_handle__(" + JSON.stringify(jsonText) + ")";
  }

  function executeCommand(job) {
    var started = performance.now();
    setStatus("busy", "Running " + (job.kind || "op"));
    var callExpr = job.bootstrap
      ? "(function(){ " + job.bootstrap + "; return " + encodePayloadForEval(job.payload) + "; })()"
      : encodePayloadForEval(job.payload);
    return evalHost(callExpr).then(function (rawResult) {
      var elapsed = Math.round(performance.now() - started);
      cmdCount += 1;
      cmdCountEl.textContent = String(cmdCount);
      latencyEl.textContent = elapsed + " ms";
      pushLog((job.kind || "op") + " (" + elapsed + "ms)");
      return fetch(baseUrl() + "/result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: job.id,
          sessionId: sessionId,
          raw: rawResult,
          durationMs: elapsed
        })
      });
    });
  }

  function pollLoop(epoch) {
    if (epoch !== pollEpoch) {
      return;
    }
    refreshHostMeta().then(function () {
      if (epoch !== pollEpoch) {
        return;
      }
      currentAbort = typeof AbortController !== "undefined" ? new AbortController() : null;
      var query =
        "/poll?session=" + encodeURIComponent(sessionId) +
        "&version=" + encodeURIComponent(aeMeta.appVersion || "") +
        "&year=" + encodeURIComponent(String(aeMeta.year || 0)) +
        "&project=" + encodeURIComponent(aeMeta.projectFile || "");
      var opts = { method: "GET", cache: "no-store" };
      if (currentAbort) {
        opts.signal = currentAbort.signal;
      }
      fetch(baseUrl() + query, opts)
        .then(function (res) {
          if (res.status === 204) {
            setStatus("online", "Connected");
            return null;
          }
          if (!res.ok) {
            throw new Error("HTTP " + res.status);
          }
          setStatus("online", "Connected");
          return res.json();
        })
        .then(function (job) {
          if (epoch !== pollEpoch) {
            return;
          }
          if (job && job.id) {
            return executeCommand(job).then(function () {
              setStatus("online", "Connected");
              setTimeout(function () { pollLoop(epoch); }, 5);
            });
          }
          setTimeout(function () { pollLoop(epoch); }, 10);
        })
        .catch(function () {
          if (epoch !== pollEpoch) {
            return;
          }
          setStatus("offline", "Waiting for server");
          setTimeout(function () { pollLoop(epoch); }, 1000);
        });
    });
  }

  function restartBridge() {
    var parsed = parseInt(portInput.value, 10);
    if (parsed >= 1024 && parsed <= 65535) {
      activePort = parsed;
      localStorage.setItem("aemcp_port", String(activePort));
    }
    pollEpoch += 1;
    if (currentAbort) {
      try { currentAbort.abort(); } catch (e) {}
    }
    setStatus("offline", "Connecting");
    pushLog("Connecting to 127.0.0.1:" + activePort);
    pollLoop(pollEpoch);
  }

  reconnectBtn.addEventListener("click", restartBridge);
  clearLogBtn.addEventListener("click", function () {
    logBox.innerHTML = "";
  });
  portInput.addEventListener("change", restartBridge);

  pushLog("Bridge initialized");
  restartBridge();
})();
