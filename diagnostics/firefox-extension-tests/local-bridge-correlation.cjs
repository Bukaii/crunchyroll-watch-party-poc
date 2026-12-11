"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

async function verify(folderName, apiName) {
  let messageHandler;
  const posted = [];
  const window = {
    location: { origin: "http://127.0.0.1:8080", pathname: "/web/player.html" },
    addEventListener(type, handler) {
      if (type === "message") messageHandler = handler;
    },
    postMessage(message, origin) {
      posted.push({ message, origin });
    },
  };
  const runtime = {
    async sendMessage() {
      return {
        ok: true,
        status: 206,
        bodyBase64: "c2VnbWVudA==",
        requestId: "websocket-provider-request-id",
      };
    },
  };
  const context = vm.createContext({ window, [apiName]: { runtime }, Set, Map, Promise, setTimeout, clearTimeout });
  const source = fs.readFileSync(path.join(__dirname, "..", "..", "extension", folderName, "local-bridge.js"), "utf8");
  vm.runInContext(source, context);

  await messageHandler({
    source: window,
    origin: "http://127.0.0.1:8080",
    data: {
      type: "CR_LOCAL_BRIDGE_ROOM_RESOURCE",
      requestId: "local-window-request-id",
      roomCode: "ABC123",
    },
  });

  assert.equal(posted.length, 1, folderName + ": exactly one bridge response");
  assert.equal(posted[0].message.requestId, "local-window-request-id", folderName + ": local correlation ID must be preserved");
  assert.equal(posted[0].message.providerRequestId, "websocket-provider-request-id", folderName + ": provider request ID must remain available separately");
  assert.equal(posted[0].message.type, "CR_LOCAL_BRIDGE_ROOM_RESOURCE_RESULT");
  assert.equal(posted[0].message.bodyBase64, "c2VnbWVudA==");
}

(async () => {
  await verify("firefox", "browser");
  await verify("chrome", "chrome");
  console.log("local bridge request correlation: Firefox and Chrome passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
