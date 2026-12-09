// Netlify Function: confirms a Razorpay payment before unlocking.
// Env vars: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, MIN_AMOUNT_PAISE (default 49900)
export default async (req) => {
  const id = new URL(req.url).searchParams.get('payment_id') || '';
  if (!/^pay_[A-Za-z0-9]{6,30}$/.test(id)) return json({ ok: false, error: 'bad id' }, 400);
  const k = process.env.RAZORPAY_KEY_ID, s = process.env.RAZORPAY_KEY_SECRET;
  if (!k || !s) return json({ ok: false, error: 'not configured' }, 503);
  const r = await fetch(`https://api.razorpay.com/v1/payments/${id}`, { headers: { Authorization: 'Basic ' + Buffer.from(`${k}:${s}`).toString('base64') } });
  if (!r.ok) return json({ ok: false }, 404);
  const p = await r.json();
  const min = +(process.env.MIN_AMOUNT_PAISE || 49900);
  return json({ ok: (p.status === 'captured' || p.status === 'authorized') && p.amount >= min && p.currency === 'INR' });
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
