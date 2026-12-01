/* VibeBoard 下载页：主题切换、从 GitHub API 拉最新版本信息、代码复制。 */
(function () {
  "use strict";

  /* ── 主题 ─────────────────────────────────────────────── */
  var root = document.documentElement;
  var KEY = "vibeboard-theme";

  function systemDark() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function applyTheme(mode) {
    root.setAttribute("data-theme", mode);
    if (mode === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  }

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* 隐私模式 */ }
  if (saved === "light" || saved === "dark") applyTheme(saved);

  var btn = document.getElementById("themeBtn");
  if (btn) {
    btn.addEventListener("click", function () {
      var now = root.getAttribute("data-theme");
      var dark = now === "dark" || (now === "auto" && systemDark());
      applyTheme(dark ? "light" : "dark");
    });
  }

  /* ── 最新版本 ─────────────────────────────────────────── */
  var API = "https://api.github.com/repos/trueWangSyutung/VibeBoard-Release/releases/latest";
  var CACHE_KEY = "vibeboard-release";
  var TTL = 30 * 60 * 1000;

  function mb(bytes) {
    if (!bytes) return "";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  function pick(assets, test) {
    for (var i = 0; i < assets.length; i++) if (test(assets[i].name)) return assets[i];
    return null;
  }

  function fill(rel) {
    var assets = rel.assets || [];
    var ver = String(rel.tag_name || "").replace(/^v/, "");
    if (!ver) return;

    Array.prototype.forEach.call(document.querySelectorAll("[data-version]"), function (el) {
      el.textContent = ver;
    });

    var dateEl = document.querySelector("[data-release-date]");
    if (dateEl && rel.published_at) {
      var d = new Date(rel.published_at);
      dateEl.textContent = " · " + d.getFullYear() + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        String(d.getDate()).padStart(2, "0") + " 发布";
    }

    var map = {
      win: function (n) { return /win-x64.*\.exe$/i.test(n); },
      "mac-arm": function (n) { return /macos-arm64.*\.dmg$/i.test(n); },
      "mac-x64": function (n) { return /macos-x64.*\.dmg$/i.test(n); },
      deb: function (n) { return /\.deb$/i.test(n); },
      tar: function (n) { return /linux.*\.tar\.gz$/i.test(n); },
      fw: function (n) { return /ESP32-S3.*\.bin$/i.test(n); }
    };

    Object.keys(map).forEach(function (key) {
      var a = pick(assets, map[key]);
      if (!a) return;

      var link = document.querySelector('[data-dl="' + key + '"]');
      if (link) link.href = a.browser_download_url;

      var size = mb(a.size);
      Array.prototype.forEach.call(
        document.querySelectorAll('[data-size="' + key + '"], [data-size="' + key + '2"]'),
        function (el) { el.textContent = size; }
      );
    });
  }

  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (Date.now() - obj.t > TTL) return null;
      return obj.d;
    } catch (e) { return null; }
  }

  function writeCache(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), d: data }));
    } catch (e) { /* 存不下就算了 */ }
  }

  /* 拿不到版本信息时，静态链接里的版本号可能已经过时（latest 会指向新版本，
     文件名却还是旧的），统一退到 Release 页面，至少不会 404。 */
  function degrade() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-dl]"), function (a) {
      a.href = "https://github.com/trueWangSyutung/VibeBoard-Release/releases/latest";
    });
  }

  var cached = readCache();
  if (cached) {
    fill(cached);
  } else if (window.fetch) {
    fetch(API, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.assets) { degrade(); return; }
        fill(data);
        writeCache(data);
      })
      .catch(degrade);
  }

  /* ── 刷机方式切换 ─────────────────────────────────────── */
  var tabs = document.querySelectorAll("[data-tab]");
  Array.prototype.forEach.call(tabs, function (tab) {
    tab.addEventListener("click", function () {
      Array.prototype.forEach.call(tabs, function (t) {
        var on = t === tab;
        t.classList.toggle("is-on", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
        var panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      });
    });
  });

  /* ── 复制命令 ─────────────────────────────────────────── */
  Array.prototype.forEach.call(document.querySelectorAll(".code"), function (box) {
    var btn = box.querySelector(".copy");
    var text = box.getAttribute("data-code") || "";
    if (!btn || !text) return;

    btn.addEventListener("click", function () {
      function done() {
        btn.textContent = "已复制";
        btn.classList.add("is-done");
        setTimeout(function () {
          btn.textContent = "复制";
          btn.classList.remove("is-done");
        }, 1600);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
      } else {
        fallback();
      }

      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { /* 忽略 */ }
        document.body.removeChild(ta);
      }
    });
  });

  /* ── 导航高亮 ─────────────────────────────────────────── */
  if ("IntersectionObserver" in window) {
    var links = Array.prototype.slice.call(document.querySelectorAll(".nav-links a[href^='#']"));
    var targets = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var i = targets.indexOf(en.target);
        if (i < 0) return;
        links.forEach(function (a, j) {
          a.style.color = j === i ? "var(--text)" : "";
        });
      });
    }, { rootMargin: "-20% 0px -70% 0px" });

    targets.forEach(function (t) { if (t) io.observe(t); });
  }
})();
