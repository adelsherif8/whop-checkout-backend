module.exports = async function handler(req, res) {
  try {
    const { currency, items } = req.query; // total param intentionally ignored — computed from items
    if (!currency || !items) return res.status(400).send('Missing cart data');

    const cartItems = items ? JSON.parse(Buffer.from(items, 'base64').toString('utf8')) : [];
    if (!cartItems.length) return res.status(400).send('Empty cart');

    const sym = { gbp: '£', usd: '$', eur: '€' }[currency.toLowerCase()] || currency.toUpperCase();
    const totalQty = cartItems.reduce((s, i) => s + i.quantity, 0);
    // Always compute from items — never trust the URL total
    const subtotal = cartItems.reduce((s, i) => s + (i.price * i.quantity), 0) / 100;

    // Create initial plan with UK pricing (free shipping)
    const plan = await createWhopPlan(subtotal, currency, cartItems, process.env);
    if (!plan || !plan.id) {
      return res.status(500).send('Error creating checkout: ' + JSON.stringify(plan));
    }

    const itemsHTML = cartItems.map(item => `
      <div style="display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-bottom:1px solid #e5e5e5;">
        <div style="position:relative;flex-shrink:0;">
          ${item.image
            ? `<img src="${esc(item.image)}" alt="" style="width:56px;height:56px;border-radius:6px;border:1px solid #e0e0e0;object-fit:cover;">`
            : `<div style="width:56px;height:56px;border-radius:6px;border:1px solid #e0e0e0;background:#f5f5f5;"></div>`}
          <span style="position:absolute;top:-8px;right:-8px;background:#717171;color:#fff;border-radius:50%;width:20px;height:20px;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;">${item.quantity}</span>
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:500;color:#1a1a1a;font-size:13px;line-height:1.4;">${esc(item.title)}</div>
          ${item.variant ? `<div style="font-size:12px;color:#717171;margin-top:2px;">${esc(item.variant)}</div>` : ''}
        </div>
        <div style="font-weight:500;color:#1a1a1a;white-space:nowrap;">${sym}${((item.price * item.quantity) / 100).toFixed(2)}</div>
      </div>`).join('');

    const sandbox = process.env.WHOP_SANDBOX === 'true';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Easy Scoop – Checkout</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;color:#333;background:#fff}
    input,select{width:100%;padding:10px 12px;border:1px solid #d9d9d9;border-radius:5px;font-size:14px;color:#1a1a1a;background:#fff;outline:none;transition:border-color .2s,box-shadow .2s}
    input:focus,select:focus{border-color:#4a90e2;box-shadow:0 0 0 3px rgba(74,144,226,.15)}
    .field{margin-bottom:10px}
    .row{display:flex;gap:10px}
    .row .field{flex:1}
    .section{margin-bottom:28px}
    .section-title{font-size:16px;font-weight:600;color:#1a1a1a;margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid #e5e5e5}
    [data-whop-checkout-plan-id]{min-height:380px;display:block}
    #pay-blocker{position:absolute;inset:0;background:rgba(255,255,255,0.88);z-index:10;display:flex;align-items:center;justify-content:center;border-radius:8px;border:2px dashed #e0e0e0;min-height:200px;}
    @media(max-width:768px){.main{flex-direction:column!important}.left{max-width:100%!important;border-right:none!important;order:2}.right{width:100%!important;order:1}}
  </style>
</head>
<body>

<div style="text-align:center;padding:20px 16px 16px;border-bottom:1px solid #e5e5e5;">
  <img src="https://easy-scoop.com/cdn/shop/files/Easy_scoop_default_product_image_1.png?v=1772549423&width=110" alt="Easy Scoop" style="max-height:72px;margin-bottom:10px;">
  <div style="display:flex;justify-content:center;align-items:center;gap:6px;">
    <img src="https://cdn.jsdelivr.net/npm/payment-icons/min/flat/mastercard.svg" height="20" alt="Mastercard">
    <img src="https://cdn.jsdelivr.net/npm/payment-icons/min/flat/visa.svg" height="20" alt="Visa">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 165.521 105.965" width="31" height="20"><rect width="165.521" height="105.965" rx="10" fill="#000"/><path d="M43.564 35.038c1.823-2.28 3.063-5.364 2.729-8.514-2.663.133-5.927 1.757-7.814 4.036-1.69 1.953-3.18 5.17-2.78 8.185 2.996.2 5.993-1.49 7.865-3.707zm2.695 4.295c-4.34-.26-8.027 2.463-10.09 2.463-2.13 0-5.327-2.33-8.85-2.264-4.537.066-8.747 2.663-11.076 6.765-4.736 8.204-1.24 20.355 3.363 27.036 2.263 3.296 4.936 6.93 8.46 6.797 3.362-.133 4.67-2.196 8.72-2.196 4.072 0 5.26 2.196 8.85 2.13 3.657-.067 5.986-3.296 8.25-6.6 2.596-3.773 3.657-7.413 3.723-7.613-.067-.067-7.148-2.73-7.215-10.877-.066-6.798 5.527-10.03 5.793-10.23-3.164-4.67-8.1-5.21-9.928-5.41zm28.502-10.29v53.498h8.3V64.582h11.476c10.487 0 17.852-7.2 17.852-17.754 0-10.554-7.2-17.787-17.554-17.787zm8.3 7.067h9.561c7.2 0 11.31 3.84 11.31 10.754s-4.11 10.787-11.376 10.787h-9.495zM124.5 83.008c5.194 0 10.02-2.63 12.217-6.8h.167v6.4h7.68V55.696c0-7.713-6.167-12.683-15.647-12.683-8.813 0-15.347 5.037-15.58 11.953h7.48c.633-3.296 3.696-5.46 7.813-5.46 5.06 0 7.88 2.363 7.88 6.7v2.93l-10.32.633c-9.594.567-14.787 4.503-14.787 11.336 0 6.9 5.36 11.903 13.097 11.903zm2.23-6.367c-4.403 0-7.2-2.13-7.2-5.393 0-3.363 2.696-5.327 7.88-5.66l9.194-.567v2.996c0 5.06-4.27 8.624-9.873 8.624zm33.656 20.522c8.1 0 11.93-3.097 15.26-12.483l14.62-41.014h-8.447l-9.794 31.72h-.167l-9.794-31.72h-8.68l14.154 39.19-.767 2.397c-1.29 4.07-3.363 5.626-7.1 5.626-.666 0-1.957-.067-2.49-.133v6.8c.5.133 2.663.617 3.205.617z" fill="#fff"/></svg>
    <img src="https://cdn.jsdelivr.net/npm/payment-icons/min/flat/amex.svg" height="20" alt="Amex">
  </div>
</div>

<div class="main" style="display:flex;max-width:1200px;margin:0 auto;">

  <div class="left" style="flex:1;max-width:58%;padding:32px 48px 32px 40px;border-right:1px solid #e5e5e5;">

    <div style="font-size:12px;color:#bbb;margin-bottom:20px;">
      <a href="javascript:history.back()" style="color:#bbb;text-decoration:none;">Cart</a>
      <span style="margin:0 6px;">›</span><span style="color:#333;">Payment</span>
    </div>
    <a href="javascript:history.back()" style="font-size:12px;color:#5c6ac4;text-decoration:none;display:inline-block;margin-bottom:24px;">&#8592; Return to cart</a>

    <div class="section">
      <div class="section-title">Contact</div>
      <div class="field"><input type="email" id="email" placeholder="Email address"></div>
    </div>

    <div class="section">
      <div class="section-title">Delivery</div>
      <div class="field">
        <select id="country">
          <option value="GB">United Kingdom</option>
          <option value="US">United States</option>
          <option value="EG">Egypt</option><option value="IE">Ireland</option>
          <option value="AL">Albania</option><option value="CY">Cyprus</option>
          <option value="AU">Australia</option><option value="CA">Canada</option>
          <option value="DE">Germany</option><option value="FR">France</option>
          <option value="NL">Netherlands</option><option value="BE">Belgium</option>
          <option value="SE">Sweden</option><option value="NO">Norway</option>
          <option value="DK">Denmark</option><option value="IT">Italy</option>
          <option value="ES">Spain</option><option value="PT">Portugal</option>
          <option value="CH">Switzerland</option><option value="AT">Austria</option>
          <option value="PL">Poland</option><option value="TR">Turkey</option>
          <option value="AE">United Arab Emirates</option><option value="SA">Saudi Arabia</option>
          <option value="JP">Japan</option><option value="SG">Singapore</option>
          <option value="NZ">New Zealand</option><option value="ZA">South Africa</option>
          <option value="BR">Brazil</option><option value="IN">India</option>
          <option value="NG">Nigeria</option><option value="GH">Ghana</option>
          <option value="KE">Kenya</option><option value="MA">Morocco</option>
        </select>
      </div>
      <div class="row">
        <div class="field"><input type="text" id="first-name" placeholder="First name (optional)"></div>
        <div class="field"><input type="text" id="last-name" placeholder="Last name"></div>
      </div>
      <div class="field"><input type="text" id="address" placeholder="Address" autocomplete="street-address"></div>
      <div class="field"><input type="text" id="apt" placeholder="Apartment, suite, etc. (optional)" autocomplete="address-line2"></div>
      <div class="row">
        <div class="field"><input type="text" id="city" placeholder="City" autocomplete="address-level2"></div>
        <div class="field" style="max-width:140px;"><input type="text" id="postal" placeholder="Postal code" autocomplete="postal-code"></div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
        <input type="checkbox" id="same-billing" style="width:auto;" checked>
        <label for="same-billing" style="font-size:13px;color:#717171;">Billing address same as delivery</label>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Shipping method</div>
      <div style="border:1px solid #d9d9d9;border-radius:5px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;background:#f6f9ff;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:16px;height:16px;border-radius:50%;border:2px solid #4a90e2;display:flex;align-items:center;justify-content:center;">
            <div style="width:8px;height:8px;border-radius:50%;background:#4a90e2;"></div>
          </div>
          <span style="font-weight:500;">Standard Shipping</span>
        </div>
        <span id="shipping-price" style="font-weight:600;">Free</span>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Payment</div>
      <p style="font-size:12px;color:#717171;margin-bottom:14px;">All transactions are secure and encrypted.</p>
      <div id="embed-status" style="font-size:10px;color:#aaa;margin-bottom:6px;word-break:break-all;"></div>
      <div style="position:relative;">
        <div id="pay-blocker">
          <p style="color:#999;font-size:13px;text-align:center;padding:20px;">Please fill in your contact &amp; delivery details above first.</p>
        </div>
        <div id="whop-wrap"></div>
      </div>
    </div>

  </div>

  <div class="right" style="width:42%;padding:32px 40px;background:#fafafa;border-left:1px solid #e5e5e5;">
    <div style="font-size:14px;font-weight:600;color:#1a1a1a;margin-bottom:16px;text-transform:uppercase;letter-spacing:.06em;">Order summary</div>
    ${itemsHTML}
    <div style="display:flex;gap:8px;margin:16px 0;">
      <input type="text" id="discount-code" placeholder="Discount code" style="flex:1;">
      <button id="discount-btn" onclick="applyDiscount()" style="padding:10px 18px;background:#e8e8e8;border:none;border-radius:5px;font-size:14px;cursor:pointer;color:#1a1a1a;white-space:nowrap;">Apply</button>
      <button id="discount-remove" onclick="removeDiscount()" style="display:none;padding:10px 14px;background:#fff;border:1px solid #d9d9d9;border-radius:5px;font-size:14px;cursor:pointer;color:#e53e3e;white-space:nowrap;">&#10005;</button>
    </div>
    <div id="discount-msg" style="font-size:12px;margin:-8px 0 8px;display:none;"></div>
    <div style="border-top:1px solid #e5e5e5;padding-top:12px;">
      <div style="display:flex;justify-content:space-between;padding:8px 0;font-size:13px;color:#717171;">
        <span>Subtotal &middot; ${totalQty} item${totalQty !== 1 ? 's' : ''}</span>
        <span>${sym}${subtotal.toFixed(2)}</span>
      </div>
      <div id="discount-row" style="display:none;justify-content:space-between;padding:8px 0;font-size:13px;color:#28a745;">
        <span id="discount-row-label">Discount</span><span id="summary-discount"></span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:8px 0;font-size:13px;color:#717171;">
        <span>Shipping</span><span id="summary-shipping">Free</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:16px 0 8px;font-size:17px;font-weight:700;color:#1a1a1a;border-top:1px solid #e5e5e5;margin-top:4px;">
        <span>Total</span>
        <span><span style="font-size:12px;font-weight:400;color:#717171;margin-right:4px;">${currency.toUpperCase()}</span><span id="summary-total">${sym}${subtotal.toFixed(2)}</span></span>
      </div>
    </div>
  </div>

</div>

<script src="https://maps.googleapis.com/maps/api/js?key=${process.env.GOOGLE_MAPS_API_KEY || ''}&libraries=places&callback=initPlaces" async defer></script>
<script>
  function initPlaces() {
    var input = document.getElementById('address');
    var ac = new google.maps.places.Autocomplete(input, { types: ['address'] });
    ac.addListener('place_changed', function() {
      var place = ac.getPlace();
      var comps = place.address_components || [];
      var get = function(type) {
        var c = comps.find(function(x){ return x.types.indexOf(type) >= 0; });
        return c ? c.long_name : '';
      };
      var short = function(type) {
        var c = comps.find(function(x){ return x.types.indexOf(type) >= 0; });
        return c ? c.short_name : '';
      };
      var streetNum = get('street_number');
      var route = get('route');
      document.getElementById('address').value = (streetNum + ' ' + route).trim();
      document.getElementById('city').value = get('locality') || get('postal_town');
      document.getElementById('postal').value = get('postal_code');
      var countryCode = short('country');
      var sel = document.getElementById('country');
      for (var i = 0; i < sel.options.length; i++) {
        if (sel.options[i].value === countryCode) { sel.selectedIndex = i; break; }
      }
      checkForm();
      updateShipping();
      fillBilling();
    });
  }
</script>
<script>
  // Clean URL — remove total/items params from the address bar
  history.replaceState(null, '', window.location.pathname);

  var SUBTOTAL = ${subtotal};
  var CURRENCY = '${currency}';
  var ITEMS_B64 = '${items || ''}';
  var SYM = '${sym}';
  var SANDBOX = ${sandbox};
  var CURRENT_PLAN_ID = '${plan.id}';
  var planReqId = 0;
  var DISCOUNT_AMOUNT = 0;
  var DISCOUNT_CODE = '';
  var DISCOUNT_LABEL = '';

  function getShipping(country, subtotal) {
    var rates = {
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
    var r = rates[country];
    if (!r) return 19.73;
    return subtotal >= 65 ? r[1] : r[0];
  }

  function mountEmbed(planId, email) {
    var base = 'https://checkout.easy-scoop.com/api/whop-embed?plan_id=' + encodeURIComponent(planId);
    if (email) base += '&email=' + encodeURIComponent(email);
    if (SANDBOX) base += '&sandbox=true';

    var wrap = document.getElementById('whop-wrap');
    var existing = document.getElementById('whop-iframe');
    if (existing) existing.remove();

    var iframe = document.createElement('iframe');
    iframe.id = 'whop-iframe';
    iframe.style.cssText = 'width:100%;border:none;min-height:450px;display:block;';
    iframe.src = base;
    wrap.appendChild(iframe);

    document.getElementById('embed-status').textContent = 'Plan: ' + planId + ' | £' + (SUBTOTAL - DISCOUNT_AMOUNT + getShipping(document.getElementById('country').value, SUBTOTAL)).toFixed(2);
  }

  var required = ['email', 'last-name', 'address', 'city'];
  var formWasOk = false;

  function checkForm() {
    var ok = required.every(function(id) {
      return document.getElementById(id).value.trim() !== '';
    });
    if (ok) {
      var addr = document.getElementById('address').value.trim();
      if (addr.length < 5) ok = false;
    }
    document.getElementById('pay-blocker').style.display = ok ? 'none' : 'flex';
    if (ok) {
      if (!formWasOk) {
        // Form just became complete — recreate plan with the now-filled address
        updateShipping();
      } else {
        mountEmbed(CURRENT_PLAN_ID, document.getElementById('email').value);
      }
    }
    formWasOk = ok;
  }

  function updateShipping() {
    var country = document.getElementById('country').value;
    var shipping = getShipping(country, SUBTOTAL); // always use original subtotal for rate
    var discounted = Math.max(0, SUBTOTAL - DISCOUNT_AMOUNT);
    var grand = parseFloat((discounted + shipping).toFixed(2));
    document.getElementById('shipping-price').textContent = shipping === 0 ? 'Free' : SYM + shipping.toFixed(2);
    document.getElementById('summary-shipping').textContent = shipping === 0 ? 'Free' : SYM + shipping.toFixed(2);
    document.getElementById('summary-total').textContent = SYM + grand.toFixed(2);

    var myId = ++planReqId;
    fetch('https://checkout.easy-scoop.com/api/create-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        total: grand, // send final grand total — no recomputation needed server-side
        currency: CURRENCY,
        items: ITEMS_B64,
        country: country,
        discount_code: DISCOUNT_CODE,
        discount_amount: DISCOUNT_AMOUNT,
        shipping_address: {
          first_name: document.getElementById('first-name').value.trim(),
          last_name:  document.getElementById('last-name').value.trim(),
          address1:   document.getElementById('address').value.trim(),
          address2:   document.getElementById('apt').value.trim(),
          city:       document.getElementById('city').value.trim(),
          zip:        document.getElementById('postal').value.trim(),
          country:    country,
        },
      }),
    })
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (myId !== planReqId) return;
      if (d.plan_id) {
        CURRENT_PLAN_ID = d.plan_id;
        mountEmbed(CURRENT_PLAN_ID, document.getElementById('email').value);
      } else {
        document.getElementById('embed-status').textContent = 'Plan error: ' + JSON.stringify(d);
      }
    })
    .catch(function(err) {
      document.getElementById('embed-status').textContent = 'Fetch error: ' + err.message;
    });
  }

  function applyDiscount() {
    var code = document.getElementById('discount-code').value.trim();
    var msg = document.getElementById('discount-msg');
    if (!code) return;

    var btn = document.getElementById('discount-btn');
    btn.textContent = '...';
    btn.disabled = true;

    fetch('https://checkout.easy-scoop.com/api/validate-discount', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code, subtotal: SUBTOTAL, items: ITEMS_B64 }),
    })
    .then(function(r) { return r.json(); })
    .then(function(d) {
      btn.textContent = 'Apply';
      btn.disabled = false;
      msg.style.display = 'block';
      if (d.valid) {
        DISCOUNT_AMOUNT = d.discount_amount;
        DISCOUNT_CODE = code;
        DISCOUNT_LABEL = d.discount_label;
        msg.style.color = '#28a745';
        msg.textContent = d.discount_label + ' applied!';
        var row = document.getElementById('discount-row');
        row.style.display = 'flex';
        document.getElementById('discount-row-label').textContent = d.discount_label;
        document.getElementById('summary-discount').textContent = '-' + SYM + d.discount_amount.toFixed(2);
        btn.style.display = 'none';
        document.getElementById('discount-remove').style.display = '';
        updateShipping();
      } else {
        DISCOUNT_AMOUNT = 0;
        msg.style.color = '#e53e3e';
        msg.textContent = d.error || 'Invalid discount code';
        document.getElementById('discount-row').style.display = 'none';
        updateShipping();
      }
    })
    .catch(function() {
      btn.textContent = 'Apply';
      btn.disabled = false;
      msg.style.display = 'block';
      msg.style.color = '#e53e3e';
      msg.textContent = 'Could not apply code, try again';
    });
  }

  function removeDiscount() {
    DISCOUNT_AMOUNT = 0;
    DISCOUNT_CODE = '';
    DISCOUNT_LABEL = '';
    document.getElementById('discount-code').value = '';
    document.getElementById('discount-row').style.display = 'none';
    document.getElementById('discount-msg').style.display = 'none';
    document.getElementById('discount-remove').style.display = 'none';
    document.getElementById('discount-btn').style.display = '';
    updateShipping();
  }

  required.forEach(function(id) {
    document.getElementById(id).addEventListener('input', checkForm);
  });
  // Re-create plan when address fields change after form is complete (captures updated address)
  ['first-name', 'last-name', 'address', 'apt', 'city', 'postal'].forEach(function(id) {
    document.getElementById(id).addEventListener('change', function() {
      if (formWasOk) updateShipping();
    });
  });
  document.getElementById('country').addEventListener('change', updateShipping);

  // Initial mount with UK plan
  mountEmbed(CURRENT_PLAN_ID, '');
  updateShipping();

  window.addEventListener('message', function(e) {
    if (e.data && e.data.type === 'whop_complete') {
      window.location.href = 'https://easy-scoop.com/pages/order-complete';
    }
  });

  function fillBilling() {
    if (!document.getElementById('same-billing').checked) return;
    var name = (document.getElementById('first-name').value + ' ' + document.getElementById('last-name').value).trim();
    var address = document.getElementById('address').value;
    var city = document.getElementById('city').value;
    var postal = document.getElementById('postal').value;
    var country = document.getElementById('country').value;

    var tryFill = function() {
      var nameEl = document.querySelector('[placeholder="Name"], [name="name"], [autocomplete="name"], [autocomplete="billing name"]');
      var addrEl = document.querySelector('[placeholder="Address line 1"], [name="address_line1"], [autocomplete="billing address-line1"]');
      var zipEl  = document.querySelector('[placeholder="ZIP / Postal code"], [name="postal_code"], [autocomplete="billing postal-code"]');
      if (nameEl) { nameEl.value = name; nameEl.dispatchEvent(new Event('input', {bubbles:true})); }
      if (addrEl) { addrEl.value = address + (city ? ', ' + city : ''); addrEl.dispatchEvent(new Event('input', {bubbles:true})); }
      if (zipEl)  { zipEl.value  = postal; zipEl.dispatchEvent(new Event('input', {bubbles:true})); }
    };

    setTimeout(tryFill, 800);
    setTimeout(tryFill, 2000);
    setTimeout(tryFill, 3500);
    setTimeout(tryFill, 5000);
  }

  document.getElementById('same-billing').addEventListener('change', fillBilling);

  var _origMount = mountEmbed;
  mountEmbed = function(planId, email) {
    _origMount(planId, email);
    setTimeout(fillBilling, 1200);
  };
