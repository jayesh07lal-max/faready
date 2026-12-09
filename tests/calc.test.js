// node tests/calc.test.js
const assert = require('assert');
const C = require('../site/calc.js');
// Synthetic data, hand-computed
const px = { t: 'TST', d: ['2024-12-31','2025-01-02','2025-03-10','2025-06-16','2025-10-15','2025-12-30','2025-12-31'], c: [100,100,90,150,200,180,190] };
const ttbr = { d: ['2024-12-31','2025-01-02','2025-03-10','2025-06-16','2025-10-15','2025-12-30','2025-12-31'], r: [84,84,86,85,88,89.5,90] };
const h = { ticker:'TST', lots:[{date:'2024-12-31',qty:10},{date:'2025-03-10',qty:5,cost:400}], sales:[{date:'2025-06-16',qty:12,proceedsUsd:1800}], dividends:[{date:'2025-12-30',amountUsd:3}] };
const { rows } = C.computeHolding(h, 2025, px, ttbr);
assert.deepStrictEqual(rows.map(r => [r.initial, r.peak, r.closing, r.dividends, r.saleProceeds]), [
  [84000, 127500, 0, 0, 1500 * 85],          // lot1: 10x100x84; peak 06-16 10x150x85; fully sold; proceeds 1500 at sale-date rate 85
  [400 * 86, 63750, 3 * 190 * 90, Math.round(3 * 89.5), 300 * 85], // lot2: cost 400 x 86; peak 5x150x85; 3 left x190x90; div 3 x 89.5
]);
const a = C.aggregate(rows);
assert.strictEqual(a.peak, 127500 + 63750); // combined peak on 06-16 (both lots held before sale)
assert.strictEqual(a.acquired, '2024-12-31');
// Published worked example (github.com/manojVivek/itr-schedule-fa-from-ibkr): AAPL, 10 sh, $1,725 on 2025-04-08 -> initial ₹1,47,833; dividend $2.60 on 2025-05-15 -> ₹221
const realPx = require('../data/prices/AAPL.json'), realT = require('../data/ttbr_usd.json');
const r = C.computeHolding({ ticker:'AAPL', lots:[{date:'2025-04-08',qty:10,cost:1725}], dividends:[{date:'2025-05-15',amountUsd:2.6}] }, 2025, realPx, realT).rows[0];
assert.strictEqual(r.initial, 147833); assert.strictEqual(r.dividends, 221);
assert.strictEqual(C.rateOn(realT, '2025-12-31').rate, 89.47); // matches taxroutine.com SBI TTBR archive
assert.strictEqual(C.rateOn(realT, '2025-12-26').rate, 89.45);
console.log('all tests passed');
