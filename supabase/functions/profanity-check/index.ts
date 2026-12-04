const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BLOCKLIST = [
  "fuck", "fucker", "fucking", "fucked", "fucks", "motherfucker",
  "shit", "shitty", "bullshit", "shitting",
  "bitch", "bitches", "bitching",
  "asshole", "assholes", "dumbass", "jackass",
  "cunt", "cunts", "dick", "dicks", "dickhead",
  "cocksucker", "pussy", "whore", "slut", "skank",
  "bastard", "bastards", "douchebag", "wanker", "twat",
  "nigger", "nigga", "faggot", "fag", "retard", "retarded",
  "chink", "spic", "kike", "wetback",
];

function maskWord(word: string): string {
  const w = String(word || "").trim();
  if (w.length <= 1) return w;
  if (w.length === 2) return w[0] + "*";
  return w[0] + "**" + w.slice(3);
}

function normalizeLeet(text: string): string {
  return String(text || "")
    .toLowerCase()
    .replace(/@/g, "a")
    .replace(/4/g, "a")
    .replace(/3/g, "e")
    .replace(/1|!/g, "i")
    .replace(/0/g, "o")
    .replace(/\$|5/g, "s")
    .replace(/7/g, "t")
    .replace(/([a-z])\1{2,}/g, "$1$1");
}

function findWordlistMatches(text: string): string[] {
  const raw = String(text || "").toLowerCase();
  const leet = normalizeLeet(text);
  const found: string[] = [];
  for (const w of BLOCKLIST) {
    const re = new RegExp(`\\b${w}\\b`, "i");
    if (re.test(raw) || re.test(leet)) {
      const m = maskWord(w);
      if (!found.includes(m)) found.push(m);
    }
  }
  return found;
}

async function checkWithAi(text: string): Promise<{ flagged: boolean; words: string[] }> {
  const geminiKey = Deno.env.get("GEMINI_API_KEY") || "";
  if (geminiKey) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{
              parts: [{
                text: `Check if this local community event/business listing contains any profanity, swear words, slurs, or sexually explicit language (including disguised/leetspeak spelling). Normal restaurant/event words like "cocktails", "classic", "breast" (chicken breast), or "bass" are SAFE. Return ONLY valid JSON: {"flagged": boolean, "words": string[]}.\n\nText:\n${text.slice(0, 3000)}`,
              }],
            }],
            generationConfig: { responseMimeType: "application/json", temperature: 0 },
          }),
        }
      );
      if (resp.ok) {
        const json = await resp.json();
        const rawOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const parsed = JSON.parse(rawOut);
        if (parsed && parsed.flagged) {
          const words = Array.isArray(parsed.words)
            ? parsed.words.map((w: unknown) => maskWord(String(w || ""))).filter(Boolean)
            : [];
          return { flagged: true, words };
        }
        return { flagged: false, words: [] };
      }
    } catch (_) {}
  }

  const openaiKey = Deno.env.get("OPENAI_API_KEY") || "";
  if (openaiKey) {
    try {
      const resp = await fetch("https://api.openai.com/v1/moderations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({ model: "omni-moderation-latest", input: text.slice(0, 3000) }),
      });
      if (resp.ok) {
        const json = await resp.json();
        const res = json?.results?.[0];
        if (res?.flagged) {
          return { flagged: true, words: ["p***hibited language"] };
        }
      }
    } catch (_) {}
  }

  return { flagged: false, words: [] };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const combined = [
      body.title,
      body.summary,
      body.price_text,
      body.business_name,
      body.location,
    ].filter(Boolean).join(" ");

    const listMatches = findWordlistMatches(combined);
    if (listMatches.length > 0) {
      return new Response(
        JSON.stringify({ flagged: true, maskedWords: listMatches, source: "wordlist" }),
        { headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    const ai = await checkWithAi(combined);
    if (ai.flagged) {
      return new Response(
        JSON.stringify({ flagged: true, maskedWords: ai.words, source: "ai" }),
        { headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ flagged: false, maskedWords: [], source: "clean" }),
      { headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ flagged: false, maskedWords: [], error: String(err) }),
      { headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }
});
