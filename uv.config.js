const basePath = location.pathname.replace(/\/[^/]*$/, "/");

self.__uv$config = {
  prefix: basePath + "uv/service/",
  encodeUrl: Ultraviolet.codec.xor.encode,
  decodeUrl: Ultraviolet.codec.xor.decode,
  handler: basePath + "uv.handler.js",
  client: basePath + "uv.client.js",
  bundle: basePath + "uv.bundle.js",
  config: basePath + "uv.config.js",
  sw: basePath + "uv.sw.js",
};
