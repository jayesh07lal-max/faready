# FAready

Browser-based Schedule FA (Table A3) calculator for US stocks and RSUs.

- `site/` static site (calc engine in `site/calc.js`)
- `data/` daily split-adjusted closes and SBI TT buying rates, refreshed by `.github/workflows/data.yml`
- `functions/api/verify.js` Cloudflare Pages Function that verifies Razorpay payments

Deploy: Netlify (netlify.toml). `functions/api/verify.js` is an equivalent Cloudflare Pages Function, unused.
