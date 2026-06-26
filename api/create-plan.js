function getShipping(country, subtotal) {
  const rates = {
    'GB': [0, 0],
    'EG': [22.75, 32.50],
    'AL': [14.50, 15.50],
    'SA': [24.75, 32.50],
    'BE': [9.50, 10.00],
    'CA': [10.00, 15.00],
    'CY': [14.50, 15.50],
    'DE': [10.50, 11.00],
    'DK': [11.50, 12.75],
    'NL': [10.00, 15.00],
    'FR': [10.50, 11.00],
  };
  const r = rates[country];
  if (!r) return 19.73;
  return subtotal >= 65 ? r[1] : r[0];
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).end();

  try {
    const { total, currency, items, country, discount_code, discount_amount, shipping_address } = req.body;

    // total is already the final grand total (subtotal - discount + shipping), computed in the browser
    const grandTotal = parseFloat(total).toFixed(2);
    const shipping = 0; // already baked into total

    const cartItems = items ? JSON.parse(Buffer.from(items, 'base64').toString('utf8')) : [];

    // Whop internal_notes has a ~240 char limit — use short keys and aggressive truncation
    const asc = (s, max) => String(s || '').replace(/[^\x20-\x7E]/g, '').trim().slice(0, max);
    const sa = shipping_address || {};

    const notes = JSON.stringify({
      i: cartItems.map(i => ({
        t: asc(i.title, 12),
        v: asc(i.variant, 12),
        q: Number(i.quantity) || 0,
        p: Number(i.price) || 0,
      })),
      d: asc(discount_code, 20),
      a: parseFloat(discount_amount) || 0,
      g: parseFloat(grandTotal),
      s: {
        fn: asc(sa.first_name, 20),
        ln: asc(sa.last_name, 20),
        a1: asc(sa.address1, 30),
        ci: asc(sa.city, 20),
        zp: asc(sa.zip, 10),
        co: asc(sa.country, 3),
      },
    });

    const whopRes = await fetch(
      process.env.WHOP_SANDBOX === 'true'
        ? 'https://sandbox-api.whop.com/api/v1/plans'
        : 'https://api.whop.com/api/v1/plans',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.WHOP_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          company_id:     process.env.WHOP_COMPANY_ID,
          product_id:     process.env.WHOP_PRODUCT_ID,
          plan_type:      'one_time',
          initial_price:  parseFloat(grandTotal),
          currency:       currency.toLowerCase(),
          visibility:     'hidden',
          title:          `Order #${Date.now()}`,
          internal_notes: notes,
        }),
      }
    );

    const plan = await whopRes.json();

    if (!whopRes.ok || !plan.id) {
      console.error('Whop create-plan error:', JSON.stringify(plan));
      return res.status(500).json({ error: JSON.stringify(plan), whop: plan });
    }

    return res.status(200).json({
      plan_id:    plan.id,
      shipping:   shipping,
      grand_total: grandTotal,
    });

  } catch (err) {
    console.error('create-plan error:', err);
    return res.status(500).json({ error: err.message });
  }
};
