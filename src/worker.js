// desihomemakinginusa.com: static site + one small API for free downloads.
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
  "home-quiz": {
    letter: "/dl/q7n2v5/do-we-both-know-our-home-us-letter.pdf",
    a4: "/dl/q7n2v5/do-we-both-know-our-home-a4.pdf",
  },
};

// The site moved here from desimealprep.com. Every old link opens the same page on the new address.
const HOME = "desihomemakinginusa.com";
const OLD_HOSTS = ["desimealprep.com", "www.desimealprep.com", "www.desihomemakinginusa.com"];

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

// Saves the email, trying 3 times. Returns true only if it was saved.
async function saveSignup(env, email, item, country, suspicious) {
  const key = "email:" + email;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const now = new Date().toISOString();
      const old = await env.EMAILS.get(key, "json");
      const rec = old || { email, first: now, items: [] };
      rec.last = now;
      if (!rec.items.includes(item)) rec.items.push(item);
      rec.country = country;
      if (suspicious && !old) rec.check = true;
      if (!suspicious) delete rec.check;
      await env.EMAILS.put(key, JSON.stringify(rec), {
        metadata: { first: rec.first, items: rec.items.join(",") },
      });
      return true;
    } catch (e) {
      console.error(`Could not save signup for ${item} (try ${attempt} of 3)`, e);
      // Cloudflare allows one write per second for the same email.
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1100));
    }
  }
  return false;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // The form is still answered on the old address, for pages people already have open.
    if (OLD_HOSTS.includes(url.hostname) && url.pathname !== "/api/free") {
      return Response.redirect(`https://${HOME}${url.pathname}${url.search}`, 301);
    }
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
    // Hidden box: people never see it, but a browser's autofill might fill it. Save anyway, marked "check".
    const suspicious = Boolean(String(body.website || ""));

    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254) {
      return json({ ok: false, error: "Please enter a valid email address." }, 400);
    }

    // Only say "ready" once the email is really saved.
    if (!(await saveSignup(env, email, item, request.cf && request.cf.country, suspicious))) {
      return json({ ok: false, error: "Sorry, we could not save your email. Please press the button again." }, 503);
    }

    return json({ ok: true, files });
  },
};
