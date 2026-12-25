// Untracked probe: find a model that actually answers right now.
require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");

const CANDIDATES = [
  "gemini-3.8-flash",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
  "gemini-4-hydrogen",
];

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  for (const model of CANDIDATES) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const started = Date.now();
      try {
        const r = await ai.models.generateContent({
          model,
          contents: "Reply with exactly: OK",
          config: { abortSignal: AbortSignal.timeout(30000) },
        });
        console.log(
          `${model} #${attempt} => OK in ${Date.now() - started}ms:`,
          JSON.stringify((r.text || "").slice(0, 40)),
        );
        break;
      } catch (e) {
        const code = (e.message.match(/"code":(\d+)/) || [])[1] || e.message.slice(0, 40);
        console.log(`${model} #${attempt} => FAIL after ${Date.now() - started}ms:`, code);
      }
    }
  }
}
main();
