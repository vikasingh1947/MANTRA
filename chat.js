
export const config = {
  runtime: "nodejs",
};

const SYSTEM_PROMPT =
  "You are MANTRA, a helpful, concise, accurate, and privacy-conscious AI assistant. Reply in the user's language.";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const API_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const REQUEST_TIMEOUT_MS = 45000;
const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 8000;
const MAX_REQUEST_SIZE = 100000;

const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGINS ||
  "https://vikasingh1947.github.io,https://mantra-ai-five.vercel.app"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;

  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    return true;
  }

  return !origin;
}

export default async function handler(req, res) {
  const originAllowed = setCorsHeaders(req, res);

  if (!originAllowed) {
    return res.status(403).json({ error: "Origin not allowed." });
  }

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Gemini API key is not configured on the server.",
    });
  }

  let body = req.body;

  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: "Invalid JSON request." });
    }
  }

  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Invalid request body." });
  }

  const rawMessages = body.messages;

  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return res.status(400).json({
      error: "A non-empty messages array is required.",
    });
  }

  if (rawMessages.length > MAX_MESSAGES) {
    return res.status(400).json({
      error: `Maximum ${MAX_MESSAGES} messages are allowed.`,
    });
  }

  const requestSize = JSON.stringify(body).length;

  if (requestSize > MAX_REQUEST_SIZE) {
    return res.status(413).json({ error: "Request is too large." });
  }

  const contents = [];

  for (const message of rawMessages) {
    if (
      !message ||
      !["user", "assistant"].includes(message.role) ||
      typeof message.content !== "string" ||
      !message.content.trim() ||
      message.content.length > MAX_MESSAGE_LENGTH
    ) {
      return res.status(400).json({
        error: "Invalid message format or message too long.",
      });
    }

    const role = message.role === "assistant" ? "model" : "user";
    const content = message.content.trim();

    const previous = contents[contents.length - 1];

    if (previous && previous.role === role) {
      previous.parts[0].text += "\n" + content;
    } else {
      contents.push({
        role,
        parts: [{ text: content }],
      });
    }
  }

  if (!contents.length || contents[0].role !== "user") {
    return res.status(400).json({
      error: "Conversation must start with a user message.",
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const providerMessage = data.error?.message;

      return res.status(502).json({
        error:
          typeof providerMessage === "string"
            ? `Gemini API error: ${providerMessage.slice(0, 300)}`
            : `Gemini API returned status ${response.status}.`,
      });
    }

    const reply = (data.candidates?.[0]?.content?.parts || [])
      .map((part) => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({
        error: "Gemini returned an empty response. Please try again.",
      });
    }

    return res.status(200).json({ reply });
  } catch (error) {
    if (error.name === "AbortError") {
      return res.status(504).json({
        error: "Gemini request timed out. Please try again.",
      });
    }

    return res.status(502).json({
      error: "Unable to connect to Gemini. Please try again.",
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
