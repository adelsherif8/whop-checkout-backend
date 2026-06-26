module.exports = async function handler(req, res) {
  // Try creating a plan with minimum fields
  const body = {
    company_id: process.env.WHOP_COMPANY_ID,
    product_id: process.env.WHOP_PRODUCT_ID,
    plan_type: 'one_time',
    initial_price: 1.00,
    currency: 'usd',
    visibility: 'hidden',
    title: 'Debug Test',
  };

  const r = await fetch('https://api.whop.com/api/v1/plans', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.WHOP_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await r.json();
  res.status(200).json({
    status: r.status,
    sent: body,
    received: data,
    env_check: {
      has_api_key: !!process.env.WHOP_API_KEY,
      has_company_id: !!process.env.WHOP_COMPANY_ID,
      company_id: process.env.WHOP_COMPANY_ID,
      has_product_id: !!process.env.WHOP_PRODUCT_ID,
      product_id: process.env.WHOP_PRODUCT_ID,
    }
  });
};
