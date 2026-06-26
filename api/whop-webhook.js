const crypto = require('crypto');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const event = req.body;

  const paymentEvents = ['payment.succeeded', 'payment_succeeded', 'invoice_paid'];
  if (!paymentEvents.includes(event.type)) {
    return res.status(200).json({ received: true });
  }

  try {
    const payment       = event.data;
    const customerEmail = payment.user?.email || '';
    const billing       = payment.billing_address || {};

    let notes, cartItems, discountCode, discountAmount;
    try {
      notes = JSON.parse(payment.plan?.internal_notes || '{}');
      // support old array, old object (items/discount_code/shipping_address), new compact (i/d/a/s)
      cartItems      = Array.isArray(notes) ? notes : (notes.i || notes.items || []);
      discountCode   = Array.isArray(notes) ? '' : (notes.d || notes.discount_code || '');
      discountAmount = Array.isArray(notes) ? 0  : (notes.a || notes.discount_amount || 0);
      var rawAddr    = Array.isArray(notes) ? null : (notes.s || notes.shipping_address || null);
      var storedAddress = rawAddr ? {
        first_name: rawAddr.fn || rawAddr.first_name || '',
        last_name:  rawAddr.ln || rawAddr.last_name  || '',
        address1:   rawAddr.a1 || rawAddr.address1   || '',
        address2:   rawAddr.a2 || rawAddr.address2   || '',
        city:       rawAddr.ci || rawAddr.city        || '',
        zip:        rawAddr.zp || rawAddr.zip         || '',
        country:    rawAddr.co || rawAddr.country     || '',
      } : null;
    } catch (_) {
      cartItems = []; discountCode = ''; discountAmount = 0;
    }

    const lineItems = cartItems.map(item => ({
      title:    (item.t || item.title || '') + ((item.v || item.variant) ? ` - ${item.v || item.variant}` : ''),
      quantity: item.q || item.quantity,
      price:    ((item.p || item.price) / 100).toFixed(2),
    }));

    // Grand total stored in notes (most reliable — Whop payment fields vary)
    const paidTotal   = parseFloat(notes.g || payment.plan?.initial_price || payment.final_price || payment.amount || 0);
    const itemsTotal  = lineItems.reduce((s, i) => s + parseFloat(i.price) * (i.quantity || 1), 0);
    const shippingAmt = Math.max(0, paidTotal - itemsTotal + parseFloat(discountAmount || 0));
    const shippingLine = shippingAmt > 0.01 ? [{
      title: 'Standard Shipping',
      price: shippingAmt.toFixed(2),
      code:  'STANDARD',
    }] : [];

    // Prefer the address the customer filled in our form, fall back to Whop billing
    const shippingAddress = storedAddress ? {
      first_name: storedAddress.first_name || '',
      last_name:  storedAddress.last_name  || '',
      address1:   storedAddress.address1   || '',
      address2:   storedAddress.address2   || '',
      city:       storedAddress.city       || '',
      zip:        storedAddress.zip        || '',
      country:    storedAddress.country    || '',
    } : {
      name:     billing.name        || '',
      address1: billing.line1       || '',
      address2: billing.line2       || '',
      city:     billing.city        || '',
      zip:      billing.postal_code || '',
      country:  billing.country     || '',
    };

    const shopifyRes = await fetch(
      `https://${process.env.SHOPIFY_STORE_DOMAIN}/admin/api/2024-01/orders.json`,
      {
        method: 'POST',
        headers: {
          'X-Shopify-Access-Token': process.env.SHOPIFY_ACCESS_TOKEN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order: {
            line_items:               lineItems,
            shipping_lines:           shippingLine,
            transactions: paidTotal > 0 ? [{ kind: 'sale', status: 'success', amount: paidTotal.toFixed(2) }] : [],
            financial_status:         'paid',
            send_receipt:             true,
            send_fulfillment_receipt: true,
            note: `Paid via Whop | Payment: ${payment.id}`,
            source_name: 'whop',
            ...(discountCode && discountAmount > 0 ? {
              discount_codes: [{ code: discountCode, amount: discountAmount.toFixed(2), type: 'fixed_amount' }],
            } : {}),
            customer: {
              email:      customerEmail,
              first_name: storedAddress?.first_name || (billing.name || '').split(' ')[0] || 'Customer',
              last_name:  storedAddress?.last_name  || (billing.name || '').split(' ').slice(1).join(' ') || '.',
            },
            shipping_address: shippingAddress,
            billing_address:  shippingAddress,
          },
        }),
      }
    );

    const shopifyOrder = await shopifyRes.json();

    if (!shopifyRes.ok) {
      console.error('Shopify order creation failed:', JSON.stringify(shopifyOrder));
      return res.status(500).json({ error: 'Failed to create Shopify order', details: shopifyOrder });
    }

    console.log('Shopify order created:', shopifyOrder.order?.id);
    return res.status(200).json({ success: true, order_id: shopifyOrder.order?.id });

  } catch (err) {
    console.error('whop-webhook error:', err);
    return res.status(500).json({ error: err.message });
  }
};
