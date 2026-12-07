const SYSTEM_PROMPT = `
You are MANTRA AI, a capable personal AI assistant.
Reply in the user's language, including Hindi or English.
Be accurate, practical, clear, and privacy-conscious.
For technical questions, explain assumptions and distinguish verified facts from estimates.
Do not claim to have accessed files, devices, accounts, or live information unless the request actually provides that access.
`;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const REQUEST_TIMEOUT_MS = 45000;
const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 6000;
const MAX_REQUEST_SIZE = 50000;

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

  if (!origin) return true;

  if (!ALLOWED_ORIGINS.includes(origin)) return false;

  res.setHeader("Access-Control-Allow-Origin", origin);
  return true;
}

export default async function handler(req, res) {
  if (!setCorsHeaders(req, res)) {
    return res.status(403).json({ error: "Origin not allowed." });
  }

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "Gemini API key is not configured on the server."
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

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ error: "Invalid request body." });
  }

  const rawMessages = body.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    return res.status(400).json({
      error: "A non-empty messages array is required."
    });
  }

  if (rawMessages.length > MAX_MESSAGES) {
    return res.status(400).json({
      error: `Maximum ${MAX_MESSAGES} messages are allowed.`
    });
  }

  if (JSON.stringify(body).length > MAX_REQUEST_SIZE) {
    return res.status(413).json({ error: "Request is too large." });
  }

  const contents = [];

  for (const item of rawMessages) {
    if (
      !item ||
      !["user", "assistant"].includes(item.role) ||
      typeof item.content !== "string" ||
      !item.content.trim() ||
      item.content.length > MAX_MESSAGE_LENGTH
    ) {
      return res.status(400).json({
        error: "Invalid message format or message too long."
      });
    }

    const role = item.role === "assistant" ? "model" : "user";
    const text = item.content.trim();
    const previous = contents[contents.length - 1];

    // Gemini expects conversational turns; combine adjacent same-role messages.
    if (previous && previous.role === role) {
      previous.parts[0].text += "\n" + text;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  if (
    contents[0]?.role !== "user" ||
    contents[contents.length - 1]?.role !== "user"
  ) {
    return res.status(400).json({
      error: "Conversation must start and end with a user message."
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      // Do not return provider payloads or server internals to the browser.
      console.error("Gemini request failed:", response.status);
      return res.status(502).json({
        error: "Gemini could not complete the request. Please try again."
      });
    }

    const reply = (data.candidates?.[0]?.content?.parts || [])
      .map((part) => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({
        error: "Gemini returned an empty response. Please try again."
      });
    }

    return res.status(200).json({
      reply,
      provider: "Gemini",
      model: MODEL
    });
  } catch (error) {
    if (error.name === "AbortError") {
      return res.status(504).json({
        error: "Gemini request timed out. Please try again."
      });
    }

    console.error("MANTRA chat handler error:", error.message);
    return res.status(502).json({
      error: "Unable to connect to Gemini. Please try again."
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
