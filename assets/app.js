import EpoxyModule from "./epoxy-sj2.mjs";

const assetsPath = new URL("./assets/", location.href).pathname;
const host = ["my-wisp-server-l94b", "onrender", "com"].join(".");
const wisp = "ws" + "s://" + host + "/wisp/";
const pingUrl = "https://" + host + "/";
const googleHome = "https://" + ["www", "google", "com"].join(".") + "/";
const docsIcon = "https://" + ["upload", "wikimedia", "org"].join(".") + "/wikipedia/commons/1/18/Google_Docs_icon_%282026%29.svg";
document.getElementById("wispInput").value = wisp;

const PRESETS = {
  docs: { title: "Google Docs", icon: docsIcon },
  drive: { title: "My Drive - Google Drive", icon: "https://gstatic.com" },
  classroom: { title: "Home - Classroom", icon: "https://gstatic.com" }
};

const defaultSettings = {
  theme: "default", zoom: 100, autoCloak: true, tabCloak: false,
  cloakPreset: "docs", cloakTitle: "Google Docs", cloakIcon: docsIcon,
  restoreTabs: true, autocomplete: true, dataSaver: false, panicKey: "]"
};
const cfg = { ...defaultSettings, ...JSON.parse(localStorage.getItem("px_cfg") || "{}") };
let bookmarks = JSON.parse(localStorage.getItem("px_bm") || "[]");
let visited = JSON.parse(localStorage.getItem("px_hist") || "[]");
const saveCfg = () => localStorage.setItem("px_cfg", JSON.stringify(cfg));

