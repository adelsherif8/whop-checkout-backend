module.exports = async function handler(req, res) {
  const { total, currency, items } = req.query;
  const cartItems = items ? JSON.parse(Buffer.from(items, 'base64').toString('utf8')) : [];
  const subtotal = parseFloat(total);

  const body = {
    company_id:    process.env.WHOP_COMPANY_ID,
    product_id:    process.env.WHOP_PRODUCT_ID,
    plan_type:     'one_time',
    initial_price: subtotal,
    currency:      (currency || 'gbp').toLowerCase(),
    visibility:    'hidden',
    title:         `Order #${Date.now()}`,
    internal_notes: JSON.stringify(cartItems.map(i => ({ title: i.title, variant: i.variant || '', quantity: i.quantity, price: i.price }))),
  };

  const r = await fetch('https://api.whop.com/api/v1/plans', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.WHOP_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const text = await r.text();
  return res.status(200).json({ status: r.status, body: text, key_prefix: process.env.WHOP_API_KEY?.slice(0, 20) });
};
