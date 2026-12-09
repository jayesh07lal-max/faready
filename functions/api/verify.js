// Cloudflare Pages Function: confirms a Razorpay payment before unlocking.
// Env vars (set in Cloudflare Pages settings): RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, MIN_AMOUNT_PAISE (default 49900)
export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('payment_id') || '';
  if (!/^pay_[A-Za-z0-9]{6,30}$/.test(id)) return json({ ok: false, error: 'bad id' }, 400);
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return json({ ok: false, error: 'not configured' }, 503);
  const r = await fetch(`https://api.razorpay.com/v1/payments/${id}`, {
    headers: { Authorization: 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`) },
  });
  if (!r.ok) return json({ ok: false }, 404);
  const p = await r.json();
  const min = +(env.MIN_AMOUNT_PAISE || 49900);
  const ok = (p.status === 'captured' || p.status === 'authorized') && p.amount >= min && p.currency === 'INR';
  return json({ ok });
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
