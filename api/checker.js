// File: api/checker.js
export default async function handler(req, res) {
  // CORS so Framer can call this from the browser
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    // Parse input
    const { symptom, duration, redflags } = req.body || {};
    if (!symptom) return res.status(400).json({ error: "symptom is required" });

    // The system prompt enforces JSON and safety
    const system = `
You are MedBox, an educational clinical guide generator.
Follow NHS/NICE/WHO guidance. Do NOT provide diagnoses or personalized medical advice.
Return STRICT JSON ONLY in this shape:
{
  "differentials": [{"name": string, "why": string}],
  "investigations": {"examination": [string], "labs": [string], "imaging": [string]},
  "treatments": {"selfCare": [string], "otc": [string], "rx": [string]},
  "duration": {"typical": string, "seeDoctorIf": [string]},
  "redFlags": [string],
  "sources": [{"title": string, "url": string}]
}
    `.trim();

    const user = `Symptom: ${symptom}\nDuration: ${duration}\nRedFlags: ${redflags}`;

    // Call OpenAI (server-side; key stays safe here)
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        "OpenAI-Organization": process.env.OPENAI_ORG || "",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user }
        ]
      })
    });

    if (!r.ok) {
      const errText = await r.text();
      return res.status(500).json({ error: "LLM error", details: errText });
    }

    const json = await r.json();
    const text = json?.choices?.[0]?.message?.content || "{}";

    // Ensure what we return is valid JSON
    try {
      const out = JSON.parse(text);
      return res.status(200).json(out);
    } catch {
      return res.status(500).json({ error: "Model returned non-JSON", raw: text });
    }
  } catch (e) {
    return res.status(500).json({ error: "Server error", details: String(e) });
  }
}
