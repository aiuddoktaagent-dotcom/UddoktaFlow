// Vercel serverless function. Env vars: GEMINI_API_KEY (required), GEMINI_MODEL (optional)
const STYLES = [
"Cream grid background with a bold deep-green diagonal block across the lower half; product centered on the diagonal; two-line headline top-center (line 1 green, line 2 black, heavy Bangla display font); small brand logo at top; orange rounded phone pill bottom-center; a few floating green leaves.",
"Clean white marble-swirl background; large product jar on the right, the raw food in a white bowl on the left; black bold headline top-center with one curved black swoosh underline; logo top-left; red 'Order Now' pill with phone number bottom-left.",
"Dark full-bleed close-up texture of the raw ingredient as background; product tilted about 20 degrees at center; angled white headline on the right with one word in thick brush lettering and a white swoosh underline; logo top-left; red order pill and phone bottom-right.",
"Concept/metaphor hero poster on a soft light-green gradient: a surreal visual metaphor of the benefit (organ, hero-cape fruit, boxing glove vs cell) fills left/center; product on a round podium lower-right; headline top with one phrase in a pink/red highlighted box and green accent text; round logo top-left; green WhatsApp-style order bar at bottom.",
"Lifestyle photo: realistic South Asian person holding or using the product in a golden-hour field or cozy room; product on a green satin-draped table; big orange-brown headline with one number/word inside a green pill; round logo top-left; green order bar bottom-right.",
"Moody cinematic dark-green scene with green glow lighting and an emotional human moment (e.g. sleepless night); headline lower-left in white with the key word in bright lime; product bottom-right; red hotline pill bottom-left.",
"Infographic: light grey/white background, product bottle left, headline top-right in black plus orange, four numbered benefit cards (orange number tabs, rounded outlined boxes) stacked on the right, ingredients in a wooden bowl bottom-right, round call-agent icon and orange phone bar bottom-left.",
"Warm pale-yellow background with soft light rays and floating ingredient pieces with motion blur; ingredient in a wooden bowl center, product bottle on the right; dark-brown headline top-center with key words in orange; orange order button bottom-left, orange phone pill bottom-right.",
"Green concentric radial circles background; ingredient in a white bowl large at center-right; small lead line top-left then huge bold orange-brown words; gold rounded tag label with the variety name; logo top-right; phone with icon bottom-center.",
"Hand-drawn ink line-art rural Bangladesh scene with light wash as background; large product jar in the foreground center; headline top (first word orange, second line black); logo top-left; phone bottom-left, website bottom-right.",
"Dark blurred green bokeh nature backdrop; product on a rustic wooden podium; headline at left in white with one key word enlarged; round white logo top-left; subtle leaves in foreground corner."
];

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  try {
    const { headline = "", info = "", extra = "", ratio = "1:1", style = 0, images = [], refs = [] } = req.body || {};
    if (!headline) return res.status(400).json({ error: "হেডলাইন দিন" });
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(500).json({ error: "GEMINI_API_KEY সেট করা নেই" });
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const useRef = refs.length > 0;
    const styleText = STYLES[(parseInt(style) || 0) % STYLES.length];

    const sys = `You are an expert Bangladeshi social-media ad designer and prompt engineer for AI image generators.
Write ONE ready-to-paste image generation prompt (in English, but all on-image Bangla text written exactly in Bangla inside quotes).
${useRef
  ? "STYLE SOURCE: the attached REFERENCE images. Copy their theme, layout, composition, font style, color palette, background style, lighting, decorative elements, CTA/button style and spacing exactly."
  : "STYLE SOURCE (copy every element exactly): " + styleText}
RULES:
- Copy the style system completely, but create a NEW, UNIQUE design for this user's content: never reuse the reference's text, product, person, logo or exact scene.
- Use the attached PRODUCT image(s) as the hero: keep product shape, label and colors unchanged.
- Follow the user's headline and info exactly; follow the user's extra instruction above all else.
- Specify: canvas ratio ${ratio}; background; layout with positions; headline text and typography (bold Bangla display font, colors with hex); subtext; product placement and lighting; decorative elements; CTA button/phone/logo placement (use only details the user gave).
- Add: "Bangla spelling must be exact, no extra or garbled text, high resolution, professional ad poster."
Output only the final prompt, no explanation.`;

    const user = `Headline: ${headline}\nProduct/service info: ${info}\nExtra instruction: ${extra || "none"}`;
    const parts = [{ text: sys + "\n\n" + user }];
    const add = (label, arr) => arr.forEach(d => {
      const m = /^data:(.+?);base64,(.+)$/.exec(d || "");
      if (m) { parts.push({ text: label }); parts.push({ inline_data: { mime_type: m[1], data: m[2] } }); }
    });
    add("PRODUCT image:", images.slice(0, 3));
    add("REFERENCE style image:", refs.slice(0, 2));

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts }] })
    });
    const j = await r.json();
    if (!r.ok) return res.status(500).json({ error: j.error?.message || "Gemini error" });
    const prompt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
    res.status(200).json({ prompt });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
};
