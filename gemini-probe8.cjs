// Untracked probe: exact search-message flow — understand call raw
// output + field types, then the answer call.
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

const MESSAGE = "laptops under 30000 taka in Dhaka";

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const model = process.env.GEMINI_MODEL;
  console.log("model:", model);

  // Step 1: understand
  let parsed = null;
  try {
    const r1 = await ai.models.generateContent({
      model,
      contents: `User message: ${MESSAGE}\n\nReal category names on this site: Electronics & Gadgets`,
      config: {
        systemInstruction: UNDERSTAND_PROMPT,
        responseMimeType: "application/json",
        responseSchema: UNDERSTAND_SCHEMA,
        abortSignal: AbortSignal.timeout(25000),
      },
    });
    console.log("CALL1 RAW:", JSON.stringify(r1.text));
    parsed = JSON.parse(r1.text);
    for (const [k, v] of Object.entries(parsed)) {
      console.log(`  ${k}: ${JSON.stringify(v)} (${typeof v})`);
    }
    // Same strictness as zod: minPrice/maxPrice must be numbers
    if (parsed.minPrice != null && typeof parsed.minPrice !== "number") console.log("  !! minPrice is not a number -> zod would throw");
    if (parsed.maxPrice != null && typeof parsed.maxPrice !== "number") console.log("  !! maxPrice is not a number -> zod would throw");
    if (!Array.isArray(parsed.keywords)) console.log("  !! keywords not an array -> zod would throw");
  } catch (e) {
    console.log("CALL1 FAIL:", e.message.slice(0, 300));
    return;
  }

  // Step 2: answer with the listings the backend would have found
  try {
    const listings = [{ id: "x", title: "Used Laptop", price: 25000, condition: "used", location: "Dhaka", category: "Electronics & Gadgets", description: "ok" }];
    const r2 = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: MESSAGE }] }],
      config: {
        systemInstruction: "You are Bechedaw Assistant for Bechedaw.com, a Bangladeshi marketplace.\nRules: only the listings JSON below; never invent; reply in the user's language; BDT; keep it short.\n\nListings found:\n" + JSON.stringify(listings, null, 2),
        abortSignal: AbortSignal.timeout(30000),
      },
    });
    console.log("CALL2 OK:", JSON.stringify((r2.text || "").slice(0, 250)));
  } catch (e) {
    console.log("CALL2 FAIL:", e.message.slice(0, 300));
  }
}
main();
