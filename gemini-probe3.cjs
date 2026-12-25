// Untracked probe: list available models for this key, then try the
// default model from env.ts once.
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  try {
    const models = await ai.models.list();
    const names = [];
    for await (const m of models) names.push(m.name);
    console.log("MODELS (" + names.length + "):", names.join(", "));
  } catch (e) {
    console.log("LIST FAIL:", e.message);
  }

  const tryModel = async (model) => {
    try {
      const r = await ai.models.generateContent({
        model,
        contents: "Say OK",
        config: { abortSignal: AbortSignal.timeout(15000) },
      });
      console.log(model, "=> OK:", JSON.stringify((r.text || "").slice(0, 40)));
    } catch (e) {
      const code = (e.message.match(/"code":(\d+)/) || [])[1] || "?";
      console.log(model, "=> FAIL", code, e.message.slice(0, 140));
    }
  };

  await tryModel(process.env.GEMINI_MODEL || "gemini-3.8-flash");
  await tryModel("gemini-3.8-flash");
}
main();
