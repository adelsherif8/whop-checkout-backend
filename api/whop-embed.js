module.exports = function handler(req, res) {
  const { plan_id, email, sandbox } = req.query;
  if (!plan_id) return res.status(400).send('Missing plan_id');

  const safeEmail   = (email   || '').replace(/"/g, '');
  const emailAttr   = safeEmail ? ` data-whop-checkout-prefill-email="${safeEmail}"` : '';
  const sandboxAttr = sandbox === 'true' ? ' data-whop-checkout-environment="sandbox"' : '';

  const html = `<!DOCTYPE html>
<html>
<head><style>*{box-sizing:border-box;margin:0;padding:0}body{margin:0}</style></head>
<body>
<div data-whop-checkout-plan-id="${plan_id}"
     data-whop-checkout-theme="light"
     data-whop-checkout-on-complete="onWhopComplete"${emailAttr}${sandboxAttr}></div>
<script src="https://js.whop.com/static/checkout/loader.js"><\/script>
<script>
function onWhopComplete() {
  window.parent.postMessage({ type: 'whop_complete' }, '*');
}
<\/script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(html);
};
