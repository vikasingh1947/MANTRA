// If hosting frontend on GitHub Pages and backend on Vercel, replace the
// placeholder below with your deployed Vercel URL (e.g. "https://mantra-ai.vercel.app/api/chat").
const API_URL = window.location.hostname.endsWith("github.io")
  ? "https://YOUR-VERCEL-APP.vercel.app/api/chat"
  : "/api/chat";

const REQUEST_TIMEOUT_MS = 30000;
const MAX_RETRIES = 1;

const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const notice = document.querySelector("#notice");
const conversation = document.querySelector(".chat-panel");
const submitBtn =
  form?.querySelector('button[type="submit"]') || form?.querySelector("button");

// Only store user and assistant turns in the browser; system prompt lives on the server
const messages = [];

async function postChatWithRetry(payload, retriesLeft = MAX_RETRIES) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status >= 500 && retriesLeft > 0) {
        return postChatWithRetry(payload, retriesLeft - 1);
      }
      throw new Error(data.error || "Unable to reach MANTRA.");
    }

    return data;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Request timed out. Please try again.");
    }
    if (retriesLeft > 0) {
      return postChatWithRetry(payload, retriesLeft - 1);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function addMessage(author, content) {
  if (!conversation) return;

  const row = document.createElement("div");
  row.className = "message";

  const bubble = document.createElement("div");
  const label = document.createElement("strong");
  label.textContent = `${author}: `;

  const text = document.createTextNode(content);
  bubble.appendChild(label);
  bubble.appendChild(text);

  row.appendChild(bubble);
  conversation.appendChild(row);
  conversation.scrollTop = conversation.scrollHeight;
}

if (form && input) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const content = input.value.trim();
    if (!content) {
      if (notice) notice.textContent = "Please write a message first.";
      return;
    }

    input.value = "";
    messages.push({ role: "user", content });
    addMessage("You", content);

    if (notice) notice.textContent = "Thinking...";
    if (submitBtn) submitBtn.disabled = true;

    try {
      const data = await postChatWithRetry({ messages: messages.slice(-20) });
      messages.push({ role: "assistant", content: data.content });
      addMessage("MANTRA", data.content);
      if (notice) notice.textContent = "Response received.";
    } catch (error) {
      if (notice) {
        notice.textContent =
          error.message || "MANTRA could not respond. Please try again.";
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}
