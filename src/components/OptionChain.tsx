import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend
} from 'recharts';
import { Search, RefreshCw, AlertCircle } from 'lucide-react';

// ─── Types ──────────────────────────────────────────────────────────────────────
interface OptionLeg {
  // Firstock uses many different field names depending on API version
  tradingSymbol?: string;
  tsym?: string;
  // LTP variants
  ltp?: string | number;
  lp?: string | number;
  // OI variants
  openInterest?: string | number;
  oi?: string | number;
  opoi?: string | number;
  // Volume variants
  volume?: string | number;
  v?: string | number;
  vol?: string | number;
  // OI change
  oiChange?: string | number;
  changeinOpenInterest?: string | number;
  // Type
  optionType?: string;
  strikePrice?: string | number;
}

interface StrikeRow {
  strike: string;
  ce: OptionLeg | null;
  pe: OptionLeg | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────────
const fmt = (val: string | number | undefined, decimals = 2): string => {
  if (val === undefined || val === null || val === '') return '-';
  const n = parseFloat(String(val));
  if (isNaN(n)) return '-';
  return n.toLocaleString('en-IN', { maximumFractionDigits: decimals });
};

const fmtOI = (val: string | number | undefined): string => {
  if (val === undefined || val === null || val === '') return '-';
  const n = parseFloat(String(val));
  if (isNaN(n) || n === 0) return '-';
  if (n >= 1_00_00_000) return `${(n / 1_00_00_000).toFixed(1)}Cr`;
  if (n >= 1_00_000) return `${(n / 1_00_000).toFixed(1)}L`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
};

// Universal getters — try every field name variant Firstock may use
const getLTP = (o: any): string | number | undefined =>
  o?.ltp ?? o?.lp ?? o?.lastPrice ?? o?.last_price;

const getOI = (o: any): string | number | undefined =>
  o?.oi ?? o?.openInterest ?? o?.opoi ?? o?.open_interest;

const getVol = (o: any): string | number | undefined =>
  o?.volume ?? o?.v ?? o?.vol;

/**
 * Converts a 4-digit year expiry (07JUL2026) to 2-digit (07JUL26).
 * Passes through already-correct 2-digit formats unchanged.
 */
const normalizeExpiry = (exp: string): string =>
  exp.replace(/^(\d{2}[A-Z]{3})20(\d{2})$/, '$1$2');

/**
 * Given a flat array of options or a pre-grouped array, return StrikeRow[].
 * Handles all known Firstock response structures.
 */
const buildStrikeMap = (rawData: any[]): StrikeRow[] => {
  const map = new Map<string, StrikeRow>();

  rawData.forEach((item: any) => {
    const strike = String(item.strikePrice ?? '');

    // ── Pre-grouped structure: { strikePrice, callOption, putOption } ──
    if ('callOption' in item || 'putOption' in item || 'call' in item || 'put' in item) {
      if (!strike) return;
      map.set(strike, {
        strike,
        ce: item.callOption ?? item.call ?? null,
        pe: item.putOption ?? item.put ?? null,
      });
      return;
    }

    // ── Flat structure: { tradingSymbol, optionType, strikePrice, ltp, ... } ──
    const sym = String(item.tradingSymbol ?? '');
    const optionType: string = item.optionType ?? '';

    let isCE = optionType === 'CE' || sym.endsWith('CE') || sym.includes('C');
    let isPE = optionType === 'PE' || sym.endsWith('PE') || sym.includes('P');

    // Derive strike from symbol if missing
    let derivedStrike = strike;
    if (!derivedStrike) {
      const m = sym.match(/(\d+)(CE|PE)$/i);
      if (m) derivedStrike = m[1];
    }
    if (!derivedStrike) return;

    if (!map.has(derivedStrike)) {
      map.set(derivedStrike, { strike: derivedStrike, ce: null, pe: null });
    }

    const row = map.get(derivedStrike)!;
    if (isCE && !isPE) row.ce = item;
    else if (isPE && !isCE) row.pe = item;
  });

  return Array.from(map.values()).sort(
    (a, b) => parseFloat(a.strike) - parseFloat(b.strike)
  );
};

// ─── Component ───────────────────────────────────────────────────────────────────
const INDICES = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];

