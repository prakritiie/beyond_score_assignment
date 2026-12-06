/** One short text request to Gemini, JSON in and out. Server only: the key never reaches the browser. */
export async function askGemini(key: string, model: string, system: string, facts: string): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: `FACTS:\n${facts}` }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.6 },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`model returned ${res.status}`);
  const data = await res.json();
  return String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
}
