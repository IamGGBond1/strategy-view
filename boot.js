(function () {
  var DB = "sd-vault";

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains("files")) {
          req.result.createObjectStore("files");
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function save(files) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("files", "readwrite");
        tx.objectStore("files").put(files, "all");
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function load() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("files", "readonly");
        var req = tx.objectStore("files").get("all");
        req.onsuccess = function () { db.close(); resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return null; });
  }

  function clearStore() {
    return new Promise(function (resolve) {
      var req = indexedDB.deleteDatabase(DB);
      req.onsuccess = req.onerror = req.onblocked = function () { resolve(); };
    });
  }

  function parse(token) {
    var parts = String(token || "index.html").split("?");
    var name = parts[0].split("/").pop() || "index.html";
    return { name: name, token: name + (parts[1] ? "?" + parts[1] : ""), search: parts[1] ? "?" + parts[1] : "" };
  }

  function blobSrc(files, key) {
    window.__sdBlobs = window.__sdBlobs || {};
    if (!window.__sdBlobs[key]) {
      window.__sdBlobs[key] = URL.createObjectURL(new Blob([files[key]], { type: "text/javascript" }));
    }
    return window.__sdBlobs[key];
  }

  function prepare(files, name) {
    var html = files[name];
    html = html.replace(/<script src="([^"]+)"><\/script>/g, function (_, src) {
      var key = src.split("?")[0].split("/").pop();
      if (typeof files[key] !== "string") return "";
      return '<script src="' + blobSrc(files, key) + '"></script>';
    });
    html = html.replace("location.href = href", "SDGo(href)");
    html = html.replace(/href="([^"]+)"/g, function (all, href) {
      if (href.indexOf("out=1") >= 0 || href === "/logout") return 'href="?out=1"';
      var path = href.split("#")[0].split("?")[0];
      var base = path.split("/").pop();
      if (!/\.html$/i.test(base)) return all;
      var query = href.indexOf("?") >= 0 ? href.slice(href.indexOf("?")) : "";
      return 'href="#' + base + query + '"';
    });
    var hook = '<script>window.SDGo=function(href){var next=String(href||"").replace(/^#/,"");if(!next)return;if(location.hash==="#"+next){if(window.SDRender)window.SDRender(next);return;}location.hash=next;};</script>';
    html = html.replace("<head>", "<head>" + hook);
    html = html.replace("</body>", '<script src="boot.js?v=2"></script></body>');
    return html;
  }

  function render(token, files) {
    var spec = parse(token);
    var run = function (data) {
      if (!data || typeof data[spec.name] !== "string") return;
      history.replaceState(null, "", location.pathname + spec.search + "#" + spec.token);
      document.open();
      document.write(prepare(data, spec.name));
      document.close();
    };
    if (files) run(files);
    else load().then(run);
  }

  window.SD = { save: save, load: load, clear: clearStore, render: render };
  window.SDRender = render;
  window.SDGo = window.SDGo || function (href) {
    var next = String(href || "").replace(/^#/, "");
    if (!next) return;
    if (location.hash === "#" + next) render(next);
    else location.hash = next;
  };

  window.addEventListener("hashchange", function () {
    var next = location.hash.replace(/^#/, "");
    if (next) render(next);
  });
})();
