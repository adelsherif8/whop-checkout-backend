module.exports = async function handler(req, res) {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { cartTotal, cartItems, currency } = req.body;
    if (!currency) return res.status(400).json({ error: 'Missing currency' });

    if (!cartTotal || cartTotal <= 0) {
      return res.status(400).json({ error: 'Invalid cart total' });
    }

    const whopRes = await fetch('https://api.whop.com/api/v1/plans', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.WHOP_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        company_id: process.env.WHOP_COMPANY_ID,
        product_id: process.env.WHOP_PRODUCT_ID,
        plan_type: 'one_time',
        initial_price: cartTotal,
        currency,
        visibility: 'hidden',
        title: `Order #${Date.now()}`,
        custom_fields: [
          { id: 'shipping_name',    title: 'Full Name',         type: 'text', required: true },
          { id: 'shipping_address', title: 'Shipping Address',  type: 'text', required: true },
          { id: 'shipping_city',    title: 'City',              type: 'text', required: true },
          { id: 'shipping_zip',     title: 'ZIP / Postal Code', type: 'text', required: true },
          { id: 'shipping_country', title: 'Country',           type: 'text', required: true },
        ],
        metadata: {
          cart_items: JSON.stringify(cartItems),
        },
      }),
    });

    const plan = await whopRes.json();

    if (!whopRes.ok) {
      console.error('Whop plan creation failed:', plan);
      return res.status(500).json({ error: 'Failed to create checkout session' });
    }

    return res.status(200).json({
      plan_id: plan.id,
      purchase_url: plan.purchase_url,
    });

  } catch (err) {
    console.error('create-checkout error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
