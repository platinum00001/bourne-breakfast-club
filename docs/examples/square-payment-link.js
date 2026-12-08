// EXAMPLE ONLY (not deployed). To use: copy to /api/square-payment-link.js in the repo root (Vercel serverless function).
// Creates a Square-hosted checkout page for a cart, then returns its URL. Secrets come from Vercel env vars, never git:
//   SQUARE_ACCESS_TOKEN, SQUARE_LOCATION_ID, (optional) SQUARE_ENV=sandbox
// Square API: POST /v2/online-checkout/payment-links  https://developer.squareup.com/reference/square/checkout-api/create-payment-link
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const base = process.env.SQUARE_ENV === 'sandbox' ? 'https://connect.squareupsandbox.com' : 'https://connect.squareup.com';
  const { items = [] } = req.body || {}; // [{ name, quantity, amountCents }]  <- prices must come from YOUR price list, never trust the browser
  const r = await fetch(base + '/v2/online-checkout/payment-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Square-Version': '2025-10-16', Authorization: 'Bearer ' + process.env.SQUARE_ACCESS_TOKEN },
    body: JSON.stringify({
      idempotency_key: require('crypto').randomUUID(),
      order: {
        location_id: process.env.SQUARE_LOCATION_ID,
        line_items: items.map(i => ({ name: i.name, quantity: String(i.quantity || 1), base_price_money: { amount: i.amountCents, currency: 'USD' } }))
      },
      checkout_options: { redirect_url: 'https://YOUR-SITE/thanks.html', ask_for_shipping_address: false }
    })
  });
  const j = await r.json();
  if (!r.ok) return res.status(502).json({ error: 'Square error', details: j.errors });
  res.json({ url: j.payment_link.url });
};
