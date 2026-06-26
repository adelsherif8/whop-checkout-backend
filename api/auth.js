// One-time OAuth handler to get your Shopify access token
// Visit: https://whop-backend-beta.vercel.app/api/auth to start

const SCOPES = 'write_orders,read_orders,read_price_rules,read_discounts,read_themes,write_themes';
const REDIRECT_URI = 'https://whop-backend-beta.vercel.app/api/auth/callback';

module.exports = async function handler(req, res) {
  const shop = 'easy-scoop-3191.myshopify.com';
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const state = Math.random().toString(36).substring(2);

  const installUrl = `https://${shop}/admin/oauth/authorize?client_id=${clientId}&scope=${SCOPES}&redirect_uri=${REDIRECT_URI}&state=${state}`;

  res.redirect(installUrl);
};
