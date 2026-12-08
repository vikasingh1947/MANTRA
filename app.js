(() => {
  "use strict";
  const API_URL = "https://mantra-ai-five.vercel.app/api/chat";
  const $ = (id) => document.getElementById(id);
  const form = $("chat-form"), input = $("message-input"), notice = $("notice");
  const messagesEl = $("messages"), conversationList = $("conversation-list");
  const DB_NAME = "mantra-private-data", DB_VERSION = 1;
  let db, conversations = [], memories = [], currentId = null, busy = false;

  function openDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("conversations")) {
          const store = database.createObjectStore("conversations", { keyPath: "id" });
          store.createIndex("updatedAt", "updatedAt");
        }
        if (!database.objectStoreNames.contains("memories")) database.createObjectStore("memories", { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local database"));
      request.onblocked = () => reject(new Error("Database is busy in another tab. Close other MANTRA tabs and retry."));
    });
  }
  function requestResult(request) {
    return new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  }
  async function all(store) { return requestResult(db.transaction(store, "readonly").objectStore(store).getAll()); }
  async function put(store, value) { return requestResult(db.transaction(store, "readwrite").objectStore(store).put(value)); }
  async function remove(store, key) { return requestResult(db.transaction(store, "readwrite").objectStore(store).delete(key)); }
  async function clear(store) { return requestResult(db.transaction(store, "readwrite").objectStore(store).clear()); }
  const makeId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const stamp = () => new Date().toISOString();
  const sortNewest = (a, b) => b.updatedAt.localeCompare(a.updatedAt);

  function addMessage(role, text) {
    const item = document.createElement("div"); item.className = `message ${role}`;
    const avatar = document.createElement("div"); avatar.className = "avatar"; avatar.textContent = role === "assistant" ? "M" : "U";
    const body = document.createElement("div"), name = document.createElement("strong"), p = document.createElement("p");
    name.textContent = role === "assistant" ? "MANTRA" : "YOU"; p.textContent = text;
    body.append(name, p); item.append(avatar, body); messagesEl.append(item);
    item.scrollIntoView({ behavior: "smooth", block: "nearest" }); return p;
  }
  function renderConversationList() {
    conversationList.replaceChildren();
    if (!conversations.length) { const p = document.createElement("p"); p.className = "empty-small"; p.textContent = "No saved chats yet."; conversationList.append(p); }
    conversations.forEach((chat) => {
      const button = document.createElement("button"); button.className = `conversation-item${chat.id === currentId ? " active" : ""}`;
      button.type = "button"; button.textContent = chat.title || "New conversation";
      button.addEventListener("click", () => loadConversation(chat.id)); conversationList.append(button);
    });
    $("storage-count").textContent = `${conversations.length} chats · ${memories.length} memories`;
  }
  function renderMemories() {
    const list = $("memory-list"); list.replaceChildren();
    if (!memories.length) { const p = document.createElement("p"); p.className = "empty-small"; p.textContent = "No saved memories yet."; list.append(p); return; }
    memories.sort((a,b) => a.createdAt.localeCompare(b.createdAt)).forEach((memory) => {
      const row = document.createElement("div"); row.className = "memory-item";
      const text = document.createElement("span"); text.textContent = memory.text;
      const del = document.createElement("button"); del.type = "button"; del.className = "memory-delete"; del.textContent = "×"; del.setAttribute("aria-label", "Delete memory");
      del.addEventListener("click", async () => { await remove("memories", memory.id); memories = memories.filter(x => x.id !== memory.id); renderMemories(); renderConversationList(); });
      row.append(text, del); list.append(row);
    });
  }
  async function refreshData() {
    conversations = (await all("conversations")).sort(sortNewest);
    memories = await all("memories"); renderConversationList(); renderMemories();
  }
  function showWelcome() {
    messagesEl.replaceChildren();
    const intro = document.createElement("div"); intro.className = "message assistant";
    const avatar = document.createElement("div"); avatar.className = "avatar"; avatar.textContent = "M";
    const body = document.createElement("div"), name = document.createElement("strong"), p = document.createElement("p");
    name.textContent = "MANTRA"; p.textContent = "Namaste! I’m ready. Start a conversation. Your messages will be saved automatically on this device.";
    body.append(name,p); intro.append(avatar,body); messagesEl.append(intro);
    currentId = null; $("chat-title").textContent = "New conversation"; $("delete-chat").disabled = true; renderConversationList();
  }
  async function loadConversation(id) {
    const chat = conversations.find(x => x.id === id) || await requestResult(db.transaction("conversations", "readonly").objectStore("conversations").get(id));
    if (!chat) return;
    currentId = id; messagesEl.replaceChildren();
    chat.messages.forEach(m => addMessage(m.role, m.content));
    $("chat-title").textContent = chat.title || "Conversation"; $("delete-chat").disabled = false; renderConversationList();
  }
  async function ensureConversation(firstMessage) {
    if (currentId) return conversations.find(x => x.id === currentId);
    const chat = { id: makeId(), title: firstMessage.slice(0, 42) || "New conversation", messages: [], createdAt: stamp(), updatedAt: stamp() };
    await put("conversations", chat); currentId = chat.id; $("chat-title").textContent = chat.title; $("delete-chat").disabled = false;
    await refreshData(); return chat;
  }
  async function persistMessage(role, content) {
    const chat = conversations.find(x => x.id === currentId) || await requestResult(db.transaction("conversations", "readonly").objectStore("conversations").get(currentId));
    if (!chat) return;
    chat.messages.push({ role, content, createdAt: stamp() }); chat.updatedAt = stamp();
    await put("conversations", chat); await refreshData();
  }
  async function newChat() { if (busy) return; showWelcome(); input.focus(); }
  $("new-chat").addEventListener("click", newChat);
  $("delete-chat").addEventListener("click", async () => {
    if (!currentId || busy || !confirm("Delete this conversation permanently from this device?")) return;
    await remove("conversations", currentId); await refreshData(); showWelcome(); notice.textContent = "Conversation deleted from this device.";
  });
  $("memory-add").addEventListener("click", async () => {
    const field = $("memory-input"), text = field.value.trim(); if (!text) return;
    await put("memories", { id: makeId(), text, createdAt: stamp() }); field.value = ""; await refreshData(); notice.textContent = "Memory saved privately on this device.";
  });
  $("memory-input").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("memory-add").click(); } });

  $("backup-export").addEventListener("click", async () => {
    const backup = { app: "MANTRA AI", formatVersion: 1, exportedAt: stamp(), conversations: await all("conversations"), memories: await all("memories") };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = `MANTRA-backup-${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(url);
    notice.textContent = "Backup exported. Keep the JSON file somewhere safe.";
  });
  $("backup-import-trigger").addEventListener("click", () => $("backup-file").click());
  $("backup-file").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== "MANTRA AI" || data.formatVersion !== 1 || !Array.isArray(data.conversations) || !Array.isArray(data.memories)) throw new Error("This is not a supported MANTRA backup file.");
      if (!confirm(`Restore ${data.conversations.length} chats and ${data.memories.length} memories? Existing local data will be replaced.`)) return;
      await clear("conversations"); await clear("memories");
      for (const chat of data.conversations) {
        if (!chat || typeof chat.id !== "string" || !Array.isArray(chat.messages)) continue;
        const safeMessages = chat.messages.filter(m => m && ["user","assistant"].includes(m.role) && typeof m.content === "string").map(m => ({ role:m.role, content:m.content, createdAt:m.createdAt || stamp() }));
        await put("conversations", { id:chat.id, title:String(chat.title || "Restored chat").slice(0,100), messages:safeMessages, createdAt:chat.createdAt || stamp(), updatedAt:chat.updatedAt || stamp() });
      }
      for (const memory of data.memories) if (memory && typeof memory.text === "string") await put("memories", { id:typeof memory.id === "string" ? memory.id : makeId(), text:memory.text.slice(0,500), createdAt:memory.createdAt || stamp() });
      await refreshData(); showWelcome(); notice.textContent = "Backup restored successfully.";
    } catch (error) { notice.textContent = `Restore failed: ${error.message}`; }
    finally { event.target.value = ""; }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault(); const message = input.value.trim(); if (!message || busy) return;
    busy = true; input.value = ""; input.disabled = true; form.querySelector("button").disabled = true;
    let replyElement;
    try {
      const chat = await ensureConversation(message);
      const context = chat.messages.slice(-19).map(m => ({ role:m.role, content:m.content }));
      const savedMemories = await all("memories");
      const memoryContext = savedMemories.length
        ? [{ role:"user", content:"The following are saved personal notes from this user. Use them as background context when relevant; do not claim they were said in this conversation:\n" + savedMemories.map(m => "- " + m.text).join("\n") }]
        : [];
      await persistMessage("user", message); addMessage("user", message); replyElement = addMessage("assistant", "Thinking…");
      notice.textContent = "Connecting securely to MANTRA AI…";
      const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 50000);
      try {
        const response = await fetch(API_URL, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ messages:[...memoryContext, ...context, {role:"user",content:message}].slice(-20) }), signal:controller.signal });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `Server error (${response.status})`);
        if (typeof data.reply !== "string" || !data.reply.trim()) throw new Error("AI returned an empty response.");
        replyElement.textContent = data.reply; await persistMessage("assistant", data.reply);
        notice.textContent = `Connected · ${data.provider || "Cloud AI"}${data.model ? " · " + data.model : ""}`;
      } finally { clearTimeout(timeout); }
    } catch (error) {
      const errorText = error.name === "AbortError" ? "Request timed out. Please try again." : `Connection error: ${error.message}`;
      if (replyElement) replyElement.textContent = errorText; else addMessage("assistant", errorText);
      notice.textContent = "Cloud connection needs attention. Your sent message remains saved.";
    } finally { busy = false; input.disabled = false; form.querySelector("button").disabled = false; input.focus(); }
  });

  async function start() {
    try { db = await openDB(); await refreshData(); showWelcome(); if (conversations.length) await loadConversation(conversations[0].id); }
    catch (error) { notice.textContent = `Local storage error: ${error.message}. Please use a supported browser and allow site storage.`; }
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(e => console.warn("Service worker registration failed", e)));
  start();
})();
