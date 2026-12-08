const form = document.getElementById("chat-form");
const input = document.getElementById("message-input");
const notice = document.getElementById("notice");
const chatPanel = document.querySelector(".chat-panel");
const sendButton = form.querySelector("button");

const API_URL = "https://mantra-ai-five.vercel.app/api/chat";
let history = [];
let busy = false;

function addMessage(role, text) {
  const message = document.createElement("div");
  message.className = `message ${role}`;
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "assistant" ? "M" : "U";
  const content = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = role === "assistant" ? "MANTRA" : "YOU";
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  content.append(name, paragraph);
  message.append(avatar, content);
  chatPanel.insertBefore(message, form);
  message.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return paragraph;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message || busy) return;

  busy = true;
  input.value = "";
  input.disabled = true;
  sendButton.disabled = true;
  const messages = [...history, { role: "user", content: message }].slice(-20);
  addMessage("user", message);
  const replyElement = addMessage("assistant", "Thinking…");
  notice.textContent = "Connecting securely to MANTRA AI…";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 50000);
  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Server error (${response.status})`);
    if (typeof data.reply !== "string" || !data.reply.trim()) {
      throw new Error("AI returned an empty response.");
    }
    replyElement.textContent = data.reply;
    history = [...messages, { role: "assistant", content: data.reply }].slice(-20);
    notice.textContent = `Connected · ${data.provider || "Cloud AI"}${data.model ? " · " + data.model : ""}`;
  } catch (error) {
    replyElement.textContent = error.name === "AbortError"
      ? "Request timed out. Please try again."
      : `Connection error: ${error.message}`;
    notice.textContent = "Cloud connection needs attention. Check the server configuration.";
  } finally {
    clearTimeout(timeout);
    busy = false;
    input.disabled = false;
    sendButton.disabled = false;
    input.focus();
  }
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .then(() => { notice.dataset.pwa = "ready"; })
      .catch((error) => console.warn("PWA service worker registration failed:", error));
  });
}
