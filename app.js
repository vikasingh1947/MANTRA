const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const notice = document.querySelector("#notice");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) {
    notice.textContent = "Please write a message first.";
    return;
  }
  notice.textContent = "Preview only: no AI model is connected yet. Your message was not uploaded or saved.";
  input.value = "";
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .catch((error) => console.error("Service worker registration failed:", error));
  });
}