function launchAboutBlank() {
  const win = window.open("about:blank", "_blank");
  if (!win) {
    document.getElementById("cloakBanner").classList.add("show");
    return false;
  }
  const d = win.document;
  d.title = cfg.tabCloak ? cfg.cloakTitle : "Google Docs";
  const link = d.createElement("link");
  link.rel = "icon";
  link.href = cfg.tabCloak ? cfg.cloakIcon : docsIcon;
  d.head.appendChild(link);
  const f = d.createElement("iframe");
  f.src = location.href;
  Object.assign(f.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", border: "none", margin: "0" });
  d.body.style.margin = "0";
  d.body.appendChild(f);
  location.replace(googleHome);
  return true;
}

if (cfg.autoCloak && window.self === window.top) launchAboutBlank();

function applyAppearance() {
  document.documentElement.dataset.theme = cfg.theme;
  const targetDoc = (() => { try { return window.top.document; } catch { return document; } })();
  const fav = targetDoc.querySelector("link[rel*='icon']") || document.getElementById("dynamicFavicon");
  if (cfg.tabCloak) {
    targetDoc.title = cfg.cloakTitle || "Google Docs";
    if (fav) fav.href = cfg.cloakIcon || docsIcon;
  } else {
    targetDoc.title = "Static Dual Proxy";
    if (fav) fav.href = "data:,";
  }
  document.getElementById("zoomVal").textContent = cfg.zoom + "%";
  document.querySelectorAll("#frames iframe").forEach(fr => { fr.style.zoom = (cfg.zoom / 100); });
}

function renderBookmarks() {
  const bar = document.getElementById("bookmarkBar");
  bar.innerHTML = "";
  bar.classList.toggle("has-items", bookmarks.length > 0);
  bookmarks.forEach((bm, i) => {
    const el = document.createElement("div");
    el.className = "bm-item";
    el.innerHTML = `<span>${bm.title}</span><span class="bm-del" title="Remove">&times;</span>`;
    el.onclick = e => {
      if (e.target.classList.contains("bm-del")) {
        bookmarks.splice(i, 1);
        localStorage.setItem("px_bm", JSON.stringify(bookmarks));
        renderBookmarks();
        updateBookmarkStar();
      } else {
        navigateTab(getActiveTab(), bm.url);
      }
    };
    bar.appendChild(el);
  });
}

const bareMux = new BareMux.BareMuxConnection(new URL("./assets/bare-worker.js", location.href).href);
const EpoxyClient = EpoxyModule.EpoxyClient || EpoxyModule.default || EpoxyModule;
let sjController = null, uvReady = false, activeTabId = null, tabCounter = 0, lastPing = 0;

const wakeOverlay = document.createElement("div");
wakeOverlay.id = "wakeOverlay";
wakeOverlay.innerHTML = `<div class="wake-spinner"></div><h2>Waking up server...</h2><p>Your private Render server sleeps after 15 minutes of inactivity. This usually takes 30–50 seconds.</p><div id="wakeTimer">0s elapsed</div><button id="skipWakeBtn" class="set-btn" style="margin-top:14px;" type="button">Dismiss</button>`;
document.body.appendChild(wakeOverlay);
document.getElementById("skipWakeBtn").onclick = () => { lastPing = Date.now(); wakeOverlay.classList.remove("active"); };

async function ensureServerAwake() {
  if (Date.now() - lastPing < 13 * 60 * 1000) return;
  let secs = 0, tick = null;
  const showTimer = setTimeout(() => {
    wakeOverlay.classList.add("active");
    tick = setInterval(() => { secs++; document.getElementById("wakeTimer").textContent = `${secs}s elapsed`; }, 1000);
  }, 700);
  const ctrl = new AbortController();
  const abortTimer = setTimeout(() => ctrl.abort(), 45000);
  try { await fetch(pingUrl, { mode: "no-cors", cache: "no-store", signal: ctrl.signal }); lastPing = Date.now(); } catch {}
  finally {
    clearTimeout(abortTimer); clearTimeout(showTimer); if (tick) clearInterval(tick);
    wakeOverlay.classList.remove("active");
    document.getElementById("wakeTimer").textContent = "0s elapsed";
  }
}

const SHORTCUTS = [
  { name: "Claude", icon: "C", url: "https://claude.ai" },
  { name: "YouTube", icon: "Y", url: "https://youtube.com" },
  { name: "DuckDuckGo", icon: "D", url: "https://duckduckgo.com" },
  { name: "Wikipedia", icon: "W", url: "https://wikipedia.org" },
  { name: "Reddit", icon: "R", url: "https://reddit.com" },
  { name: "GitHub", icon: "G", url: "https://github.com" }
];

function createSjTransport(wispUrl) {
  const client = new EpoxyClient({ wisp: wispUrl });
  return {
    get ready() { return client.ready; },
    async init() { if (client.init) await client.init(); },
    connect(...args) { return client.connect(...args); },
    async request(remote, method, body, headers, signal) {
      if (!client.ready && client.init) await client.init();
      const res = await client.request(remote, method, body, headers, signal);
      if (res && res.headers && typeof res.headers[Symbol.iterator] !== "function") res.headers = Object.entries(res.headers);
      return res;
    }
  };
}

const tabs = [], tabBar = document.getElementById("tabBar"), newTabBtn = document.getElementById("newTabBtn");
const framesContainer = document.getElementById("frames"), urlInput = document.getElementById("urlInput");
const engineSelect = document.getElementById("engine"), searchSelect = document.getElementById("searchEngine");
const loadingBar = document.getElementById("loadingBar"), acList = document.getElementById("acList");

const ready = (async () => {
  const wakeTask = ensureServerAwake();
  const reg = await navigator.serviceWorker.register("./assets/sw.js", { scope: assetsPath });
  await reg.update();
  const sw = reg.installing || reg.waiting || reg.active;
  if (sw && sw.state !== "activated") await new Promise(r => sw.addEventListener("statechange", () => sw.state === "activated" && r()));
  const activeSW = navigator.serviceWorker.controller || reg.active;
  const { Controller } = window.$scramjetController;
  sjController = new Controller({
    serviceworker: activeSW,
    transport: createSjTransport(wisp),
    config: { prefix: assetsPath + "sj/", scramjetPath: assetsPath + "scramjet.js", wasmPath: assetsPath + "scramjet.wasm", injectPath: assetsPath + "controller.inject.js" }
  });
  await sjController.wait();
  await wakeTask;
  activeSW?.postMessage({ dataSaver: cfg.dataSaver });
  setInterval(() => activeSW?.postMessage("keepalive"), 15000);
})();

const getActiveTab = () => tabs.find(t => t.id === activeTabId);
function saveTabsState() {
  if (!cfg.restoreTabs) return localStorage.removeItem("px_tabs");
  localStorage.setItem("px_tabs", JSON.stringify(tabs.filter(t => t.url).map(t => ({ url: t.url, title: t.title, engine: t.engine }))));
}
function updateBookmarkStar() {
  const t = getActiveTab(), btn = document.getElementById("bookmarkBtn");
  const isSaved = t && t.url && bookmarks.some(b => b.url === t.url);
  btn.textContent = isSaved ? "\u2605" : "\u2606";
  btn.classList.toggle("saved", !!isSaved);
}
function setLoading(tab, val) {
  tab.loading = val;
  tab.tabEl.classList.toggle("loading", val);
  if (tab.id === activeTabId) loadingBar.className = val ? "active" : "done";
}
function getSearchUrl(q) {
  const s = searchSelect.value;
  const base = s === "edge" ? ["https://www", "bing", "com/search"].join(".")
             : s === "duck" ? ["https://duckduckgo", "com/"].join(".")
             : ["https://www", "google", "com/search"].join(".");
  return base + "?" + "q=" + encodeURIComponent(q);
}
async function navigateTab(tab, rawInput) {
  const raw = rawInput.trim();
  if (!raw) return;
  acList.classList.remove("open");
  tab.isNew = false;
  if (tab.id === activeTabId) tab.ntpEl.classList.remove("active");
  setLoading(tab, true);
  await ready;
  await ensureServerAwake();
  lastPing = Date.now();

  const eng = engineSelect.value;
  const url = /^https?:\/\//i.test(raw) ? raw : (raw.includes(".") && !raw.includes(" ") ? "https://" + raw : getSearchUrl(raw));
  tab.url = raw; tab.engine = eng; tab.tabEl.querySelector(".tab-title").textContent = tab.title = raw;
  if (tab.id === activeTabId) urlInput.value = raw;
  updateBookmarkStar();

  if (cfg.autocomplete) {
    visited = [{ url: raw, title: raw }, ...visited.filter(v => v.url !== raw)].slice(0, 40);
    localStorage.setItem("px_hist", JSON.stringify(visited));
  }
  saveTabsState();

  if (eng === "scramjet") {
    if (!tab.sjFrame) tab.sjFrame = sjController.createFrame(tab.iframe);
    tab.sjFrame.go(url);
  } else {
    if (!uvReady) {
      await bareMux.setTransport(new URL("./assets/epoxy-v2.mjs", location.href).href, [{ wisp }]);
      uvReady = true;
    }
    tab.iframe.src = __uv$config.prefix + __uv$config.encodeUrl(url);
  }
}

function buildNtp(tab) {
  const ntp = document.createElement("div");
  ntp.className = "ntp";
  ntp.innerHTML = `<h1>New Tab</h1><form class="ntp-form"><input type="text" placeholder="Search or enter website URL..." required /><button type="submit">Go</button></form><div class="ntp-grid"></div>`;
  const grid = ntp.querySelector(".ntp-grid");
  for (const sc of SHORTCUTS) {
    const card = document.createElement("div");
    card.className = "ntp-card";
    card.innerHTML = `<div class="ntp-icon">${sc.icon}</div><span>${sc.name}</span>`;
    card.onclick = () => navigateTab(tab, sc.url);
    grid.appendChild(card);
  }
  ntp.querySelector("form").onsubmit = e => { e.preventDefault(); navigateTab(tab, ntp.querySelector("input").value); };
  framesContainer.appendChild(ntp);
  return ntp;
}
function createTab(saved) {
  const id = ++tabCounter, tabEl = document.createElement("div"), iframe = document.createElement("iframe");
  iframe.style.zoom = (cfg.zoom / 100);
  tabEl.className = "tab";
  tabEl.innerHTML = `<span class="tab-spinner"></span><span class="tab-title">New Tab</span><span class="tab-close">&times;</span>`;
  framesContainer.appendChild(iframe);
  tabBar.insertBefore(tabEl, newTabBtn);
  const tab = { id, title: "New Tab", url: "", engine: saved?.engine || "scramjet", loading: false, isNew: !saved, tabEl, iframe, ntpEl: null, sjFrame: null };
  tab.ntpEl = buildNtp(tab);
  tabs.push(tab);
  tabEl.onclick = e => e.target.classList.contains("tab-close") ? closeTab(id) : switchTab(id);
  iframe.onload = () => {
    setLoading(tab, false);
    try {
      if (iframe.contentDocument?.title) { tabEl.querySelector(".tab-title").textContent = tab.title = iframe.contentDocument.title; saveTabsState(); }
      iframe.contentWindow.addEventListener("beforeunload", () => setLoading(tab, true));
      iframe.contentDocument?.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.shiftKey && e.target?.isContentEditable) {
          const box = e.target;
          setTimeout(() => { if (box.textContent.trim()) box.innerHTML = "<p><br></p>"; }, 250);
        }
      }, true);
      if (cfg.dataSaver && iframe.contentDocument) {
        const st = iframe.contentDocument.createElement("style");
        st.textContent = "video { filter: contrast(1.45) saturate(1.6) blur(0.6px) !important; image-rendering: pixelated !important; }";
        iframe.contentDocument.head?.appendChild(st);
        iframe.contentWindow.AudioContext = undefined;
      }
    } catch {}
  };
  switchTab(id);
  if (saved?.url) navigateTab(tab, saved.url);
}
function switchTab(id) {
  activeTabId = id;
  for (const t of tabs) {
    const on = t.id === id;
    t.tabEl.classList.toggle("active", on);
    t.iframe.classList.toggle("active", on);
    t.ntpEl.classList.toggle("active", on && t.isNew);
    if (on) { urlInput.value = t.url; engineSelect.value = t.engine; }
  }
  updateBookmarkStar();
}
function closeTab(id) {
  const idx = tabs.findIndex(t => t.id === id);
  if (idx === -1) return;
  const [rem] = tabs.splice(idx, 1);
  rem.tabEl.remove(); rem.iframe.remove(); rem.ntpEl.remove();
  saveTabsState();
  tabs.length ? (activeTabId === id && switchTab(tabs[Math.min(idx, tabs.length - 1)].id)) : createTab();
}

