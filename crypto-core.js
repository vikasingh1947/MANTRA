/* MANTRA AI Phase 4 vault core. Browser WebCrypto + Node WebCrypto compatible. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MANTRA_VAULT_CRYPTO = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const ITERATIONS = 310000;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const cryptoApi = () => {
    if (globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto;
    throw new Error("WebCrypto is required (HTTPS or localhost).");
  };
  const bytes = n => cryptoApi().getRandomValues(new Uint8Array(n));
  const b64 = b => {
    if (typeof Buffer !== "undefined") return Buffer.from(b).toString("base64");
    let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s);
  };
  const unb64 = s => {
    if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(s, "base64"));
    return Uint8Array.from(atob(s), c => c.charCodeAt(0));
  };
  const json = value => encoder.encode(JSON.stringify(value));
  async function deriveWrappingKey(secret, salt) {
    if (typeof secret !== "string" || secret.length < 4) throw new Error("Unlock secret is too short.");
    const material = await cryptoApi().subtle.importKey("raw", encoder.encode(secret), "PBKDF2", false, ["deriveKey"]);
    return cryptoApi().subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
      material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
    );
  }
  async function wrapDek(dek, secret, method) {
    const salt = bytes(16), iv = bytes(12), key = await deriveWrappingKey(secret, salt);
    const wrapped = await cryptoApi().subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode("MANTRA-DEK-v1:" + method) }, key, dek);
    return { method, kdf: "PBKDF2-SHA256", iterations: ITERATIONS, salt: b64(salt), iv: b64(iv), wrapped: b64(new Uint8Array(wrapped)) };
  }
  async function unwrapDek(envelope, secret, method) {
    if (!envelope || envelope.method !== method || envelope.kdf !== "PBKDF2-SHA256" || envelope.iterations !== ITERATIONS) throw new Error("Unsupported vault envelope.");
    const key = await deriveWrappingKey(secret, unb64(envelope.salt));
    const raw = await cryptoApi().subtle.decrypt(
      { name: "AES-GCM", iv: unb64(envelope.iv), additionalData: encoder.encode("MANTRA-DEK-v1:" + method) },
      key, unb64(envelope.wrapped)
    );
    return new Uint8Array(raw);
  }
  async function createVault(pin, recoveryKey, pattern) {
    const dek = bytes(32);
    const envelopes = { pin: await wrapDek(dek, pin, "pin"), recovery: await wrapDek(dek, recoveryKey, "recovery") };
    if (pattern) envelopes.pattern = await wrapDek(dek, pattern, "pattern");
    return { dek, metadata: { schema: 1, algorithm: "AES-256-GCM", createdAt: new Date().toISOString(), envelopes } };
  }
  async function unlockVault(secret, metadata, method) {
    if (!metadata || metadata.schema !== 1 || !metadata.envelopes) throw new Error("Vault metadata is invalid.");
    const envelope = metadata.envelopes[method];
    if (!envelope) throw new Error("This unlock method is not enabled.");
    return unwrapDek(envelope, secret, method);
  }
  async function addUnlockMethod(dek, metadata, secret, method) {
    if (!["pin", "recovery", "pattern"].includes(method)) throw new Error("Unknown unlock method.");
    const next = structuredClone(metadata);
    next.envelopes[method] = await wrapDek(dek, secret, method);
    return next;
  }
  function removeUnlockMethod(metadata, method) {
    if (!["pattern"].includes(method)) throw new Error("PIN and Recovery Key cannot be removed.");
    const next = structuredClone(metadata);
    delete next.envelopes[method];
    return next;
  }
  async function encryptRecord(dek, store, id, value) {
    const iv = bytes(12);
    const key = await cryptoApi().subtle.importKey("raw", dek, "AES-GCM", false, ["encrypt"]);
    const aad = encoder.encode("MANTRA-RECORD-v1:" + store + ":" + id);
    const cipher = await cryptoApi().subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, json(value));
    return { id, _vault: 1, store, iv: b64(iv), ciphertext: b64(new Uint8Array(cipher)) };
  }
  async function decryptRecord(dek, store, record) {
    if (!record || record._vault !== 1 || record.store !== store) throw new Error("Encrypted record metadata mismatch.");
    const key = await cryptoApi().subtle.importKey("raw", dek, "AES-GCM", false, ["decrypt"]);
    const aad = encoder.encode("MANTRA-RECORD-v1:" + store + ":" + record.id);
    const plain = await cryptoApi().subtle.decrypt({ name: "AES-GCM", iv: unb64(record.iv), additionalData: aad }, key, unb64(record.ciphertext));
    return JSON.parse(decoder.decode(plain));
  }
  async function encryptBackup(dek, conversations, memories) {
    const payload = { app: "MANTRA AI", formatVersion: 2, exportedAt: new Date().toISOString(), conversations, memories };
    const iv = bytes(12), key = await cryptoApi().subtle.importKey("raw", dek, "AES-GCM", false, ["encrypt"]);
    const aad = encoder.encode("MANTRA-BACKUP-v2");
    const ciphertext = await cryptoApi().subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, json(payload));
    return { app: "MANTRA AI", formatVersion: 2, encryption: "AES-256-GCM", iv: b64(iv), ciphertext: b64(new Uint8Array(ciphertext)) };
  }
  async function decryptBackup(dek, backup) {
    if (!backup || backup.app !== "MANTRA AI" || backup.formatVersion !== 2 || backup.encryption !== "AES-256-GCM") throw new Error("Not an encrypted MANTRA v2 backup.");
    const key = await cryptoApi().subtle.importKey("raw", dek, "AES-GCM", false, ["decrypt"]);
    const plain = await cryptoApi().subtle.decrypt({ name: "AES-GCM", iv: unb64(backup.iv), additionalData: encoder.encode("MANTRA-BACKUP-v2") }, key, unb64(backup.ciphertext));
    const result = JSON.parse(decoder.decode(plain));
    if (result.app !== "MANTRA AI" || result.formatVersion !== 2 || !Array.isArray(result.conversations) || !Array.isArray(result.memories)) throw new Error("Backup payload validation failed.");
    return result;
  }
  return { ITERATIONS, createVault, unlockVault, addUnlockMethod, removeUnlockMethod, encryptRecord, decryptRecord, encryptBackup, decryptBackup };
});
