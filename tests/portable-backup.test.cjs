"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { IDBFactory } = require("fake-indexeddb");
if (!globalThis.crypto?.subtle) throw new Error("WebCrypto is unavailable in this Node runtime.");
const cryptoCore = require("../crypto-core.js");
const storageSource = fs.readFileSync(require.resolve("../vault-storage.js"), "utf8");

function makeDevice() {
  const window = { MANTRA_VAULT_CRYPTO: cryptoCore };
  const context = {
    window, indexedDB: new IDBFactory(), crypto: globalThis.crypto,
    TextEncoder, TextDecoder, Uint8Array, Date, Promise, JSON, Error,
    structuredClone, setTimeout, clearTimeout, btoa, atob
  };
  context.globalThis = context;
  vm.runInNewContext(storageSource, context, { filename: "vault-storage.js" });
  return window.MANTRA_VAULT;
}

(async () => {
  const oldDevice = makeDevice();
  await oldDevice.init();
  await oldDevice.activate("4826", "ABCD-EFGH-JKLM-NPQR-STUV", null);
  const conversations = [{ id: "chat-1", title: "Migration test", messages: [{ role: "user", content: "Preserve this chat" }] }];
  const memories = [{ id: "memory-1", text: "Keep this memory", createdAt: "2026-12-11T00:00:00.000Z" }];
  await oldDevice.put("conversations", conversations[0]);
  await oldDevice.put("memories", memories[0]);
  const backup = await oldDevice.makeBackup();
  assert.equal(backup.vaultRecovery?.schema, 1, "portable recovery envelope is exported");

  const newDevice = makeDevice();
  await newDevice.init();
  const restoredCounts = await newDevice.restorePortableBackup(backup, "ABCD-EFGH-JKLM-NPQR-STUV", "7319");
  assert.deepEqual(JSON.parse(JSON.stringify(restoredCounts)), { conversations: 1, memories: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(await newDevice.all("conversations"))), conversations);
  assert.deepEqual(JSON.parse(JSON.stringify(await newDevice.all("memories"))), memories);

  newDevice.lock();
  await newDevice.unlock("7319", "pin");
  assert.deepEqual(JSON.parse(JSON.stringify(await newDevice.all("conversations"))), conversations);
  assert.deepEqual(JSON.parse(JSON.stringify(await newDevice.all("memories"))), memories);

  const badDevice = makeDevice();
  await badDevice.init();
  await assert.rejects(() => badDevice.restorePortableBackup(backup, "WRONG-RECOVERY-KEY", "7319"));
  console.log("PASS: IndexedDB cross-device restore, recovery-key unwrap, new-device PIN rewrap, reload unlock, and wrong-key rejection.");
})().catch(error => { console.error(error); process.exitCode = 1; });
