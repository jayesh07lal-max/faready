(function(){
const CONFIG = { price: 499, payUrl: 'pay.html' };
const $ = s => document.querySelector(s);
const KEY='faready_state_v1', UNLOCK='faready_unlock_v1';
let TTBR=null, TICKERS=[], PX={};
let state = JSON.parse(localStorage.getItem(KEY)||'null') || { year: 2025, mode: 'lot', holdings: [blankHolding('GOOGL')] };
state.mode = state.mode || 'lot';
state.holdings.forEach(h=>h.lots.forEach(l=>{ if(l.price!=null && l.cost==null){ l.cost = (l.price!=='' && +l.qty>0) ? String(+l.price*+l.qty) : ''; delete l.price; } }));
function blankHolding(t){ return { ticker:t||'', lots:[{date:'',qty:'',cost:''}], sales:[], dividends:[] }; }
function save(){ localStorage.setItem(KEY, JSON.stringify(state)); }
const fmt = n => '₹' + Math.round(n).toLocaleString('en-IN');
const MASK = '₹ ••,••,•••';
const esc = s => String(s??'').replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const NS='faready-fa26';
function track(k){ try{ fetch(`https://abacus.jasoncameron.dev/hit/${NS}/${k}`,{keepalive:true,mode:'cors'}).catch(()=>{}); }catch(e){} }
function unlocked(){ return !!localStorage.getItem(UNLOCK); }

async function init(){
  if(!sessionStorage.getItem('fa_v')){ sessionStorage.setItem('fa_v','1'); track('visit'); }
  const ys=$('#year'); for(let y=2025;y>=2020;y--){ const o=document.createElement('option'); o.value=y; o.textContent=`${y} (Jan–Dec) → AY ${y+1}-${String(y+2).slice(2)}`; ys.appendChild(o);} ys.value=state.year;
  ys.onchange=()=>{ state.year=+ys.value; save(); $('#results').innerHTML=''; };
  const ms=$('#mode'); ms.value=state.mode; ms.onchange=()=>{ state.mode=ms.value; save(); $('#results').innerHTML=''; };
  try{
    [TTBR, TICKERS] = await Promise.all([fetch('data/ttbr_usd.json').then(r=>r.json()), fetch('data/tickers.json').then(r=>r.json())]);
    $('#dataDate').value = 'SBI TT rates to ' + TTBR.d[TTBR.d.length-1];
  }catch(e){ $('#dataDate').value='Data unavailable, try again later'; }
  const dl=document.createElement('datalist'); dl.id='tickers'; dl.innerHTML=TICKERS.map(t=>`<option value="${t}">`).join(''); document.body.appendChild(dl);
  $('#addHolding').onclick=()=>{ state.holdings.push(blankHolding('')); save(); render(); };
  $('#calc').onclick=calculate;
  await checkPaymentReturn();
  render();
}

function render(){
  const box=$('#holdings'); box.innerHTML='';
  state.holdings.forEach((h,hi)=>{
    const d=document.createElement('div'); d.className='holding';
    d.innerHTML=`<h3><span>Stock <input list="tickers" value="${esc(h.ticker)}" data-f="ticker" placeholder="e.g. MSFT" style="width:130px;display:inline-block"></span><button class="x" data-del="${hi}" title="Remove stock">✕</button></h3>
    <div class="sub">Lots you acquired (RSU vests, ESPP purchases, buys)</div>
    <table><tr><th>Date acquired</th><th>Shares</th><th>Total cost, USD <small>optional; blank = shares × closing price that day (use this for RSU vests)</small></th><th></th></tr>
    ${h.lots.map((l,i)=>`<tr><td><input type="date" value="${esc(l.date)}" data-arr="lots" data-i="${i}" data-k="date"></td><td><input type="number" step="any" value="${esc(l.qty)}" data-arr="lots" data-i="${i}" data-k="qty"></td><td><input type="number" step="any" value="${esc(l.cost)}" data-arr="lots" data-i="${i}" data-k="cost"></td><td><button class="x" data-rm="lots" data-i="${i}">✕</button></td></tr>`).join('')}</table>
    <button class="btn ghost small" data-add="lots">+ Lot</button>
    <details><summary class="muted">Paste many lots at once</summary><textarea placeholder="One per line: date,shares[,total cost USD]\n2025-03-15,12.5\n2025-06-15,12.5,2227.50"></textarea><button class="btn ghost small" data-paste="1">Add pasted lots</button></details>
    <div class="sub">Sales during or before the year</div>
    <table><tr><th>Sale date</th><th>Shares sold</th><th>Gross proceeds, USD</th><th></th></tr>
    ${h.sales.map((s,i)=>`<tr><td><input type="date" value="${esc(s.date)}" data-arr="sales" data-i="${i}" data-k="date"></td><td><input type="number" step="any" value="${esc(s.qty)}" data-arr="sales" data-i="${i}" data-k="qty"></td><td><input type="number" step="any" value="${esc(s.proceedsUsd)}" data-arr="sales" data-i="${i}" data-k="proceedsUsd"></td><td><button class="x" data-rm="sales" data-i="${i}">✕</button></td></tr>`).join('')}</table>
    <button class="btn ghost small" data-add="sales">+ Sale</button>
    <div class="sub">Dividends received in the year (gross, before US tax)</div>
    <table><tr><th>Payment date</th><th>Amount, USD</th><th></th></tr>
    ${h.dividends.map((v,i)=>`<tr><td><input type="date" value="${esc(v.date)}" data-arr="dividends" data-i="${i}" data-k="date"></td><td><input type="number" step="any" value="${esc(v.amountUsd)}" data-arr="dividends" data-i="${i}" data-k="amountUsd"></td><td><button class="x" data-rm="dividends" data-i="${i}">✕</button></td></tr>`).join('')}</table>
    <button class="btn ghost small" data-add="dividends">+ Dividend</button>`;
    d.addEventListener('input', e=>{ const t=e.target; if(t.dataset.f){ h.ticker=t.value.trim().toUpperCase(); } else if(t.dataset.arr){ h[t.dataset.arr][+t.dataset.i][t.dataset.k]=t.value; } save(); });
    d.addEventListener('click', e=>{ const t=e.target;
      if(t.dataset.del!=null){ state.holdings.splice(hi,1); save(); render(); }
      else if(t.dataset.add){ const a=t.dataset.add; h[a].push(a==='lots'?{date:'',qty:'',cost:''}:a==='sales'?{date:'',qty:'',proceedsUsd:''}:{date:'',amountUsd:''}); save(); render(); }
      else if(t.dataset.rm){ h[t.dataset.rm].splice(+t.dataset.i,1); save(); render(); }
      else if(t.dataset.paste){ const txt=d.querySelector('textarea').value; const add=txt.split(/\n/).map(x=>x.trim()).filter(Boolean).map(x=>x.split(/[,\t]/).map(s=>s.trim())).filter(p=>/^\d{4}-\d{2}-\d{2}$/.test(p[0])&&+p[1]>0).map(p=>({date:p[0],qty:p[1],cost:p[2]||''}));
        h.lots=h.lots.filter(l=>l.date||l.qty).concat(add); save(); render(); }
    });
    box.appendChild(d);
  });
  $('#ayNote').textContent = `Report holdings from 1 Jan ${state.year} to 31 Dec ${state.year}.`;
}

async function loadPx(t){ if(PX[t]) return PX[t]; const r=await fetch(`data/prices/${encodeURIComponent(t)}.json`); if(!r.ok) throw new Error(`No price data for ${t}. Email aisetup2007@gmail.com to add it.`); return PX[t]=await r.json(); }

async function calculate(){
  const W=$('#warnings'), R=$('#results'); W.innerHTML=''; R.innerHTML='Calculating…';
  const all=[], warns=[];
  for(const h of state.holdings){
    if(!h.ticker) continue;
    const lots=h.lots.filter(l=>l.date&&+l.qty>0);
    if(!lots.length){ warns.push(`${h.ticker}: add at least one lot with a date and share count.`); continue; }
    try{
      const px=await loadPx(h.ticker);
      const out=FACalc.computeHolding({ticker:h.ticker,lots,sales:h.sales.filter(s=>s.date&&+s.qty>0),dividends:h.dividends.filter(v=>v.date&&+v.amountUsd>0)}, state.year, px, TTBR);
      out.warnings.forEach(w=>warns.push(`${h.ticker}: ${w}`));
      const splits=(px.splits||[]).filter(s=>s[0]>=lots.map(l=>l.date).sort()[0]);
      if(splits.length) warns.push(`${h.ticker} had a stock split (${splits.map(s=>s[0]+' ×'+s[1]).join(', ')}). Enter share counts in post-split terms.`);
      if(state.mode==='company'){ const a=FACalc.aggregate(out.rows); if(a) all.push(a); } else all.push(...out.rows);
    }catch(e){ warns.push(e.message); }
  }
  if(all.length){ track('calc'); if(all.length>1) track('calc_multi'); }
  W.innerHTML=warns.map(w=>`<div class="warn">${esc(w)}</div>`).join('');
  showResults(all);
}

function entity(t){ const e=(window.FA_ENTITIES||{})[t]; return e? {name:e[0],addr:e[1],zip:e[2],country:e[3]||'United States of America'} : {name:`(legal name of ${t})`,addr:'(registered address, see the company 10-K)',zip:'',country:'United States of America'}; }

function showResults(rows){
  const R=$('#results'); if(!rows.length){ R.innerHTML='<p class="muted">No lots were held during this year.</p>'; return; }
  const open=unlocked();
  const body=rows.map((r,i)=>{ const e=entity(r.ticker); const hide=!open&&i>0; const c=hide?'num blur':'num'; const cx=open?'num':'num blur'; // free preview: only the first row's peak value
    const p=r.detail.peakInfo||(r.detail.peakDate?{date:r.detail.peakDate,qty:r.qty,price:'',rate:''}:null), cl=r.detail.closeInfo; const agg=r.lotId==='ALL';
    return `<tr><td>${esc(e.country)}</td><td>${esc(e.name)}<br><small>${hide?'':esc(e.addr)}</small></td><td>${hide?'':esc(e.zip)}</td><td>Company</td><td>${r.acquired}</td>
      <td class="${cx}">${open?fmt(r.initial):MASK}<small>${!open||agg?'':`${r.qty} × $${(+r.detail.acqPrice).toFixed(4)} × ${r.detail.acqRate}`}</small></td>
      <td class="${c}">${hide?MASK:fmt(r.peak)}<small>${hide||!p?'':(agg?`peak of all ${r.detail.lots} lots combined on ${p.date}`:`${p.date}: ${+p.qty.toFixed(4)} × $${p.price} × ${p.rate}`)}</small></td>
      <td class="${cx}">${open?fmt(r.closing):MASK}<small>${!open||!cl||agg?'':`${+cl.qty.toFixed(4)} × $${cl.price} × ${cl.rate}`}</small></td>
      <td class="${cx}">${open?fmt(r.dividends):MASK}</td><td class="${cx}">${open?fmt(r.saleProceeds):MASK}</td></tr>`; }).join('');
  R.innerHTML=`<div class="res"><h3>Schedule FA, Table A3: calendar year ${state.year}</h3>
  <p class="warn">FAready is a calculation aid, not tax advice. Check each figure (the shares × price × SBI rate behind it is shown) and confirm with a CA before filing.</p>
  <div style="overflow-x:auto"><table><tr><th>Country</th><th>Name and address of entity</th><th>ZIP</th><th>Nature</th><th>Date acquired</th><th class="num">Initial value</th><th class="num">Peak value</th><th class="num">Closing value</th><th class="num">Gross amount credited (dividends)</th><th class="num">Gross proceeds from sale</th></tr>${body}</table></div>
  ${open?`<button class="btn" id="csv">Download CSV</button><button class="btn ghost" onclick="window.print()">Print / save PDF</button><p class="muted">Each figure shows shares × USD price × SBI TT rate used. Confirm entity addresses against the company's latest annual report.</p>`
   :`<div class="paywall"><b>${rows.length} row${rows.length>1?'s':''} calculated.</b> The peak value of the first lot is shown free so you can check our method. Unlock every column for every lot, the calculation trail and CSV export for <b>₹${CONFIG.price}</b>. One payment covers every year from 2020 to 2025 on this device.<br>${CONFIG.payUrl?`<a class="btn" id="pay" href="${CONFIG.payUrl}">Unlock for ₹${CONFIG.price}</a>`:`<button class="btn" id="pay">Unlock for ₹${CONFIG.price}</button><span class="muted"> Payments open in a few days.</span>`}</div>`}</div>`;
  const csv=$('#csv'); if(csv) csv.onclick=()=>downloadCsv(rows);
  const pay=$('#pay'); if(pay) pay.addEventListener('click',()=>track('unlock_click'));
}

function downloadCsv(rows){
  const head=['Country','Name of entity','Address of entity','ZIP code','Nature of entity','Date of acquiring the interest','Initial value of the investment (INR)','Peak value of investment during the period (INR)','Closing value (INR)','Total gross amount paid/credited (INR)','Total gross proceeds from sale or redemption (INR)','Ticker','Shares in lot'];
  const lines=[head].concat(rows.map(r=>{const e=entity(r.ticker); return [e.country,e.name,e.addr,e.zip,'Company',r.acquired,r.initial,r.peak,r.closing,r.dividends,r.saleProceeds,r.ticker,r.qty];}));
  const blob=new Blob([lines.map(l=>l.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n')],{type:'text/csv'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`schedule-fa-A3-CY${state.year}.csv`; a.click();
}

async function checkPaymentReturn(){
  const q=new URLSearchParams(location.search); const pid=q.get('razorpay_payment_id')||q.get('payment_id');
  if(!pid) return;
  // Try server verification if available (Netlify/Cloudflare); on static hosting fall back to the provider redirect.
  let ok=/^pay_[A-Za-z0-9]{6,30}$/.test(pid);
  try{ const r=await fetch('api/verify?payment_id='+encodeURIComponent(pid)); if(r.status===200){ ok=(await r.json()).ok; } }catch(e){}
  if(ok){ localStorage.setItem(UNLOCK,pid); history.replaceState(null,'',location.pathname+'#tool'); setTimeout(calculate,300); }
}
init();
})();