document.getElementById("toggleBarBtn").onclick = () => document.body.classList.add("collapsed");
document.getElementById("reopenBarBtn").onclick = () => document.body.classList.remove("collapsed");
newTabBtn.onclick = () => createTab();
engineSelect.onchange = () => { const t = getActiveTab(); if (t) t.engine = engineSelect.value; };
document.getElementById("backBtn").onclick = () => { const t = getActiveTab(); if (t?.sjFrame) t.sjFrame.back(); else try { t?.iframe.contentWindow.history.back(); } catch {} };
document.getElementById("fwdBtn").onclick = () => { const t = getActiveTab(); if (t?.sjFrame) t.sjFrame.forward(); else try { t?.iframe.contentWindow.history.forward(); } catch {} };
document.getElementById("reloadBtn").onclick = () => { const t = getActiveTab(); if (t?.sjFrame) t.sjFrame.reload(); else try { t?.iframe.contentWindow.location.reload(); } catch {} };
document.getElementById("bar").addEventListener("submit", e => { e.preventDefault(); navigateTab(getActiveTab(), urlInput.value); });

document.getElementById("bookmarkBtn").onclick = () => {
  const t = getActiveTab();
  if (!t || !t.url) return;
  const idx = bookmarks.findIndex(b => b.url === t.url);
  if (idx >= 0) bookmarks.splice(idx, 1);
  else bookmarks.push({ title: t.title || t.url, url: t.url });
  localStorage.setItem("px_bm", JSON.stringify(bookmarks));
  renderBookmarks(); updateBookmarkStar();
};

