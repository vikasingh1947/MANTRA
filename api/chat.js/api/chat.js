
const SYSTEM_PROMPT = `
You are MANTRA AI, a powerful personal AI assistant.
Be helpful, intelligent, accurate and privacy-conscious.
Support English and Hindi.
Give clear, practical and well-structured answers.
`;

const ALLOWED_ORIGIN = "https://vikasingh1947.github.io";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Vary", "Origin");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Gemini API key is not configured."
    });
  }

  const messages = req.body?.messages;

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: "A valid messages array is required."
    });
  }

  const history = messages
    .filter(m =>
      m &&
      ["user", "assistant"].includes(m.role) &&
      typeof m.content === "string" &&
      m.content.trim()
    )
    .slice(-20)
    .map(m =>
      `${m.role === "user" ? "User" : "MANTRA"}: ${m.content.trim().slice(0, 8000)}`
    )
    .join("\n\n");

  if (!history) {
    return res.status(400).json({
      error: "No valid messages found."
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
          input: `${SYSTEM_PROMPT}\n\nConversation:\n${history}`
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: "Gemini request failed. Check model, API access and key."
      });
    }

    const content = data.output_text;

    if (!content) {
      return res.status(502).json({
        error: "Gemini returned an empty response."
      });
    }

    return res.status(200).json({ content });

  } catch (error) {
    return res.status(error.name === "AbortError" ? 504 : 502).json({
      error: error.name === "AbortError"
        ? "Gemini request timed out."
        : "Unable to reach Gemini."
    });

  } finally {
    clearTimeout(timeout);
  }
}
