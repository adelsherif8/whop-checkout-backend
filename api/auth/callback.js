module.exports = async function handler(req, res) {
  const { code, shop } = req.query;
  if (!code || !shop) return res.status(400).send('Missing code or shop');

  const tokenRes = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.SHOPIFY_CLIENT_ID,
      client_secret: process.env.SHOPIFY_CLIENT_SECRET,
      code,
    }),
  });

  const data = await tokenRes.json();

  if (!data.access_token) {
    return res.status(500).send('Failed: ' + JSON.stringify(data));
  }

  // If the merchant granted theme scopes, jump straight into the
  // storefront fix flow (scan for the Whop checkout script). Otherwise
  // fall back to the manual token display.
  const hasThemeScope = (data.scope || '').includes('write_themes');
  if (hasThemeScope) {
    return res.redirect(
      `/api/fix-checkout?token=${encodeURIComponent(data.access_token)}&shop=${encodeURIComponent(shop)}`
    );
  }

  return res.status(200).send(`
    <h2>Copy this token into Vercel as SHOPIFY_ACCESS_TOKEN:</h2>
    <code style="font-size:16px;background:#f0f0f0;padding:12px;display:block;word-break:break-all;">${data.access_token}</code>
    <p>Scopes granted: ${data.scope}</p>
  `);
};
