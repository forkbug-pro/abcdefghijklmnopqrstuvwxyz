const assetsPath = new URL("./assets/", location.href).pathname;
const { ScramjetController } = $scramjetLoadController();
const scramjet = new ScramjetController({
  prefix: assetsPath + "scramjet/",
  files: { wasm: assetsPath + "scramjet.wasm.wasm", all: assetsPath + "scramjet.all.js", sync: assetsPath + "scramjet.sync.js" }
});
const connection = new BareMux.BareMuxConnection(new URL("./assets/bare-worker.js", location.href).href);
let currentWisp = "", activeTabId = null, tabCounter = 0;
const tabs = [], tabBar = document.getElementById("tabBar"), newTabBtn = document.getElementById("newTabBtn");
const framesContainer = document.getElementById("frames"), urlInput = document.getElementById("urlInput");
const engineSelect = document.getElementById("engine"), searchSelect = document.getElementById("searchEngine");
const loadingBar = document.getElementById("loadingBar");

const ready = (async () => {
  await scramjet.init();
  const reg = await navigator.serviceWorker.register("./assets/sw.js", { scope: assetsPath });
  await reg.update();
  const sw = reg.installing || reg.waiting || reg.active;
  if (sw && sw.state !== "activated") await new Promise(r => sw.addEventListener("statechange", () => sw.state === "activated" && r()));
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
  const tab = { id, title: "New Tab", url: "", engine: "scramjet", loading: false, tabEl, iframe };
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
document.getElementById("backBtn").onclick = () => { try { getActiveTab()?.iframe.contentWindow.history.back(); } catch {} };
document.getElementById("fwdBtn").onclick = () => { try { getActiveTab()?.iframe.contentWindow.history.forward(); } catch {} };
document.getElementById("reloadBtn").onclick = () => { try { getActiveTab()?.iframe.contentWindow.location.reload(); } catch {} };

function getSearchUrl(query) {
  const s = searchSelect.value;
  const base = s === "edge" ? ["https://www", "bing", "com/search"].join(".")
             : s === "duck" ? ["https://duckduckgo", "com/"].join(".")
             : ["https://www", "google", "com/search"].join(".");
  return base + "?" + "q=" + encodeURIComponent(query);
}

document.getElementById("bar").addEventListener("submit", async e => {
  e.preventDefault();
  const tab = getActiveTab();
  setLoading(tab, true);
  await ready;
  const wisp = "ws" + "s://" + ["my-wisp-server-l94b", "onrender", "com"].join(".") + "/wisp/"; document.getElementById("wispInput").value = wisp;
  if (wisp !== currentWisp) {
    await connection.setTransport(new URL("./assets/epoxy-v2.mjs", location.href).href, [{ wisp }]);
    currentWisp = wisp;
  }
  const raw = urlInput.value.trim(), eng = engineSelect.value;
  const url = /^https?:\/\//i.test(raw) ? raw : (raw.includes(".") && !raw.includes(" ") ? "https://" + raw : getSearchUrl(raw));
  tab.url = raw; tab.engine = eng; tab.tabEl.querySelector(".tab-title").textContent = tab.title = raw;
  tab.iframe.src = eng === "scramjet" ? scramjet.encodeUrl(url) : __uv$config.prefix + __uv$config.encodeUrl(url);
});
createTab();
