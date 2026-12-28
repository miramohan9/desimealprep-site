// desimealprep.com: static site + one small API for free downloads.
// POST /api/free  {email, item}  -> saves the email, returns the download links.

const FREE_ITEMS = {
  "wardrobe-pages": {
    letter: "/dl/w8k3p6/my-wardrobe-pages-us-letter.pdf",
    a4: "/dl/w8k3p6/my-wardrobe-pages-a4.pdf",
  },
  "habit-sheets": {
    letter: "/dl/h4m9t2/small-habits-sheets-us-letter.pdf",
    a4: "/dl/h4m9t2/small-habits-sheets-a4.pdf",
  },
};

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/free") return env.ASSETS.fetch(request);
    if (request.method !== "POST") return json({ ok: false, error: "Use POST" }, 405);

    let body;
    try {
      body = await request.json();
    } catch (e) {
      body = null;
    }
    if (!body || typeof body !== "object") {
      return json({ ok: false, error: "Please enter your email address." }, 400);
    }

    const item = String(body.item || "");
    const files = Object.hasOwn(FREE_ITEMS, item) ? FREE_ITEMS[item] : null;
    if (!files) return json({ ok: false, error: "Unknown download." }, 400);
    if (String(body.website || "")) return json({ ok: true, files }); // bot trap: nothing saved

    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254) {
      return json({ ok: false, error: "Please enter a valid email address." }, 400);
    }

    // If saving fails, still give the person the pages they asked for.
    try {
      const now = new Date().toISOString();
      const key = "email:" + email;
      const rec = (await env.EMAILS.get(key, "json")) || { email, first: now, items: [] };
      rec.last = now;
      if (!rec.items.includes(item)) rec.items.push(item);
      rec.country = request.cf && request.cf.country;
      await env.EMAILS.put(key, JSON.stringify(rec), {
        metadata: { first: rec.first, items: rec.items.join(",") },
      });
    } catch (e) {
      console.error("Could not save email signup", e);
    }

    return json({ ok: true, files });
  },
};
