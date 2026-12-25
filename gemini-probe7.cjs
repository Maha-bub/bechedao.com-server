// Untracked probe: which model answers the exact understand call
// within 30s? (free-tier latencies observed at 12-16s for flash)
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");

const UNDERSTAND_SCHEMA = {
  type: "object",
  properties: {
    intent: { type: "string", enum: ["search", "faq", "general"] },
    keywords: { type: "array", items: { type: "string" } },
    category: { type: "string" },
    condition: { type: "string" },
    location: { type: "string" },
    minPrice: { type: "number" },
    maxPrice: { type: "number" },
  },
  required: ["intent", "keywords"],
};

const PROMPT = `You classify messages for Bechedaw.com, a Bangladeshi marketplace.
Return JSON only, with intent (search|faq|general) and keywords (up to 4 short English terms).`;

const CANDIDATES = [
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
];

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  for (const model of CANDIDATES) {
    const started = Date.now();
    try {
      const r = await ai.models.generateContent({
        model,
        contents: "User message: how do I become a seller on this site?\n\nReal category names on this site: Electronics & Gadgets",
        config: {
          systemInstruction: PROMPT,
          responseMimeType: "application/json",
          responseSchema: UNDERSTAND_SCHEMA,
          abortSignal: AbortSignal.timeout(30000),
        },
      });
      console.log(`${model} => OK in ${Date.now() - started}ms: ${JSON.stringify(r.text)}`);
    } catch (e) {
      const code = (e.message.match(/"code":(\d+)/) || [])[1] || e.message.slice(0, 50);
      console.log(`${model} => FAIL in ${Date.now() - started}ms: ${code}`);
    }
  }
}
main();
