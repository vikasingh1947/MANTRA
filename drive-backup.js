(() => {
  "use strict";
  const CLIENT_ID = "934054811286-ko8muuouvg0t07utkkbgl429eje47rh7.apps.googleusercontent.com";
  const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
  const FILE_NAME = "MANTRA-private-backup.json";
  const DB_NAME = "mantra-private-data";
  const DB_VERSION = 1;
  let tokenClient = null;
  let accessToken = null;
  let backupFileId = null;
  let syncTimer = null;
  let syncing = false;
  let syncAgain = false;
  let suppressWatch = false;
  const $ = (id) => document.getElementById(id);
  const status = (message) => { const el = $("drive-backup-status"); if (el) el.textContent = message; };

  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open MANTRA local database"));
    });
  }
  function readAll(db, storeName) {
    return new Promise((resolve, reject) => {
      const request = db.transaction(storeName, "readonly").objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }
  async function getLocalBackup() {
    const db = await openDB();
    try {
      const [conversations, memories] = await Promise.all([readAll(db, "conversations"), readAll(db, "memories")]);
      return { app: "MANTRA AI", formatVersion: 1, exportedAt: new Date().toISOString(), conversations, memories };
    } finally { db.close(); }
  }
  async function mergeIntoLocal(remote) {
    if (!remote || remote.app !== "MANTRA AI" || remote.formatVersion !== 1 || !Array.isArray(remote.conversations) || !Array.isArray(remote.memories)) {
      throw new Error("The Drive backup is not a supported MANTRA backup.");
    }
    const db = await openDB();
    try {
      const [localChats, localMemories] = await Promise.all([readAll(db, "conversations"), readAll(db, "memories")]);
      const chats = new Map(localChats.map(item => [item.id, item]));
      for (const chat of remote.conversations) {
        if (!chat || typeof chat.id !== "string" || !Array.isArray(chat.messages)) continue;
        const old = chats.get(chat.id);
        if (!old || String(chat.updatedAt || "") > String(old.updatedAt || "")) chats.set(chat.id, chat);
      }
      const memories = new Map(localMemories.map(item => [item.id, item]));
      for (const memory of remote.memories) if (memory && typeof memory.id === "string" && typeof memory.text === "string" && !memories.has(memory.id)) memories.set(memory.id, memory);
      suppressWatch = true;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["conversations", "memories"], "readwrite");
        for (const item of chats.values()) tx.objectStore("conversations").put(item);
        for (const item of memories.values()) tx.objectStore("memories").put(item);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error("Local merge was cancelled"));
      });
    } finally { suppressWatch = false; db.close(); }
  }
  async function driveRequest(url, options = {}) {
    if (!accessToken) throw new Error("Connect Google Drive first.");
    const response = await fetch(url, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${accessToken}` } });
    if (response.status === 401) { accessToken = null; status("Google session expired. Reconnect Drive to continue."); throw new Error("Google session expired. Tap Connect Google Drive again."); }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error?.message || `Google Drive error (${response.status})`);
    }
    if (response.status === 204) return null;
    return response.json();
  }
  async function findBackupFile() {
    const query = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
    const result = await driveRequest(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${query}&pageSize=10&fields=files(id,name,modifiedTime)`);
    return result.files && result.files.length ? result.files[0] : null;
  }
  async function uploadBackup(backup) {
    const metadata = backupFileId ? { name: FILE_NAME } : { name: FILE_NAME, parents: ["appDataFolder"] };
    const boundary = "mantra_drive_backup_boundary_2026";
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(backup)}\r\n--${boundary}--`;
    const base = backupFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(backupFileId)}?uploadType=multipart&fields=id,name,modifiedTime`
      : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime";
    const result = await driveRequest(base, { method: backupFileId ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
    backupFileId = result.id;
    return result;
  }
  async function syncNow() {
    if (!accessToken) { status("Connect Google Drive to enable cloud backup."); return; }
    if (syncing) { syncAgain = true; return; }
    syncing = true;
    try {
      status("Syncing private backup…");
      const remoteFile = await findBackupFile();
      const alreadyLinked = localStorage.getItem("mantra-drive-backup-linked") === "1";
      if (remoteFile) {
        backupFileId = remoteFile.id;
        if (!alreadyLinked) {
          const remote = await driveRequest(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(backupFileId)}?alt=media`);
          await mergeIntoLocal(remote);
        }
      }
      const snapshot = await getLocalBackup();
      await uploadBackup(snapshot);
      localStorage.setItem("mantra-drive-backup-linked", "1");
      status(`Drive backup updated · ${new Date().toLocaleTimeString()}`);
      if (remoteFile && !alreadyLinked) status(`Cloud backup merged · reload MANTRA to refresh the chat list · ${new Date().toLocaleTimeString()}`);
    } catch (error) {
      status(`Backup paused: ${error.message}`);
    } finally {
      syncing = false;
      if (syncAgain) { syncAgain = false; scheduleSync(1200); }
    }
  }
  function scheduleSync(delay = 2500) {
    if (!accessToken) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, delay);
  }
  function connectDrive() {
    if (!window.google?.accounts?.oauth2) { status("Google sign-in library did not load. Check internet and refresh MANTRA."); return; }
    if (!tokenClient) {
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        callback: async (response) => {
          if (response.error || !response.access_token) { status(`Google connection failed: ${response.error || "No access token"}`); return; }
          accessToken = response.access_token;
          try { await syncNow(); }
          catch (error) { status(`Drive connection needs attention: ${error.message}`); }
        }
      });
    }
    tokenClient.requestAccessToken({ prompt: "" });
  }
  // Observe MANTRA's existing IndexedDB writes without changing app.js.
  // Only writes to the two MANTRA data stores trigger a cloud sync.
  ["put", "add", "delete", "clear"].forEach((method) => {
    const original = IDBObjectStore.prototype[method];
    if (typeof original !== "function") return;
    IDBObjectStore.prototype[method] = function (...args) {
      const dbName = this.transaction && this.transaction.db && this.transaction.db.name;
      const storeName = this.name;
      const result = original.apply(this, args);
      if (!suppressWatch && dbName === DB_NAME && (storeName === "conversations" || storeName === "memories")) {
        setTimeout(() => scheduleSync(), 300);
      }
      return result;
    };
  });

  const connectButton = $("drive-connect");
  if (connectButton) connectButton.addEventListener("click", connectDrive);
  const syncButton = $("drive-sync");
  if (syncButton) syncButton.addEventListener("click", () => syncNow());
  window.MANTRA_DRIVE_BACKUP = { schedule: scheduleSync, syncNow };
  if (navigator.storage?.persist) navigator.storage.persist().then(granted => {
    if (granted && !accessToken) status("Device storage protection enabled · Connect Drive for cloud backup.");
  }).catch(() => {});
})();
