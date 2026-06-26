module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  try {
    const { code, subtotal } = req.body;
    if (!code) return res.status(400).json({ valid: false, error: 'No code provided' });

    const domain = process.env.SHOPIFY_STORE_DOMAIN;
    const token = process.env.SHOPIFY_ACCESS_TOKEN;
    const headers = { 'X-Shopify-Access-Token': token, 'Content-Type': 'application/json' };

    // Step 1: Look up the discount code
    const lookupRes = await fetch(
      `https://${domain}/admin/api/2024-01/discount_codes/lookup.json?code=${encodeURIComponent(code)}`,
      { headers }
    );

    if (lookupRes.status === 404) {
      return res.status(200).json({ valid: false, error: 'Invalid discount code' });
    }
    if (!lookupRes.ok) {
      const text = await lookupRes.text();
      return res.status(200).json({ valid: false, error: 'Invalid discount code', _debug: text.slice(0, 200) });
    }

    const { discount_code } = await lookupRes.json();
    if (!discount_code) return res.status(200).json({ valid: false, error: 'Invalid discount code' });

    // Step 2: Get the price rule to find discount value/type
    const ruleRes = await fetch(
      `https://${domain}/admin/api/2024-01/price_rules/${discount_code.price_rule_id}.json`,
      { headers }
    );
    const { price_rule } = await ruleRes.json();
    if (!price_rule) return res.status(200).json({ valid: false, error: 'Invalid discount code' });

    // Check minimum subtotal requirement
    const minSubtotal = price_rule.prerequisite_subtotal_range?.greater_than_or_equal_to;
    if (minSubtotal && subtotal < parseFloat(minSubtotal)) {
      return res.status(200).json({
        valid: false,
        error: `Minimum order of £${parseFloat(minSubtotal).toFixed(2)} required`,
      });
    }

    // Calculate discount amount
    let discountAmount = 0;
    let pct = 0;

    if (price_rule.value_type === 'percentage') {
      pct = Math.abs(parseFloat(price_rule.value));
      discountAmount = parseFloat((subtotal * pct / 100).toFixed(2));
    } else {
      discountAmount = parseFloat(Math.min(Math.abs(parseFloat(price_rule.value)), subtotal).toFixed(2));
    }

    return res.status(200).json({
      valid: true,
      discount_amount: discountAmount,
      discount_label: pct > 0 ? `${pct}% off` : `£${discountAmount.toFixed(2)} off`,
    });

  } catch (err) {
    console.error('validate-discount error:', err);
    return res.status(500).json({ valid: false, error: 'Server error' });
  }
};
