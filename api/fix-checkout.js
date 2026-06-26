// Automatically disables the Whop checkout override on the live Shopify
// theme and restores native Shopify add-to-cart / checkout.
//
// It does NOT touch the Whop backend — only the storefront theme code that
// hijacks the checkout button. The original code is backed up into a hidden
// snippet so it can be restored (re-enabled) with one click.
//
//   /api/fix-checkout?token=...&shop=...              -> dry run (preview)
//   /api/fix-checkout?token=...&shop=...&apply=true   -> apply the fix
//   /api/fix-checkout?token=...&shop=...&restore=true -> undo (re-enable Whop)

const API_VERSION = '2024-10';
const BACKUP_KEY = 'snippets/whop-disabled-backup.liquid';

// Anything matching this in a theme file is treated as Whop integration code.
const MARK = /whop|create-checkout|js\.whop\.com|whop-backend/i;

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function shopify(shop, token) {
  const base = `https://${shop}/admin/api/${API_VERSION}`;
  return {
    async get(path) {
      const r = await fetch(`${base}${path}`, {
        headers: { 'X-Shopify-Access-Token': token },
      });
      if (!r.ok) throw new Error(`GET ${path} -> ${r.status} ${await r.text()}`);
      return r.json();
    },
    async putAsset(themeId, key, value) {
      const r = await fetch(`${base}/themes/${themeId}/assets.json`, {
        method: 'PUT',
        headers: {
          'X-Shopify-Access-Token': token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ asset: { key, value } }),
      });
      if (!r.ok) throw new Error(`PUT ${key} -> ${r.status} ${await r.text()}`);
      return r.json();
    },
  };
}

// Run async fn over items with bounded concurrency.
async function mapLimit(items, limit, fn) {
  const out = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

// Remove Whop integration from a Liquid file. Returns the cleaned source and
// the exact snippets that were removed (for review / backup).
function stripWhop(src) {
  const removed = [];
  let out = src;

  // 1. <script> blocks that contain Whop code (the checkout hijack lives here).
  out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => {
    if (MARK.test(m)) {
      removed.push(m);
      return '';
    }
    return m;
  });

  // 2. Whop embed iframes.
  out = out.replace(/<iframe\b[^>]*whop[^>]*>[\s\S]*?<\/iframe>/gi, (m) => {
    removed.push(m);
    return '';
  });

  // 3. Whop checkout embed containers.
  out = out.replace(/<div\b[^>]*data-whop-checkout[^>]*>[\s\S]*?<\/div>/gi, (m) => {
    removed.push(m);
    return '';
  });
  out = out.replace(/<div\b[^>]*data-whop-checkout[^>]*\/?>(?!<\/div>)/gi, (m) => {
    removed.push(m);
    return '';
  });

  // Tidy up the blank lines the removals leave behind.
  out = out.replace(/\n{3,}/g, '\n\n');
  return { out, removed };
}

