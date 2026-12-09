# FAready

Browser-based Schedule FA (Table A3) calculator for US stocks and RSUs.

- `site/` static site (calc engine in `site/calc.js`)
- `data/` daily split-adjusted closes and SBI TT buying rates, refreshed by `.github/workflows/data.yml`
- `functions/api/verify.js` Cloudflare Pages Function that verifies Razorpay payments

Deploy: Cloudflare Pages, build command `sh build.sh`, output directory `site`.
