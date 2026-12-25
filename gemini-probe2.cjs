// Untracked probe: replicate the two exact assistant calls from
// assistant.service.ts and print whatever error Gemini returns.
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

const UNDERSTAND_PROMPT = `You classify messages for Bechedaw.com, a Bangladeshi marketplace.
Return JSON only, with:
- intent: "search" when the user is looking for items to buy, "faq" when asking how the site works, "general" otherwise.
- keywords: up to 4 short English search terms found in the message.`;

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const model = process.env.GEMINI_MODEL;
  console.log("model:", model, "key len:", (process.env.GEMINI_API_KEY || "").length);

  // Call 1: understand (schema JSON + systemInstruction + timeout)
  try {
    const r1 = await ai.models.generateContent({
      model,
      contents: "User message: laptops under 30000 taka in Dhaka\n\nReal category names on this site: Electronics & Gadgets",
      config: {
        systemInstruction: UNDERSTAND_PROMPT,
        responseMimeType: "application/json",
        responseSchema: UNDERSTAND_SCHEMA,
        abortSignal: AbortSignal.timeout(10000),
      },
    });
    console.log("CALL1 OK:", JSON.stringify(r1.text));
  } catch (e) {
    console.log("CALL1 FAIL:", e.constructor.name, "|", e.message);
    if (e.status) console.log("  status:", e.status);
    if (e.stack) console.log("  stack:", e.stack.split("\n").slice(0, 4).join(" || "));
  }

  // Call 2: answer (systemInstruction with FAQ + listings, no schema, 15s)
  try {
    const r2 = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: "how do I become a seller on this site?" }] }],
      config: {
        systemInstruction: "You are Bechedaw Assistant. Keep the reply short and friendly.\n\nFAQ:\n- Selling: you must be an approved seller.",
        abortSignal: AbortSignal.timeout(15000),
      },
    });
    console.log("CALL2 OK:", JSON.stringify((r2.text || "").slice(0, 120)));
  } catch (e) {
    console.log("CALL2 FAIL:", e.constructor.name, "|", e.message);
    if (e.status) console.log("  status:", e.status);
  }
}
main();
