// Vercel serverless function
// Environment Variables:
// GEMINI_API_KEY (required)
// GEMINI_MODEL (optional)


// --- Supabase: login check + credit system ---
// Vercel Environment Variables:
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (secret, server-only)
const SB_URL = process.env.SUPABASE_URL;
const SB_SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function getUser(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || !SB_URL || !SB_SERVICE) return null;
  const r = await fetch(`${SB_URL}/auth/v1/user`, {
    headers: { apikey: SB_SERVICE, Authorization: `Bearer ${token}` }
  });
  if (!r.ok) return null;
  return r.json();
}

async function getProfile(userId) {
  const r = await fetch(
    `${SB_URL}/rest/v1/profiles?id=eq.${userId}&select=plan,credits`,
    { headers: { apikey: SB_SERVICE, Authorization: `Bearer ${SB_SERVICE}` } }
  );
  const rows = await r.json();
  return Array.isArray(rows) ? rows[0] : null;
}

async function setCredits(userId, credits) {
  await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${userId}`, {
    method: "PATCH",
    headers: {
      apikey: SB_SERVICE,
      Authorization: `Bearer ${SB_SERVICE}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify({ credits, updated_at: new Date().toISOString() })
  });
}

const STYLES = [
  "Cream grid background with a bold deep-green diagonal block across the lower half; product centered on the diagonal; two-line headline top-center (line 1 green, line 2 black, heavy Bangla display font); small brand logo at top; orange rounded phone pill bottom-center; a few floating green leaves.",

  "Clean white marble-swirl background; large product jar on the right, the raw food in a white bowl on the left; black bold headline top-center with one curved black swoosh underline; logo top-left; red 'Order Now' pill with phone number bottom-left.",

  "Dark full-bleed close-up texture of the raw ingredient as background; product tilted about 20 degrees at center; angled white headline on the right with one word in thick brush lettering and a white swoosh underline; logo top-left; red order pill and phone bottom-right.",

  "Concept/metaphor hero poster on a soft light-green gradient: a surreal visual metaphor of the benefit fills left/center; product on a round podium lower-right; headline top with one phrase in a pink/red highlighted box and green accent text; round logo top-left; green WhatsApp-style order bar at bottom.",

  "Lifestyle photo: realistic South Asian person holding or using the product in a golden-hour field or cozy room; product on a green satin-draped table; big orange-brown headline with one number/word inside a green pill; round logo top-left; green order bar bottom-right.",

  "Moody cinematic dark-green scene with green glow lighting and an emotional human moment; headline lower-left in white with the key word in bright lime; product bottom-right; red hotline pill bottom-left.",

  "Infographic: light grey/white background, product bottle left, headline top-right in black plus orange, four numbered benefit cards stacked on the right, ingredients in a wooden bowl bottom-right, round call-agent icon and orange phone bar bottom-left.",

  "Warm pale-yellow background with soft light rays and floating ingredient pieces; ingredient in a wooden bowl center, product bottle on the right; dark-brown headline top-center with key words in orange; orange order button bottom-left, orange phone pill bottom-right.",

  "Green concentric radial circles background; ingredient in a white bowl large at center-right; small lead line top-left then huge bold orange-brown words; gold rounded tag label with the variety name; logo top-right; phone with icon bottom-center.",

  "Hand-drawn ink line-art rural Bangladesh scene with light wash as background; large product jar in the foreground center; headline top (first word orange, second line black); logo top-left; phone bottom-left, website bottom-right.",

  "Dark blurred green bokeh nature backdrop; product on a rustic wooden podium; headline at left in white with one key word enlarged; round white logo top-left; subtle leaves in foreground corner."
];

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }

  try {
    // Login + credit check (server-side, cannot be bypassed from the browser)
    const authUser = await getUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "আগে Google দিয়ে লগইন করুন" });
    }
    const profile = await getProfile(authUser.id);
    if (!profile) {
      return res.status(403).json({ error: "আপনার অ্যাকাউন্ট পাওয়া যায়নি, আবার লগইন করুন" });
    }
    if (profile.credits <= 0) {
      return res.status(402).json({ error: "ক্রেডিট শেষ! Dashboard থেকে Pro বা Max প্ল্যান নিন" });
    }

    const {
      headline = "",
      info = "",
      extra = "",
      ratio = "1:1",
      style = 0,
      images = [],
      refs = []
    } = req.body || {};

    if (!headline.trim()) {
      return res.status(400).json({ error: "হেডলাইন দিন" });
    }

    const key = process.env.GEMINI_API_KEY;

    if (!key) {
      return res.status(500).json({
        error: "GEMINI_API_KEY সেট করা নেই"
      });
    }

    // Updated Gemini model
    const model =
      process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    const useRef = Array.isArray(refs) && refs.length > 0;

    const styleIndex =
      Math.abs(parseInt(style, 10) || 0) % STYLES.length;

    const styleText = STYLES[styleIndex];

    const sys = `You are an expert Bangladeshi social-media ad designer and prompt engineer for AI image generators.

Write ONE ready-to-paste image generation prompt in English, but all on-image Bangla text must be written exactly in Bangla inside quotes.

${
  useRef
    ? "STYLE SOURCE: the attached REFERENCE images. Copy their theme, layout, composition, font style, color palette, background style, lighting, decorative elements, CTA/button style and spacing exactly."
    : "STYLE SOURCE (copy every element exactly): " + styleText
}

RULES:
- Copy the style system completely, but create a NEW, UNIQUE design for this user's content.
- Never reuse the reference's text, product, person, logo or exact scene.
- Use the attached PRODUCT images as the hero.
- Keep product shape, label and colors unchanged.
- Follow the user's headline and information exactly.
- Follow the user's extra instruction above all else.
- Specify canvas ratio: ${ratio}.
- Specify background, layout, positions, headline typography and colors with hex codes.
- Specify subtext, product placement, lighting and decorative elements.
- Specify CTA button, phone and logo placement using only details the user provided.
- Add: "Bangla spelling must be exact, no extra or garbled text, high resolution, professional ad poster."

Output only the final prompt, no explanation.`;

    const user = `Headline: ${headline}
Product/service info: ${info}
Extra instruction: ${extra || "none"}`;

    const parts = [
      {
        text: sys + "\n\n" + user
      }
    ];

    const addImages = (label, arr, limit) => {
      if (!Array.isArray(arr)) return;

      arr.slice(0, limit).forEach((d) => {
        const match = /^data:(.+?);base64,(.+)$/.exec(d || "");

        if (match) {
          parts.push({ text: label });

          parts.push({
            inline_data: {
              mime_type: match[1],
              data: match[2]
            }
          });
        }
      });
    };

    addImages("PRODUCT image:", images, 3);
    addImages("REFERENCE style image:", refs, 2);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },

        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts
            }
          ]
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("Gemini API Error:", result.error);

      return res.status(500).json({
        error:
          result.error?.message || "Gemini API error"
      });
    }

    const prompt = (
      result.candidates?.[0]?.content?.parts || []
    )
      .map((p) => p.text || "")
      .join("")
      .trim();

    if (!prompt) {
      return res.status(500).json({
        error: "AI কোনো Prompt তৈরি করতে পারেনি। আবার চেষ্টা করুন।"
      });
    }

    const remaining = profile.credits - 1;
    await setCredits(authUser.id, remaining);

    return res.status(200).json({
      prompt,
      credits: remaining,
      plan: profile.plan
    });

  } catch (error) {
    console.error("Server Error:", error);

    return res.status(500).json({
      error: String(error.message || error)
    });
  }
};