const OptionChain: React.FC = () => {
  const [exchange] = useState('NFO');
  const [symbol, setSymbol] = useState('NIFTY');
  const [expiry, setExpiry] = useState('');
  const [strikePrice, setStrikePrice] = useState('24500');
  const [count, setCount] = useState('20');

  const [loadingExpiries, setLoadingExpiries] = useState(false);
  const [loadingChain, setLoadingChain] = useState(false);
  const [expiries, setExpiries] = useState<string[]>([]);
  const [rows, setRows] = useState<StrikeRow[]>([]);
  const [chartData, setChartData] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [rawResponse, setRawResponse] = useState<string>('');
  const [firstRawItem, setFirstRawItem] = useState<string>('');

  // ── Fetch valid expiry dates ──────────────────────────────────────────────────
  const fetchExpiries = async (sym: string) => {
    setLoadingExpiries(true);
    setExpiries([]);
    setExpiry('');
    setError(null);

    const token = localStorage.getItem('firstock_token');
    const userId = localStorage.getItem('firstock_userId');

    // Underlying index lives on NSE, not NFO
    const underlyingExchange = exchange === 'NFO' ? 'NSE' : exchange;

    try {
      const res = await fetch('https://api.firstock.in/V1/getExpiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          jKey: token,
          exchange: underlyingExchange,
          tradingSymbol: sym,
        }),
      });
      const json = await res.json();
      console.log('[getExpiry] response:', json);

      // The API wraps the array under data.expiryDates or returns data directly
      const list: string[] =
        json.data?.expiryDates ?? (Array.isArray(json.data) ? json.data : []);

      if (list.length > 0) {
        setExpiries(list);
        setExpiry(list[0]);
      } else {
        setError(`Could not fetch expiries: ${JSON.stringify(json)}`);
      }
    } catch (err: any) {
      setError(`Network error: ${err.message}`);
    } finally {
      setLoadingExpiries(false);
    }
  };

  // Fetch expiries on mount and when symbol changes
  useEffect(() => {
    fetchExpiries(symbol);
  }, [symbol]);

  // ── Fetch Option Chain ────────────────────────────────────────────────────────
  const fetchChain = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!expiry) { setError('Please select an expiry date.'); return; }

    setLoadingChain(true);
    setError(null);
    setRawResponse('');
    setRows([]);
    setChartData([]);

    const token = localStorage.getItem('firstock_token');
    const userId = localStorage.getItem('firstock_userId');

    // Convert 4-digit to 2-digit year required by optionChain endpoint
    const expiryFormatted = normalizeExpiry(expiry);

    if (!strikePrice) {
      setError('Please enter a center strike price.');
      setLoadingChain(false);
      return;
    }

    // NOTE: getExpiry uses 'tradingSymbol' but optionChain uses 'symbol'
    const payload = {
      userId,
      jKey: token,
      exchange,
      symbol,              // optionChain endpoint uses 'symbol'
      expiry: expiryFormatted,
      strikePrice: String(strikePrice),
      count: String(count),
    };

    console.log('[optionChain] request payload:', payload);

    try {
      const res = await fetch('https://api.firstock.in/V1/optionChain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      console.log('[optionChain] response:', json);
      setRawResponse(JSON.stringify(json, null, 2));

      if (json.status?.toLowerCase() === 'success') {
        // Try all known response shapes
        const rawArr: any[] =
          json.data?.optionChain ??
          json.data?.data ??
          (Array.isArray(json.data) ? json.data : []);

        if (rawArr.length === 0) {
          setError('API returned success but the option chain array is empty. Check strike price and expiry.');
          return;
        }

        const strikeRows = buildStrikeMap(rawArr);

        // Capture first raw item for on-screen debug
        if (rawArr[0]) setFirstRawItem(JSON.stringify(rawArr[0], null, 2));
        console.log('[optionChain] first raw item:', rawArr[0]);
        console.log('[optionChain] first parsed row:', strikeRows[0]);

        setRows(strikeRows);

        setChartData(
          strikeRows.map(row => ({
            strike: row.strike,
            'Call OI': parseFloat(String(getOI(row.ce) ?? 0)) || 0,
            'Put OI':  parseFloat(String(getOI(row.pe) ?? 0)) || 0,
          }))
        );
      } else {
        setError(
          `API Error [${json.code ?? ''}] ${json.name ?? ''}: ` +
          `${json.error?.message ?? json.message ?? JSON.stringify(json)}`
        );
      }
    } catch (err: any) {
      setError(`Network error: ${err.message}`);
    } finally {
      setLoadingChain(false);
    }
  };

  // ─── UI ───────────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">

      {/* ── Controls ─────────────────────────────────────────────────────────── */}
      <div className="bg-surface p-6 rounded-2xl border border-slate-700">
        <form onSubmit={fetchChain} className="grid grid-cols-2 md:grid-cols-6 gap-4 items-end">

          {/* Symbol */}
          <div className="space-y-1">
            <label className="block text-xs text-slate-400 font-medium mb-1">Symbol</label>
            <select
              value={symbol}
              onChange={e => setSymbol(e.target.value)}
              className="w-full bg-background border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-primary focus:outline-none"
            >
              {INDICES.map(i => <option key={i}>{i}</option>)}
            </select>
          </div>

          {/* Expiry */}
          <div className="space-y-1">
            <label className="block text-xs text-slate-400 font-medium mb-1 flex items-center gap-2">
              Expiry
              {loadingExpiries && <RefreshCw className="w-3 h-3 text-primary animate-spin" />}
            </label>
            {expiries.length > 0 ? (
              <select
                value={expiry}
                onChange={e => setExpiry(e.target.value)}
                className="w-full bg-background border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-primary focus:outline-none"
              >
                {expiries.map(ex => <option key={ex} value={ex}>{ex}</option>)}
              </select>
            ) : (
              <input
                type="text"
                value={expiry}
                onChange={e => setExpiry(e.target.value.toUpperCase())}
                placeholder="e.g. 07JUL26"
                className="w-full bg-background border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-primary focus:outline-none"
              />
            )}
          </div>

          {/* Strike Price */}
          <div className="space-y-1">
            <label className="block text-xs text-slate-400 font-medium mb-1">Center Strike</label>
            <input
              type="number"
              value={strikePrice}
              onChange={e => setStrikePrice(e.target.value)}
              placeholder="e.g. 24000"
              step="50"
              className="w-full bg-background border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-primary focus:outline-none"
            />
          </div>

          {/* Count */}
          <div className="space-y-1">
            <label className="block text-xs text-slate-400 font-medium mb-1">Count (max 30)</label>
            <input
              type="number"
              value={count}
              onChange={e => setCount(e.target.value)}
              min="1"
              max="30"
              className="w-full bg-background border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-primary focus:outline-none"
            />
          </div>

          {/* Exchange (read-only display) */}
          <div className="space-y-1">
            <label className="block text-xs text-slate-400 font-medium mb-1">Exchange</label>
            <div className="w-full bg-background border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-400">
              {exchange}
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loadingChain || loadingExpiries}
            className="w-full py-2 px-4 bg-primary hover:bg-blue-600 text-white rounded-lg font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2 h-[38px]"
          >
            {loadingChain ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            {loadingChain ? 'Fetching...' : 'Fetch'}
          </button>
        </form>
      </div>

      {/* ── Error Banner ─────────────────────────────────────────────────────── */}
      {error && (
        <div className="p-4 bg-danger/10 border border-danger/50 rounded-lg text-danger flex gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium">{error}</p>
            {rawResponse && (
              <details>
                <summary className="cursor-pointer text-xs text-slate-400 mt-1">Show raw API response</summary>
                <pre className="mt-2 text-xs text-slate-300 whitespace-pre-wrap break-all max-h-48 overflow-y-auto bg-slate-900 p-3 rounded">{rawResponse}</pre>
              </details>
            )}
          </div>
        </div>
      )}

      {/* ── OI Chart ─────────────────────────────────────────────────────────── */}
      {rows.length > 0 && (
        <>
          <div className="bg-surface p-6 rounded-2xl border border-slate-700 h-80">
            <h2 className="text-base font-semibold text-slate-100 mb-4">
              Open Interest — {symbol} {expiry}
            </h2>
            <ResponsiveContainer width="100%" height="90%">
              <BarChart data={chartData} margin={{ top: 0, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis dataKey="strike" stroke="#94a3b8" fontSize={11} tickMargin={8} />
                <YAxis stroke="#94a3b8" fontSize={11} tickFormatter={v => `${(v / 1000).toFixed(0)}K`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', color: '#f1f5f9', fontSize: 12 }}
                  cursor={{ fill: '#334155', opacity: 0.4 }}
                  formatter={(v: number, name: string) => [fmtOI(v), name]}
                />
                <Legend wrapperStyle={{ paddingTop: 12, fontSize: 12 }} />
                <Bar dataKey="Call OI" fill="#ef4444" name="Call OI (Resistance)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Put OI" fill="#22c55e" name="Put OI (Support)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* ── Table ────────────────────────────────────────────────────────── */}
          <div className="bg-surface rounded-2xl border border-slate-700 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-700">
              <h2 className="text-base font-semibold text-slate-100">
                Option Chain — {symbol} {expiry}
                <span className="ml-3 text-xs text-slate-400 font-normal">{rows.length} strikes</span>
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr>
                    <th colSpan={4} className="py-3 px-4 text-center text-xs font-bold text-red-400 bg-red-950/20 border-b border-r border-slate-700">
                      ← CALLS
                    </th>
                    <th className="py-3 px-4 text-center text-xs font-bold text-slate-300 bg-slate-800 border-b border-slate-700 w-28">
                      STRIKE
                    </th>
                    <th colSpan={4} className="py-3 px-4 text-center text-xs font-bold text-green-400 bg-green-950/20 border-b border-l border-slate-700">
                      PUTS →
                    </th>
                  </tr>
                  <tr className="text-xs text-slate-400 border-b border-slate-700">
                    <th className="py-2 px-4 text-right font-medium">OI</th>
                    <th className="py-2 px-4 text-right font-medium">Chng OI</th>
                    <th className="py-2 px-4 text-right font-medium">Volume</th>
                    <th className="py-2 px-4 text-right font-medium border-r border-slate-700">LTP</th>

                    <th className="py-2 px-4 text-center font-bold text-slate-300 bg-slate-800">Price</th>

                    <th className="py-2 px-4 text-left font-medium border-l border-slate-700">LTP</th>
                    <th className="py-2 px-4 text-left font-medium">Volume</th>
                    <th className="py-2 px-4 text-left font-medium">Chng OI</th>
                    <th className="py-2 px-4 text-left font-medium">OI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/40">
                  {rows.map((row, i) => {
                    const ceOI = parseFloat(String(getOI(row.ce) ?? 0)) || 0;
                    const peOI = parseFloat(String(getOI(row.pe) ?? 0)) || 0;
                    const maxOI = Math.max(ceOI, peOI, 1);
                    const ceWidth = `${Math.round((ceOI / maxOI) * 100)}%`;
                    const peWidth = `${Math.round((peOI / maxOI) * 100)}%`;

                    return (
                      <tr key={i} className="hover:bg-slate-700/20 transition-colors">
                        {/* CALL cells */}
                        <td className="py-2.5 px-4 text-right text-slate-300 text-xs">
                          <div className="relative">
                            <div className="absolute inset-y-0 right-0 bg-red-500/10 rounded" style={{ width: ceWidth }} />
                            <span className="relative">{fmtOI(getOI(row.ce))}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-400 text-xs">-</td>
                        <td className="py-2.5 px-4 text-right text-slate-300 text-xs">{fmtOI(getVol(row.ce))}</td>
                        <td className="py-2.5 px-4 text-right font-semibold text-slate-100 border-r border-slate-700">
                          {fmt(getLTP(row.ce))}
                        </td>

                        {/* Strike */}
                        <td className="py-2.5 px-4 text-center font-bold text-primary bg-slate-800/50 text-sm">
                          {fmt(row.strike, 0)}
                        </td>

                        {/* PUT cells */}
                        <td className="py-2.5 px-4 text-left font-semibold text-slate-100 border-l border-slate-700">
                          {fmt(getLTP(row.pe))}
                        </td>
                        <td className="py-2.5 px-4 text-left text-slate-300 text-xs">{fmtOI(getVol(row.pe))}</td>
                        <td className="py-2.5 px-4 text-left text-slate-400 text-xs">-</td>
                        <td className="py-2.5 px-4 text-left text-slate-300 text-xs">
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 bg-green-500/10 rounded" style={{ width: peWidth }} />
                            <span className="relative">{fmtOI(getOI(row.pe))}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ── Empty state ──────────────────────────────────────────────────────── */}
      {!loadingChain && !error && rows.length === 0 && (
        <div className="py-16 flex flex-col items-center justify-center text-slate-500 bg-surface rounded-2xl border border-slate-700">
          <Search className="w-10 h-10 mb-3 opacity-20" />
          <p className="text-sm">Select a symbol, expiry and center strike — then click Fetch</p>
        </div>
      )}
      {/* ── Debug Panel (auto-disappears once fields are fixed) ───────────────── */}
      {firstRawItem && (
        <div className="bg-slate-900 border border-yellow-600/40 rounded-2xl p-4">
          <p className="text-yellow-400 text-xs font-bold mb-2">🔍 DEBUG — First Raw API Item (share this to fix blanks)</p>
          <pre className="text-xs text-slate-300 whitespace-pre-wrap break-all overflow-x-auto max-h-64">{firstRawItem}</pre>
        </div>
      )}

    </div>
  );
};

export default OptionChain;
