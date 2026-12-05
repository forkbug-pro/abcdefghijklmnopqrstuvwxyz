const assetsPath = location.pathname.includes("/assets/")
  ? location.pathname.replace(/\/assets\/.*$/, "/assets/")
  : location.pathname.replace(/\/[^/]*$/, "/") + "assets/";

self.__uv$config = {
  prefix: assetsPath + "uv/service/",
  encodeUrl: Ultraviolet.codec.xor.encode,
  decodeUrl: Ultraviolet.codec.xor.decode,
  handler: assetsPath + "uv.handler.js",
  client: assetsPath + "uv.client.js",
  bundle: assetsPath + "uv.bundle.js",
  config: assetsPath + "uv.config.js",
  sw: assetsPath + "uv.sw.js",
};
