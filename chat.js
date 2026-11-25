export const config = {
  runtime: "nodejs",
};

const SYSTEM_PROMPT =
  "You are MANTRA, a helpful, concise, and privacy-conscious AI assistant.";

const ALLOWED_ORIGIN =
  process.env.ALLOWED_ORIGIN || "https://vikasingh1947.github.io";

const PROVIDER_API_URL =
  process.env.AI_PROVIDER_API_URL ||
  "https://api.openai.com/v1/chat/completions";

const REQUEST_TIMEOUT_MS = 25000;

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (
    origin &&
    (origin === ALLOWED_ORIGIN ||
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:"))
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  } else {
    res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Vary", "Origin");
}

export default async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  if (!process.env.AI_PROVIDER_API_KEY || !process.env.AI_PROVIDER_MODEL) {
    return res.status(500).json({
      error: "Server is missing AI_PROVIDER_API_KEY or AI_PROVIDER_MODEL.",
    });
  }

  const rawMessages = req.body?.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return res.status(400).json({ error: "Messages array is required." });
  }

  // Allow only user/assistant roles from the client; keep system prompt on server
  const sanitizedMessages = rawMessages
    .filter(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0
    )
    .slice(-20)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 8000),
    }));

  if (sanitizedMessages.length === 0) {
    return res.status(400).json({ error: "No valid messages provided." });
  }

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...sanitizedMessages,
  ];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(PROVIDER_API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${process.env.AI_PROVIDER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.AI_PROVIDER_MODEL,
        messages,
        stream: false,
      }),
    });

    if (!response.ok) {
      return res.status(502).json({
        error: `AI provider returned status ${response.status}.`,
      });
    }

    const data = await response.json();
    const content =
      data.choices?.[0]?.message?.content ??
      data.output_text ??
      "No response was generated.";

    return res.status(200).json({ content });
  } catch (error) {
    if (error.name === "AbortError") {
      return res.status(504).json({
        error: "AI provider timed out. Please try again.",
      });
    }
    return res.status(502).json({
      error: "Failed to reach the AI provider.",
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
