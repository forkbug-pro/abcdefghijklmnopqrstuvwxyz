import EpoxyModule from "./epoxy-sj2.mjs";

const assetsPath = new URL("./assets/", location.href).pathname;
const wisp = "ws" + "s://" + ["my-wisp-server-l94b", "onrender", "com"].join(".") + "/wisp/";
document.getElementById("wispInput").value = wisp;

const bareMux = new BareMux.BareMuxConnection(new URL("./assets/bare-worker.js", location.href).href);
const EpoxyClient = EpoxyModule.EpoxyClient || EpoxyModule.default || EpoxyModule;
let sjController = null, uvReady = false, activeTabId = null, tabCounter = 0;

function createSjTransport(wispUrl) {
  const client = new EpoxyClient({ wisp: wispUrl });
  return {
    get ready() { return client.ready; },
    async init() { if (client.init) await client.init(); },
    connect(...args) { return client.connect(...args); },
    async request(remote, method, body, headers, signal) {
      if (!client.ready && client.init) await client.init();
      const res = await client.request(remote, method, body, headers, signal);
      if (res && res.headers && typeof res.headers[Symbol.iterator] !== "function") {
        res.headers = Object.entries(res.headers);
      }
      return res;
    }
  };
}

const tabs = [], tabBar = document.getElementById("tabBar"), newTabBtn = document.getElementById("newTabBtn");
const framesContainer = document.getElementById("frames"), urlInput = document.getElementById("urlInput");
const engineSelect = document.getElementById("engine"), searchSelect = document.getElementById("searchEngine");
const loadingBar = document.getElementById("loadingBar");

const ready = (async () => {
  const reg = await navigator.serviceWorker.register("./assets/sw.js", { scope: assetsPath });
  await reg.update();
  const sw = reg.installing || reg.waiting || reg.active;
  if (sw && sw.state !== "activated") await new Promise(r => sw.addEventListener("statechange", () => sw.state === "activated" && r()));

  const activeSW = navigator.serviceWorker.controller || reg.active;
  const { Controller } = window.$scramjetController;
  sjController = new Controller({
    serviceworker: activeSW,
    transport: createSjTransport(wisp),
    config: {
      prefix: assetsPath + "sj/",
      scramjetPath: assetsPath + "scramjet.js",
      wasmPath: assetsPath + "scramjet.wasm",
      injectPath: assetsPath + "controller.inject.js"
    }
  });
  await sjController.wait();
  setInterval(() => activeSW?.postMessage("keepalive"), 15000);
})();

document.getElementById("toggleBarBtn").onclick = () => document.body.classList.add("collapsed");
document.getElementById("reopenBarBtn").onclick = () => document.body.classList.remove("collapsed");

const getActiveTab = () => tabs.find(t => t.id === activeTabId);
function setLoading(tab, val) {
  tab.loading = val;
  tab.tabEl.classList.toggle("loading", val);
  if (tab.id === activeTabId) loadingBar.className = val ? "active" : "done";
}
function createTab() {
  const id = ++tabCounter, tabEl = document.createElement("div"), iframe = document.createElement("iframe");
  tabEl.className = "tab";
  tabEl.innerHTML = `<span class="tab-spinner"></span><span class="tab-title">New Tab</span><span class="tab-close">&times;</span>`;
  framesContainer.appendChild(iframe);
  tabBar.insertBefore(tabEl, newTabBtn);
  const tab = { id, title: "New Tab", url: "", engine: "scramjet", loading: false, tabEl, iframe, sjFrame: null };
  tabs.push(tab);
  tabEl.onclick = e => e.target.classList.contains("tab-close") ? closeTab(id) : switchTab(id);
  iframe.onload = () => {
    setLoading(tab, false);
    try {
      if (iframe.contentDocument?.title) tabEl.querySelector(".tab-title").textContent = tab.title = iframe.contentDocument.title;
      iframe.contentWindow.addEventListener("beforeunload", () => setLoading(tab, true));
    } catch {}
  };
  switchTab(id);
}
function switchTab(id) {
  activeTabId = id;
  for (const t of tabs) {
    const on = t.id === id;
    t.tabEl.classList.toggle("active", on);
    t.iframe.classList.toggle("active", on);
    if (on) { urlInput.value = t.url; engineSelect.value = t.engine; }
  }
}
function closeTab(id) {
  const idx = tabs.findIndex(t => t.id === id);
  if (idx === -1) return;
  const [rem] = tabs.splice(idx, 1);
  rem.tabEl.remove(); rem.iframe.remove();
  tabs.length ? (activeTabId === id && switchTab(tabs[Math.min(idx, tabs.length - 1)].id)) : createTab();
}
newTabBtn.onclick = () => { createTab(); urlInput.focus(); };
engineSelect.onchange = () => { const t = getActiveTab(); if (t) t.engine = engineSelect.value; };
document.getElementById("backBtn").onclick = () => { const t = getActiveTab(); if (t?.sjFrame) t.sjFrame.back(); else try { t?.iframe.contentWindow.history.back(); } catch {} };
document.getElementById("fwdBtn").onclick = () => { const t = getActiveTab(); if (t?.sjFrame) t.sjFrame.forward(); else try { t?.iframe.contentWindow.history.forward(); } catch {} };
document.getElementById("reloadBtn").onclick = () => { const t = getActiveTab(); if (t?.sjFrame) t.sjFrame.reload(); else try { t?.iframe.contentWindow.location.reload(); } catch {} };

function getSearchUrl(q) {
  const s = searchSelect.value;
  const base = s === "edge" ? ["https://www", "bing", "com/search"].join(".")
             : s === "duck" ? ["https://duckduckgo", "com/"].join(".")
             : ["https://www", "google", "com/search"].join(".");
  return base + "?" + "q=" + encodeURIComponent(q);
}

document.getElementById("bar").addEventListener("submit", async e => {
  e.preventDefault();
  const tab = getActiveTab();
  setLoading(tab, true);
  await ready;

  const raw = urlInput.value.trim(), eng = engineSelect.value;
  const url = /^https?:\/\//i.test(raw) ? raw : (raw.includes(".") && !raw.includes(" ") ? "https://" + raw : getSearchUrl(raw));
  tab.url = raw; tab.engine = eng; tab.tabEl.querySelector(".tab-title").textContent = tab.title = raw;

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
});
createTab();