function page(title, body) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
  body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#1a1a1a;line-height:1.5}
  h1{font-size:22px} h2{font-size:16px;margin-top:28px}
  .btn{display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;margin-top:8px}
  .btn.ghost{background:#fff;color:#111;border:1px solid #ccc}
  .ok{color:#0a7d31} .warn{color:#b06f00}
  pre{background:#0d1117;color:#c9d1d9;padding:14px;border-radius:8px;overflow:auto;font-size:12px;max-height:340px}
  .file{border:1px solid #e3e3e3;border-radius:8px;padding:14px 16px;margin:14px 0}
  .tag{display:inline-block;background:#eef;border-radius:4px;padding:2px 8px;font-size:12px}
</style></head><body>${body}</body></html>`;
}

module.exports = async function handler(req, res) {
  const { token, shop, apply, restore } = req.query;
  if (!token || !shop) {
    return res.status(400).send(page('Missing params',
      '<h1>Missing token or shop.</h1><p>Start from <code>/api/auth</code>.</p>'));
  }

  const api = shopify(shop, token);
  res.setHeader('Content-Type', 'text/html');

  try {
    // Locate the live (published) theme.
    const { themes } = await api.get('/themes.json');
    const main = themes.find((t) => t.role === 'main');
    if (!main) throw new Error('No published (main) theme found.');

    // ---- RESTORE / UNDO -------------------------------------------------
    if (restore === 'true') {
      let backup;
      try {
        const r = await api.get(
          `/themes/${main.id}/assets.json?asset[key]=${encodeURIComponent(BACKUP_KEY)}`
        );
        backup = r.asset.value;
      } catch {
        return res.status(404).send(page('Nothing to undo',
          '<h1>No backup found.</h1><p>The Whop integration was never disabled by this tool.</p>'));
      }
      const b64 = (backup.match(/BACKUP::([A-Za-z0-9+/=]+)::/) || [])[1];
      const store = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
      for (const [key, value] of Object.entries(store)) {
        await api.putAsset(main.id, key, value);
      }
      return res.status(200).send(page('Whop re-enabled',
        `<h1 class="ok">✓ Whop checkout re-enabled.</h1>
         <p>Restored ${Object.keys(store).length} file(s) on theme <b>${esc(main.name)}</b>.</p>`));
    }

    // ---- SCAN -----------------------------------------------------------
    const { assets } = await api.get(`/themes/${main.id}/assets.json`);
    const liquidKeys = assets
      .map((a) => a.key)
      .filter((k) => /\.liquid$/.test(k) && k !== BACKUP_KEY);
    const otherKeys = assets
      .map((a) => a.key)
      .filter((k) => /\.(js|json)$/.test(k));

    // Fetch and scan every Liquid file (bounded concurrency to respect limits).
    const liquidFiles = await mapLimit(liquidKeys, 6, async (key) => {
      const r = await api.get(
        `/themes/${main.id}/assets.json?asset[key]=${encodeURIComponent(key)}`
      );
      return { key, value: r.asset.value || '' };
    });

    const hits = [];
    for (const f of liquidFiles) {
      if (!MARK.test(f.value)) continue;
      const { out, removed } = stripWhop(f.value);
      if (removed.length) hits.push({ ...f, cleaned: out, removed });
    }

    // Flag JS/JSON files that mention Whop but that we won't auto-edit.
    const flagged = [];
    await mapLimit(otherKeys, 6, async (key) => {
      const r = await api.get(
        `/themes/${main.id}/assets.json?asset[key]=${encodeURIComponent(key)}`
      );
      if (MARK.test(r.asset.value || '')) flagged.push(key);
    });

    if (!hits.length) {
      const flagMsg = flagged.length
        ? `<p class="warn">Heads up: Whop is also referenced in: ${flagged.map(esc).join(', ')} — these weren't auto-edited.</p>`
        : '';
      return res.status(200).send(page('Nothing to remove',
        `<h1>No Whop checkout script found in your theme's Liquid files.</h1>
         <p>Theme: <b>${esc(main.name)}</b>. It may already be disabled, or the code lives in an app block.</p>${flagMsg}`));
    }

    const q = `token=${encodeURIComponent(token)}&shop=${encodeURIComponent(shop)}`;

    // ---- APPLY ----------------------------------------------------------
    if (apply === 'true') {
      // Back up originals first (only if no backup exists yet, to preserve
      // the true pre-fix state across repeated runs).
      let backupExists = true;
      try {
        await api.get(`/themes/${main.id}/assets.json?asset[key]=${encodeURIComponent(BACKUP_KEY)}`);
      } catch {
        backupExists = false;
      }
      if (!backupExists) {
        const store = {};
        for (const h of hits) store[h.key] = h.value;
        const b64 = Buffer.from(JSON.stringify(store), 'utf8').toString('base64');
        const backupLiquid = `{%- comment -%}\nWhop checkout backup (auto-generated). Do not edit.\nBACKUP::${b64}::\n{%- endcomment -%}\n`;
        await api.putAsset(main.id, BACKUP_KEY, backupLiquid);
      }

      for (const h of hits) {
        await api.putAsset(main.id, h.key, h.cleaned);
      }

      return res.status(200).send(page('Done', `
        <h1 class="ok">✓ Native Shopify checkout restored.</h1>
        <p>Edited ${hits.length} file(s) on theme <b>${esc(main.name)}</b>. The Whop backend is untouched.</p>
        <p>Removed the Whop override from: ${hits.map((h) => `<span class="tag">${esc(h.key)}</span>`).join(' ')}</p>
        <h2>Re-enable Whop later</h2>
        <p>One click restores everything exactly as it was:</p>
        <a class="btn ghost" href="/api/fix-checkout?${q}&restore=true">↩ Undo (re-enable Whop)</a>
      `));
    }

    // ---- DRY RUN (preview) ---------------------------------------------
    const filesHtml = hits.map((h) => `
      <div class="file">
        <b>${esc(h.key)}</b> — ${h.removed.length} Whop block(s) will be removed:
        <pre>${h.removed.map(esc).join('\n\n/* ---- next block ---- */\n\n')}</pre>
      </div>`).join('');

    const flagMsg = flagged.length
      ? `<p class="warn">Note: Whop is also referenced in ${flagged.map(esc).join(', ')} (JS/JSON) — not auto-edited; tell me if checkout still misbehaves after applying.</p>`
      : '';

    return res.status(200).send(page('Preview', `
      <h1>Preview: disable Whop, restore native checkout</h1>
      <p>Theme: <b>${esc(main.name)}</b>. Below is exactly what will be removed. Native
         <code>add to cart</code> / <code>checkout</code> will work again. The Whop backend stays intact.</p>
      ${filesHtml}
      ${flagMsg}
      <h2>Apply</h2>
      <a class="btn" href="/api/fix-checkout?${q}&apply=true">✓ Apply fix (restore native checkout)</a>
    `));
  } catch (err) {
    return res.status(500).send(page('Error',
      `<h1>Something went wrong.</h1><pre>${esc(err.message)}</pre>`));
  }
};
