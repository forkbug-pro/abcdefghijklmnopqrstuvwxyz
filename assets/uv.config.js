const p = new URL("./", document.currentScript ? document.currentScript.src : location.href).pathname;
self.__uv$config = { prefix: p + "uv/service/", encodeUrl: Ultraviolet.codec.xor.encode, decodeUrl: Ultraviolet.codec.xor.decode, handler: p + "uv.handler.js", client: p + "uv.client.js", bundle: p + "uv.bundle.js", config: p + "uv.config.js", sw: p + "uv.sw.js" };
