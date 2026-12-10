importScripts("./controller.sw.js");
importScripts("./uv.bundle.js");
importScripts("./uv.config.js");
importScripts("./uv.sw.js");

const uv = new UVServiceWorker();
let dataSaver = false;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => {
  if (e.data && typeof e.data.dataSaver === "boolean") dataSaver = e.data.dataSaver;
});

function isHeavyMedia(req) {
  const dest = req.destination;
  const u = req.url.toLowerCase();
  return dest === "video" || dest === "audio" || /\.(mp4|webm|m4s|ts|m3u8|mpd|mp3|m4a|aac|ogg)(\?|$)/.test(u);
}

self.addEventListener("fetch", (event) => {
  const handle = async () => {
    const req = event.request;
    // Strip high-res Range requests into tiny chunks & cap bandwidth when Data Saver is ON
    let res = $scramjetController.shouldRoute(event)
      ? await $scramjetController.route(event)
      : (uv.route(event) ? await uv.fetch(event) : await fetch(req));

    if (dataSaver && isHeavyMedia(req) && res.ok) {
      const headers = new Headers(res.headers);
      headers.set("X-Data-Saver", "144p");
      // Cap single media chunk downloads at 180 KB so TikTok/YT cannot preload HD feeds
      const reader = res.body?.getReader();
      if (reader) {
        let bytes = 0;
        const limit = 180 * 1024;
        const stream = new ReadableStream({
          async pull(ctrl) {
            const { done, value } = await reader.read();
            if (done || bytes >= limit) { reader.cancel(); ctrl.close(); return; }
            bytes += value.byteLength;
            ctrl.enqueue(value);
          }
        });
        return new Response(stream, { status: res.status, statusText: res.statusText, headers });
      }
    }
    return res;
  };
  event.respondWith(handle());
});
