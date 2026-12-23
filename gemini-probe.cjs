// Phase-5 probe: which model works for text + schema JSON with this key?
require("dotenv").config();

const { GoogleGenAI } = require("@google/genai");

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const schema = {
  type: "object",
  properties: {
    intent: { type: "string", enum: ["search", "faq", "general"] },
    keywords: { type: "array", items: { type: "string" } },
    category: { type: "string", nullable: true },
    minPrice: { type: "number", nullable: true },
    maxPrice: { type: "number", nullable: true },
  },
  required: ["intent", "keywords"],
};

const models = [
  process.env.GEMINI_MODEL,
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-4-carbon",
  "gemini-2.0-flash",
].filter((m, i, a) => m && a.indexOf(m) === i);

const tryModel = async (model) => {
  const text = await ai.models.generateContent({
    model,
    contents: "Explain how AI works in a few words",
  });
  const json = await ai.models.generateContent({
    model,
    contents:
      "Find laptops under 30000 taka in Dhaka. Categories: Electronics & Gadgets, Furniture.",
    config: { responseMimeType: "application/json", responseSchema: schema },
  });
  const parsed = JSON.parse(json.text);
  console.log(
    `OK ${model}: text="${String(text.text).slice(0, 40)}..." intent=${parsed.intent} keywords=${JSON.stringify(parsed.keywords)}`,
  );
  return true;
};

(async () => {
  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await tryModel(model);
        process.exit(0);
      } catch (error) {
        console.log(
          `FAIL ${model} attempt ${attempt}: ${String(error.message).slice(0, 140)}`,
        );
      }
    }
  }
  console.log("NO MODEL WORKED");
  process.exit(1);
})();