</script>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    return res.status(200).send(html);

  } catch (err) {
    console.error('checkout error:', err);
    res.status(500).send(`Error: ${err.message}<br><br>Query: ${JSON.stringify(req.query)}`);
  }
};

async function createWhopPlan(total, currency, cartItems, env) {
  const sandbox = env.WHOP_SANDBOX === 'true';
  const baseUrl = sandbox
    ? 'https://sandbox-api.whop.com/api/v1'
    : 'https://api.whop.com/api/v1';

  const body = {
    company_id:     env.WHOP_COMPANY_ID,
    product_id:     env.WHOP_PRODUCT_ID,
    plan_type:      'one_time',
    initial_price:  parseFloat(total),
    currency:       currency.toLowerCase(),
    visibility:     'hidden',
    title:          `Order #${Date.now()}`,
  };

  console.log('Whop request body:', JSON.stringify(body));
  console.log('API key prefix:', env.WHOP_API_KEY ? env.WHOP_API_KEY.slice(0, 20) : 'MISSING');

  const r = await fetch(`${baseUrl}/plans`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.WHOP_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const text = await r.text();
  console.log('Whop response:', r.status, text.slice(0, 300));
  let data;
  try { data = JSON.parse(text); } catch (_) {
    throw new Error(`Whop ${r.status} | product_id=${env.WHOP_PRODUCT_ID} | sandbox=${env.WHOP_SANDBOX} | key=${env.WHOP_API_KEY ? env.WHOP_API_KEY.slice(0,15) : 'NONE'} | body: ${text.slice(0, 200)}`);
  }
  return data;
}

function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
