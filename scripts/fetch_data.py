"""Fetch daily split-adjusted closing prices and SBI TT buying rates (USD/INR).

Runs in GitHub Actions. Writes:
  data/prices/<TICKER>.json  -> {"t": "...", "d": ["YYYY-MM-DD", ...], "c": [close, ...], "splits": [[date, ratio], ...]}
  data/ttbr_usd.json         -> {"d": [...], "r": [...]}   (SBI TT buying rate, INR per USD)
  data/tickers.json          -> list of tickers with data
"""
import csv, io, json, os, sys, urllib.request
import yfinance as yf

START = "2019-01-01"  # TTBR archive starts Jan 2020
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TICKERS = [t.strip().upper() for t in open(os.path.join(ROOT, "scripts", "tickers.txt")) if t.strip() and not t.startswith("#")]

def fetch_prices():
    ok = []
    for t in TICKERS:
        try:
            h = yf.Ticker(t).history(start=START, auto_adjust=False, actions=True)
            if h.empty:
                print("no data", t); continue
            d = [x.strftime("%Y-%m-%d") for x in h.index]
            c = [round(float(v), 4) for v in h["Close"]]
            splits = [[x.strftime("%Y-%m-%d"), float(v)] for x, v in h["Stock Splits"].items() if v and v != 0]
            json.dump({"t": t, "d": d, "c": c, "splits": splits}, open(os.path.join(ROOT, "data", "prices", f"{t}.json"), "w"), separators=(",", ":"))
            ok.append(t)
        except Exception as e:
            print("fail", t, e)
    json.dump(ok, open(os.path.join(ROOT, "data", "tickers.json"), "w"))
    print("prices ok:", len(ok), "of", len(TICKERS))
    if len(ok) < len(TICKERS) * 0.8:
        sys.exit("too many price failures")

def fetch_ttbr():
    url = "https://raw.githubusercontent.com/sahilgupta/sbi-fx-ratekeeper/main/csv_files/SBI_REFERENCE_RATES_USD.csv"
    raw = urllib.request.urlopen(url, timeout=60).read().decode()
    rows = list(csv.DictReader(io.StringIO(raw)))
    out = {}
    for r in rows:
        date = (r.get("DATE") or "")[:10]
        tt = r.get("TT BUY") or ""
        try:
            v = float(tt)
        except ValueError:
            continue
        if v <= 0 or date < START:
            continue
        out[date] = v  # last row for a date wins
    if not out:
        sys.exit("no TTBR rows parsed; header was: %s" % list(rows[0].keys()) if rows else "empty csv")
    ds = sorted(out)
    json.dump({"d": ds, "r": [out[x] for x in ds], "source": url}, open(os.path.join(ROOT, "data", "ttbr_usd.json"), "w"), separators=(",", ":"))
    print("ttbr rows:", len(ds), ds[0], ds[-1])

if __name__ == "__main__":
    os.makedirs(os.path.join(ROOT, "data", "prices"), exist_ok=True)
    fetch_ttbr()
    fetch_prices()
