import React, { useState } from 'react';
import { Plus, Trash2, Wallet, PieChart } from 'lucide-react';
import type { InstrumentOverview, PortfolioHolding } from '../types';
import {
  formatPrice,
  formatRawNumber,
  formatSigned,
  getDisplayCode,
  getMoveTextClass,
} from '../lib/format';

interface PortfolioViewProps {
  holdings: PortfolioHolding[];
  instruments: InstrumentOverview[];
  usdTwdRate: number;
  redUp: boolean;
  isSignedIn: boolean;
  onSelectInstrument: (symbol: string) => void;
  onAddHolding: (payload: {
    symbol: string;
    market: string;
    nameZh: string;
    shares: number;
    avgCost: number;
    currency: 'TWD' | 'USD';
    note: string;
  }) => Promise<void>;
  onDeleteHolding: (id: string) => Promise<void>;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  holdings,
  instruments,
  usdTwdRate,
  redUp,
  isSignedIn,
  onSelectInstrument,
  onAddHolding,
  onDeleteHolding,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState('TW:2330');
  const [customSymbol, setCustomSymbol] = useState('');
  const [shares, setShares] = useState('1000');
  const [avgCost, setAvgCost] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const bySymbol = new Map(instruments.map((i) => [i.symbol, i]));
  const stockOptions = instruments.filter((i) => i.market === 'TW' || i.market === 'US');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numShares = Number(shares);
    const numCost = Number(avgCost);
    if (!Number.isFinite(numShares) || numShares <= 0 || !Number.isFinite(numCost) || numCost <= 0) {
      return;
    }

    let finalSymbol = selectedSymbol;
    let market: 'TW' | 'US' = 'TW';
    let nameZh = '';
    let currency: 'TWD' | 'USD' = 'TWD';

    const trimmedCustom = customSymbol.trim().toUpperCase();
    if (trimmedCustom) {
      if (/^\d{4,6}[A-Z]?$/.test(trimmedCustom)) {
        finalSymbol = `TW:${trimmedCustom}`;
        market = 'TW';
        currency = 'TWD';
        nameZh = bySymbol.get(finalSymbol)?.nameZh || `台股 ${trimmedCustom}`;
      } else {
        const clean = trimmedCustom.replace(/^(TW:|US:)/, '');
        finalSymbol = trimmedCustom.startsWith('TW:') ? `TW:${clean}` : `US:${clean}`;
        market = finalSymbol.startsWith('TW:') ? 'TW' : 'US';
        currency = market === 'TW' ? 'TWD' : 'USD';
        nameZh = bySymbol.get(finalSymbol)?.nameZh || clean;
      }
    } else {
      const meta = bySymbol.get(selectedSymbol);
      if (meta) {
        finalSymbol = meta.symbol;
        market = meta.market === 'US' ? 'US' : 'TW';
        nameZh = meta.nameZh;
        currency = market === 'US' ? 'USD' : 'TWD';
      }
    }

