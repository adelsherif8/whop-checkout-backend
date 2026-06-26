module.exports = async function handler(req, res) {
  const r = await fetch(`https://api.whop.com/api/v1/products?company_id=${process.env.WHOP_COMPANY_ID}`, {
    headers: { 'Authorization': `Bearer ${process.env.WHOP_API_KEY}` },
  });
  const data = await r.json();
  res.status(200).json(data);
};
