"use strict";
const assert = require("node:assert/strict");
if (!globalThis.crypto?.subtle) throw new Error("WebCrypto is unavailable in this Node runtime.");
const vault = require("../crypto-core.js");

(async () => {
  const oldPin = "4826";
  const newPin = "7319";
  const recoveryKey = "ABCD-EFGH-JKLM-NPQR-STUV";
  const created = await vault.createVault(oldPin, recoveryKey, null);
  const conversations = [{ id: "chat-1", title: "Migration test", messages: [{ role: "user", content: "Preserve this chat" }] }];
  const memories = [{ id: "memory-1", text: "Keep this memory" }];
  const backup = await vault.encryptBackup(created.dek, conversations, memories);
  backup.vaultRecovery = { schema: 1, envelope: created.metadata.envelopes.recovery };

  const recoveryMetadata = { schema: 1, envelopes: { recovery: backup.vaultRecovery.envelope } };
  const restoredDek = await vault.unlockVault(recoveryKey, recoveryMetadata, "recovery");
  assert.deepEqual([...restoredDek], [...created.dek]);

  const nextMetadata = await vault.addUnlockMethod(restoredDek, recoveryMetadata, newPin, "pin");
  const nextDek = await vault.unlockVault(newPin, nextMetadata, "pin");
  assert.deepEqual([...nextDek], [...created.dek]);

  const restored = await vault.decryptBackup(nextDek, backup);
  assert.deepEqual(restored.conversations, conversations);
  assert.deepEqual(restored.memories, memories);

  await assert.rejects(() => vault.unlockVault("WRONG-RECOVERY-KEY", recoveryMetadata, "recovery"));
  await assert.rejects(() => vault.unlockVault("0000", nextMetadata, "pin"));

  const record = await vault.encryptRecord(nextDek, "conversations", "chat-1", conversations[0]);
  assert.deepEqual(await vault.decryptRecord(nextDek, "conversations", record), conversations[0]);
  console.log("PASS: encrypted portable backup, recovery-key unwrap, new-device PIN rewrap, wrong-key rejection, record integrity.");
})().catch(error => { console.error(error); process.exitCode = 1; });