    setSaving(true);
    try {
      await onAddHolding({
        symbol: finalSymbol,
        market,
        nameZh: nameZh || finalSymbol,
        shares: numShares,
        avgCost: numCost,
        currency,
        note: note.trim().slice(0, 300),
      });
      setCustomSymbol('');
      setAvgCost('');
      setNote('');
    } finally {
      setSaving(false);
    }
  };

  // Compute valuations in TWD
  const enriched = holdings.map((h) => {
    const live = bySymbol.get(h.symbol);
    const currentPrice = live?.quote.price ?? h.avgCost;
    const costValue = h.shares * h.avgCost;
    const marketValue = h.shares * currentPrice;
    const pnl = marketValue - costValue;
    const roi = costValue > 0 ? (pnl / costValue) * 100 : 0;
    const fx = h.currency === 'USD' ? usdTwdRate : 1;
    return {
      ...h,
      currentPrice,
      costValue,
      marketValue,
      pnl,
      roi,
      marketValueTwd: marketValue * fx,
      costValueTwd: costValue * fx,
      pnlTwd: pnl * fx,
    };
  });

  const totalValueTwd = enriched.reduce((sum, r) => sum + r.marketValueTwd, 0);
  const totalCostTwd = enriched.reduce((sum, r) => sum + r.costValueTwd, 0);
  const totalPnlTwd = totalValueTwd - totalCostTwd;
  const totalRoi = totalCostTwd > 0 ? (totalPnlTwd / totalCostTwd) * 100 : 0;
  const twValueTwd = enriched
    .filter((r) => r.market === 'TW')
    .reduce((sum, r) => sum + r.marketValueTwd, 0);
  const usValueTwd = enriched
    .filter((r) => r.market === 'US')
    .reduce((sum, r) => sum + r.marketValueTwd, 0);

  return (
    <div className="space-y-6">
      {/* Portfolio KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-amber-400" />
            投資組合總市值（折合新台幣）
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white mt-2">
            NT${formatRawNumber(totalValueTwd, 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            換算匯率 USD/TWD：{formatRawNumber(usdTwdRate, 2)}
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">投入總成本（折合新台幣）</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-200 mt-2">
            NT${formatRawNumber(totalCostTwd, 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">共 {holdings.length} 檔持倉部位</div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">未實現總損益</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${getMoveTextClass(
              totalPnlTwd,
              redUp
            )}`}
          >
            {totalPnlTwd >= 0 ? '+' : ''}NT${formatRawNumber(totalPnlTwd, 0)}
          </div>
          <div className={`text-xs font-mono tabular-nums mt-1 ${getMoveTextClass(totalRoi, redUp)}`}>
            總報酬率：{formatSigned(totalRoi)}%
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <PieChart className="w-3.5 h-3.5 text-sky-400" />
            台美股配置比例
          </div>
          <div className="mt-2.5 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-300">台股配置</span>
              <span className="font-mono text-amber-300">
                {totalValueTwd > 0 ? `${((twValueTwd / totalValueTwd) * 100).toFixed(1)}%` : '0%'}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden flex">
              <div
                className="bg-amber-400 h-full"
                style={{
                  width: `${totalValueTwd > 0 ? (twValueTwd / totalValueTwd) * 100 : 0}%`,
                }}
              />
              <div
                className="bg-sky-400 h-full"
                style={{
                  width: `${totalValueTwd > 0 ? (usValueTwd / totalValueTwd) * 100 : 0}%`,
                }}
              />
            </div>
            <div className="flex justify-between">
              <span className="text-slate-300">美股配置</span>
              <span className="font-mono text-sky-300">
                {totalValueTwd > 0 ? `${((usValueTwd / totalValueTwd) * 100).toFixed(1)}%` : '0%'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Add Holding Form */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-amber-400" />
            新增持倉部位
          </h3>
          {!isSignedIn && (
            <span className="text-xs text-amber-300/90">
              點擊儲存時將提示使用 Google 帳號登入並安全保存您的持倉
            </span>
          )}
        </div>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">選擇熱門標的</label>
            <select
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            >
              {stockOptions.map((item) => (
                <option key={item.symbol} value={item.symbol}>
                  [{item.market === 'TW' ? '台' : '美'}] {item.nameZh} ({getDisplayCode(item.symbol)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">或手動輸入代碼</label>
            <input
              type="text"
              maxLength={20}
              placeholder="如 2357 或 PLTR"
              value={customSymbol}
              onChange={(e) => setCustomSymbol(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 font-mono text-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">持有股數</label>
            <input
              type="number"
              step="any"
              min="0.0001"
              required
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 font-mono text-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">平均買入成本</label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              placeholder="單股成本價"
              value={avgCost}
              onChange={(e) => setAvgCost(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 font-mono text-slate-100"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">備註（選填）</label>
            <input
              type="text"
              maxLength={300}
              placeholder="如：長期存股"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 disabled:opacity-50"
            >
              {saving ? '儲存中…' : '加入投資組合'}
            </button>
          </div>
        </form>
      </div>

      {/* Holdings Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">持倉明細表</h3>
          <span className="text-xs text-slate-400">點選個股可開啟 K 線圖與技術分析</span>
        </div>
        {enriched.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            {isSignedIn
              ? '目前尚未建立任何持倉，請由上方表單新增您的台股或美股部位。'
              : '登入 Google 帳號後即可管理並即時計算跨市場投資組合損益。'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">標的</th>
                  <th className="text-right px-3 py-2.5 font-medium">股數</th>
                  <th className="text-right px-3 py-2.5 font-medium">均價</th>
                  <th className="text-right px-3 py-2.5 font-medium">現價</th>
                  <th className="text-right px-3 py-2.5 font-medium">市值（原幣）</th>
                  <th className="text-right px-3 py-2.5 font-medium">未實現損益</th>
                  <th className="text-right px-3 py-2.5 font-medium">報酬率</th>
                  <th className="text-right px-4 py-2.5 font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {enriched.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onSelectInstrument(row.symbol)}
                        className="text-left group"
                      >
                        <div className="font-semibold text-slate-100 group-hover:text-amber-300 flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-slate-800 text-slate-300">
                            {row.market === 'TW' ? '台股' : '美股'}
                          </span>
                          {row.nameZh}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                          {getDisplayCode(row.symbol)} {row.note ? `· ${row.note}` : ''}
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-200">
                      {row.shares.toLocaleString('zh-TW')}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-300">
                      {formatPrice(row.avgCost, row.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-white font-semibold">
                      {formatPrice(row.currentPrice, row.currency)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-200">
                      {formatPrice(row.marketValue, row.currency)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono tabular-nums font-semibold ${getMoveTextClass(
                        row.pnl,
                        redUp
                      )}`}
                    >
                      {row.pnl >= 0 ? '+' : ''}
                      {formatPrice(row.pnl, row.currency)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono tabular-nums font-semibold ${getMoveTextClass(
                        row.roi,
                        redUp
                      )}`}
                    >
                      {formatSigned(row.roi)}%
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => onDeleteHolding(row.id)}
                        className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                        title="刪除持倉"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
