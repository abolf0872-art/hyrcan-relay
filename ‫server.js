
const express = require("express");
const { rateLimit } = require("express-rate-limit");

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

const PORT = process.env.PORT || 10000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const RELAY_TOKEN = process.env.RELAY_TOKEN;
const GROQ_MODEL = process.env.GROQ_MODEL;

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

app.get("/", (req, res) => {
  res.json({
    service: "HyrCan AI Relay",
    status: "running"
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/v1/chat/completions", limiter, async (req, res) => {
  try {
    if (!GROQ_API_KEY || !RELAY_TOKEN || !GROQ_MODEL) {
      return res.status(503).json({
        error: { message: "Server configuration is incomplete." }
      });
    }

    const token = req.headers.authorization || "";

    if (token !== `Bearer ${RELAY_TOKEN}`) {
      return res.status(401).json({
        error: { message: "Unauthorized" }
      });
    }

    const { messages, temperature, max_tokens } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: { message: "A non-empty messages array is required." }
      });
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${GROQ_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages,
          ...(typeof temperature === "number" ? { temperature } : {}),
          ...(Number.isInteger(max_tokens) ? { max_tokens } : {})
        }),
        signal: AbortSignal.timeout(60000)
      }
    );

    const data = await response.json();

    return res.status(response.status).json(data);

  } catch (error) {
    console.error("Relay error:", error.message);

    return res.status(502).json({
      error: { message: "AI provider request failed." }
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`HyrCan Relay running on port ${PORT}`);
});
