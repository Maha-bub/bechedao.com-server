// Untracked probe: reproduce the exact two-step flow for the FAQ
// message that keeps falling back, printing every raw response/error.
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
- intent: "search" when the user is looking for items to buy, "faq" when asking how the site works (buying, selling, seller approval, payments, orders, reviews, item conditions), "general" otherwise.
- keywords: up to 4 short English search terms found in the message.
- category: one of the provided real category names when clearly implied, otherwise omit the field.
- condition: "new" or "used" when implied, otherwise omit the field.
- location: a Bangladeshi city or area when implied, otherwise omit the field.
- minPrice / maxPrice: numbers in BDT. Understand "30k" and "30 hajar" as 30000.`;

const MESSAGE = "how do I become a seller on this site?";

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const model = process.env.GEMINI_MODEL;

  try {
    const r1 = await ai.models.generateContent({
      model,
      contents: `User message: ${MESSAGE}\n\nReal category names on this site: Electronics & Gadgets`,
      config: {
        systemInstruction: UNDERSTAND_PROMPT,
        responseMimeType: "application/json",
        responseSchema: UNDERSTAND_SCHEMA,
        abortSignal: AbortSignal.timeout(10000),
      },
    });
    console.log("CALL1 OK:", JSON.stringify(r1.text));
    try {
      const parsed = JSON.parse(r1.text);
      console.log("  parsed keys:", Object.keys(parsed).join(","));
      console.log("  intent:", parsed.intent, "keywords:", JSON.stringify(parsed.keywords));
    } catch (e) {
      console.log("  JSON.parse FAIL:", e.message);
    }
  } catch (e) {
    console.log("CALL1 FAIL:", e.message.slice(0, 300));
  }

  try {
    const r2 = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: MESSAGE }] }],
      config: {
        systemInstruction: "You are Bechedaw Assistant, the helper of Bechedaw.com, a Bangladeshi marketplace.\nRules:\n- Use only the listings JSON and the FAQ supplied below. Never invent a listing, price or availability.\n- Reply in the language the user writes in (Bangla, English or Banglish).\n- Keep the reply short and friendly.\n\nFAQ:\n- Selling: you must be an approved seller.\n\nListings found:\n[]",
        abortSignal: AbortSignal.timeout(15000),
      },
    });
    console.log("CALL2 OK:", JSON.stringify((r2.text || "").slice(0, 200)));
  } catch (e) {
    console.log("CALL2 FAIL:", e.message.slice(0, 300));
  }
}
main();