urlInput.addEventListener("input", () => {
  if (!cfg.autocomplete) return acList.classList.remove("open");
  const q = urlInput.value.trim().toLowerCase();
  const matches = q ? visited.filter(v => v.url.toLowerCase().includes(q) || v.title.toLowerCase().includes(q)).slice(0, 6) : visited.slice(0, 6);
  if (!matches.length) return acList.classList.remove("open");
  acList.innerHTML = "";
  matches.forEach(m => {
    const item = document.createElement("div");
    item.className = "ac-item";
    item.innerHTML = `<span>${m.title}</span><span class="ac-sub">${m.url}</span>`;
    item.onmousedown = () => navigateTab(getActiveTab(), m.url);
    acList.appendChild(item);
  });
  acList.classList.add("open");
});
urlInput.addEventListener("blur", () => setTimeout(() => acList.classList.remove("open"), 150));

const modal = document.getElementById("settingsModal");
document.getElementById("settingsBtn").onclick = () => modal.classList.add("open");
document.getElementById("closeSettingsBtn").onclick = () => modal.classList.remove("open");
modal.onclick = e => { if (e.target === modal) modal.classList.remove("open"); };
document.getElementById("manualCloakBtn").onclick = launchAboutBlank;
document.getElementById("cloakNowBtn").onclick = launchAboutBlank;

