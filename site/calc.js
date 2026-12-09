// FAready Schedule FA (Table A3) engine. Pure functions; runs in browser and Node.
// Conventions (documented on the site):
//  - Period: calendar year Y (1 Jan - 31 Dec). AY (Y+1)-(Y+2).
//  - All conversions use SBI TT buying rate (TTBR). If no rate on a date (holiday), use the last earlier rate.
//  - Initial value: total cost in USD (or qty x closing price on acquisition date) x TTBR(acquisition date).
//  - Peak value: max over trading days in Y the lot is held of qty_held x close x TTBR(day).
//  - Closing value: qty held at 31 Dec x last close on/before 31 Dec x TTBR(31 Dec or last earlier).
//  - Dividends and sale proceeds: TTBR on the date credited / date of sale (previous working day if no rate),
//    matching the date-specific approach used for the other Schedule FA columns.
//  - Sales are matched to lots FIFO (oldest acquisition first) unless a lot is specified.
(function (root) {
  function lastOnOrBefore(dates, d) { // binary search, dates sorted asc
    let lo = 0, hi = dates.length - 1, ans = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= d) { ans = m; lo = m + 1; } else hi = m - 1; }
    return ans;
  }
  function rateOn(ttbr, d) { const i = lastOnOrBefore(ttbr.d, d); if (i < 0) throw new Error('No SBI TT rate on/before ' + d); return { rate: ttbr.r[i], date: ttbr.d[i] }; }
  function prevMonthEnd(d) { const [y, m] = d.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, 0)); return dt.toISOString().slice(0, 10); }
  function rule115Rate(ttbr, d) { return rateOn(ttbr, prevMonthEnd(d)); }
  function priceOn(px, d) { const i = lastOnOrBefore(px.d, d); if (i < 0) throw new Error('No price for ' + px.t + ' on/before ' + d); return { price: px.c[i], date: px.d[i] }; }
  const r2 = x => Math.round(x);

  // holding: {ticker, lots:[{id, date, qty, price?}], sales:[{date, qty, proceedsUsd, lotId?}], dividends:[{date, amountUsd}]}
  function computeHolding(h, year, px, ttbr) {
    const Y0 = `${year}-01-01`, Y1 = `${year}-12-31`;
    const lots = h.lots.map((l, i) => ({ ...l, id: l.id || ('L' + (i + 1)), qty: +l.qty, remaining: +l.qty, sold: [] }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const sales = (h.sales || []).map(s => ({ ...s, qty: +s.qty, proceedsUsd: +s.proceedsUsd })).sort((a, b) => a.date.localeCompare(b.date));
    const warnings = [];
    // FIFO allocation (only lots acquired on/before sale date)
    for (const s of sales) {
      let left = s.qty;
      const pool = s.lotId ? lots.filter(l => l.id === s.lotId) : lots;
      for (const l of pool) {
        if (left <= 1e-9) break;
        if (l.date > s.date || l.remaining <= 1e-9) continue;
        const take = Math.min(left, l.remaining);
        l.remaining -= take; left -= take;
        l.sold.push({ date: s.date, qty: take, proceedsUsd: s.proceedsUsd * take / s.qty });
      }
      if (left > 1e-6) warnings.push(`Sale on ${s.date} of ${s.qty} shares exceeds shares held by ${left.toFixed(4)}.`);
    }
    function qtyHeld(l, d) { // shares of lot held at end of day d
      if (l.date > d) return 0;
      return l.qty - l.sold.filter(x => x.date <= d).reduce((a, x) => a + x.qty, 0);
    }
    const divs = (h.dividends || []).map(x => ({ ...x, amountUsd: +x.amountUsd })).filter(x => x.date >= Y0 && x.date <= Y1);
    const rows = [];
    const iStart = lastOnOrBefore(px.d, Y0 > px.d[0] ? Y0 : px.d[0]);
    for (const l of lots) {
      // relevant if held at any time during Y
      const heldDuringYear = l.date <= Y1 && (qtyHeld(l, Y0) > 1e-9 || l.date >= Y0 || l.sold.some(x => x.date >= Y0));
      if (!heldDuringYear) continue;
      const acqRate = rateOn(ttbr, l.date);
      const hasCost = l.cost != null && l.cost !== '' && +l.cost > 0;
      const acqPx = hasCost ? { price: +l.cost / l.qty, date: l.date } : priceOn(px, l.date);
      const initial = (hasCost ? +l.cost : l.qty * acqPx.price) * acqRate.rate;
      // peak
      let peak = 0, peakInfo = null;
      for (let i = 0; i < px.d.length; i++) {
        const d = px.d[i]; if (d < Y0) continue; if (d > Y1) break;
        // value at start of a sale day still counts holding before sale -> use max(held end of previous day, end of day)
        const q = Math.max(qtyHeld(l, d), d === l.date ? l.qty : qtyHeld(l, prevDay(d)));
        if (q <= 1e-9) continue;
        const rt = rateOn(ttbr, d).rate;
        const v = q * px.c[i] * rt;
        if (v > peak) { peak = v; peakInfo = { date: d, qty: q, price: px.c[i], rate: rt }; }
      }
      const qClose = qtyHeld(l, Y1);
      let closing = 0, closeInfo = null;
      if (qClose > 1e-9) { const p = priceOn(px, Y1), rt = rateOn(ttbr, Y1); closing = qClose * p.price * rt.rate; closeInfo = { qty: qClose, price: p.price, priceDate: p.date, rate: rt.rate, rateDate: rt.date }; }
      // dividends pro-rata by shares held on dividend date (across all lots)
      let divInr = 0;
      for (const dv of divs) {
        const tot = lots.reduce((a, x) => a + qtyHeld(x, prevDay(dv.date)), 0);
        const mine = qtyHeld(l, prevDay(dv.date));
        if (tot > 0 && mine > 0) divInr += dv.amountUsd * (mine / tot) * rateOn(ttbr, dv.date).rate;
      }
      let saleInr = 0;
      for (const s of l.sold) if (s.date >= Y0 && s.date <= Y1) saleInr += s.proceedsUsd * rateOn(ttbr, s.date).rate;
      const daily = {}; for (let i = 0; i < px.d.length; i++) { const d = px.d[i]; if (d < Y0) continue; if (d > Y1) break; const q = Math.max(qtyHeld(l, d), d === l.date ? l.qty : qtyHeld(l, prevDay(d))); if (q > 1e-9) daily[d] = q * px.c[i] * rateOn(ttbr, d).rate; }
      rows.push({ daily, ticker: h.ticker, lotId: l.id, acquired: l.date, qty: l.qty, initial: r2(initial), peak: r2(peak), closing: r2(closing), dividends: r2(divInr), saleProceeds: r2(saleInr),
        detail: { acqPrice: acqPx.price, acqRate: acqRate.rate, acqRateDate: acqRate.date, peakInfo, closeInfo } });
    }
    return { rows, warnings };
  }
  // One row per company: sums, earliest date, and peak of the combined daily value.
  function aggregate(rows) {
    if (!rows.length) return null;
    const daily = {}; for (const r of rows) for (const d in r.daily) daily[d] = (daily[d] || 0) + r.daily[d];
    let peak = 0, pd = null; for (const d in daily) if (daily[d] > peak) { peak = daily[d]; pd = d; }
    const sum = k => rows.reduce((a, r) => a + r[k], 0);
    return { ticker: rows[0].ticker, lotId: 'ALL', acquired: rows.map(r => r.acquired).sort()[0], qty: sum('qty'), initial: sum('initial'), peak: Math.round(peak), closing: sum('closing'), dividends: sum('dividends'), saleProceeds: sum('saleProceeds'), detail: { peakDate: pd, lots: rows.length } };
  }
  function prevDay(d) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); }
  const api = { computeHolding, aggregate, rateOn, rule115Rate, prevMonthEnd, priceOn };
  if (typeof module !== 'undefined') module.exports = api; else root.FACalc = api;
})(this);