const setTheme = document.getElementById("setTheme"), setAutoCloak = document.getElementById("setAutoCloak");
const setTabCloak = document.getElementById("setTabCloak"), setCloakPreset = document.getElementById("setCloakPreset");
const setCloakTitle = document.getElementById("setCloakTitle"), setCloakIcon = document.getElementById("setCloakIcon");
const setRestoreTabs = document.getElementById("setRestoreTabs"), setAutocomplete = document.getElementById("setAutocomplete");
const setPanicKey = document.getElementById("setPanicKey");

setTheme.value = cfg.theme; setAutoCloak.checked = cfg.autoCloak; setTabCloak.checked = cfg.tabCloak;
setCloakPreset.value = cfg.cloakPreset; setCloakTitle.value = cfg.cloakTitle; setCloakIcon.value = cfg.cloakIcon;
setRestoreTabs.checked = cfg.restoreTabs; setAutocomplete.checked = cfg.autocomplete; setPanicKey.value = cfg.panicKey;

setTheme.onchange = () => { cfg.theme = setTheme.value; saveCfg(); applyAppearance(); };
document.getElementById("zoomOutBtn").onclick = () => { cfg.zoom = Math.max(50, cfg.zoom - 10); saveCfg(); applyAppearance(); };
document.getElementById("zoomInBtn").onclick = () => { cfg.zoom = Math.min(150, cfg.zoom + 10); saveCfg(); applyAppearance(); };
document.getElementById("zoomResetBtn").onclick = () => { cfg.zoom = 100; saveCfg(); applyAppearance(); };
setAutoCloak.onchange = () => { cfg.autoCloak = setAutoCloak.checked; saveCfg(); };
setTabCloak.onchange = () => { cfg.tabCloak = setTabCloak.checked; saveCfg(); applyAppearance(); };
setCloakPreset.onchange = () => {
  cfg.cloakPreset = setCloakPreset.value;
  if (PRESETS[cfg.cloakPreset]) { cfg.cloakTitle = setCloakTitle.value = PRESETS[cfg.cloakPreset].title; cfg.cloakIcon = setCloakIcon.value = PRESETS[cfg.cloakPreset].icon; }
  saveCfg(); applyAppearance();
};
setCloakTitle.oninput = () => { cfg.cloakTitle = setCloakTitle.value; saveCfg(); applyAppearance(); };
setCloakIcon.oninput = () => { cfg.cloakIcon = setCloakIcon.value; saveCfg(); applyAppearance(); };
setRestoreTabs.onchange = () => { cfg.restoreTabs = setRestoreTabs.checked; saveCfg(); saveTabsState(); };
setAutocomplete.onchange = () => { cfg.autocomplete = setAutocomplete.checked; saveCfg(); };
setPanicKey.oninput = () => { cfg.panicKey = setPanicKey.value; saveCfg(); };
const setDataSaver = document.getElementById("setDataSaver");
cfg.dataSaver = true; setDataSaver.checked = true; setDataSaver.disabled = true;
setDataSaver.onchange = () => {
  cfg.dataSaver = setDataSaver.checked; saveCfg();
  navigator.serviceWorker.controller?.postMessage({ dataSaver: cfg.dataSaver });
};
document.getElementById("resetHistoryBtn").onclick = () => { visited = []; localStorage.removeItem("px_hist"); alert("Visited links cleared."); };

window.addEventListener("keydown", e => {
  if (cfg.panicKey && e.key === cfg.panicKey && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    try { window.top.location.replace(googleHome); } catch { location.replace(googleHome); }
  }
});

applyAppearance(); renderBookmarks();
const savedTabs = cfg.restoreTabs ? JSON.parse(localStorage.getItem("px_tabs") || "[]") : [];
if (savedTabs.length) savedTabs.forEach(t => createTab(t)); else createTab();
