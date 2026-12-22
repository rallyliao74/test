import React, { useState } from 'react';
import { Bell, BellRing, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import type { InstrumentOverview, PriceAlert } from '../types';
import { formatPrice, getDisplayCode } from '../lib/format';

interface AlertsViewProps {
  alerts: PriceAlert[];
  instruments: InstrumentOverview[];
  isSignedIn: boolean;
  onSelectInstrument: (symbol: string) => void;
  onCreateAlert: (payload: {
    symbol: string;
    market: string;
    nameZh: string;
    condition: 'above' | 'below';
    targetPrice: number;
    note: string;
  }) => Promise<void>;
  onToggleAlert: (alert: PriceAlert) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  instruments,
  isSignedIn,
  onSelectInstrument,
  onCreateAlert,
  onToggleAlert,
  onDeleteAlert,
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState('TW:2330');
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [targetPrice, setTargetPrice] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const bySymbol = new Map(instruments.map((i) => [i.symbol, i]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(targetPrice);
    const meta = bySymbol.get(selectedSymbol);
    if (!meta || !Number.isFinite(num) || num <= 0) return;

    setSaving(true);
    try {
      await onCreateAlert({
        symbol: meta.symbol,
        market: meta.market,
        nameZh: meta.nameZh,
        condition,
        targetPrice: num,
        note: note.trim().slice(0, 200),
      });
      setTargetPrice('');
      setNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white flex items-center gap-1.5 mb-3">
          <Plus className="w-4 h-4 text-amber-400" />
          建立台美股價格警示
        </h3>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">監控標的</label>
            <select
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            >
              {instruments.map((item) => (
                <option key={item.symbol} value={item.symbol}>
                  [{item.market}] {item.nameZh} ({getDisplayCode(item.symbol)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">觸發條件</label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as 'above' | 'below')}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            >
              <option value="above">漲破（現價 ≥ 目標價）</option>
              <option value="below">跌破（現價 ≤ 目標價）</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">目標價格</label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              placeholder="輸入目標價"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 font-mono text-slate-100"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">備註（選填）</label>
            <input
              type="text"
              maxLength={200}
              placeholder="如：突破前高追蹤"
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
              {saving ? '建立中…' : '新增警示'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Bell className="w-4 h-4 text-amber-400" />
            我的到價警示清單 ({alerts.length})
          </h3>
        </div>
        {alerts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            {isSignedIn
              ? '目前沒有設定任何價格警示，可由上方快速建立。'
              : '登入 Google 帳號後即可同步管理您的台美股到價提醒。'}
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {alerts.map((a) => {
              const live = bySymbol.get(a.symbol);
              const curPrice = live?.quote.price;
              const triggered =
                a.active &&
                curPrice !== undefined &&
                ((a.condition === 'above' && curPrice >= a.targetPrice) ||
                  (a.condition === 'below' && curPrice <= a.targetPrice));
              const currency = a.market === 'US' ? 'USD' : 'TWD';

              return (
                <div
                  key={a.id}
                  className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                    triggered ? 'bg-amber-500/10' : 'hover:bg-slate-800/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {triggered ? (
                      <BellRing className="w-5 h-5 text-amber-400 animate-pulse" />
                    ) : (
                      <CheckCircle2
                        className={`w-5 h-5 ${a.active ? 'text-sky-400' : 'text-slate-600'}`}
                      />
                    )}
                    <div>
                      <button
                        onClick={() => onSelectInstrument(a.symbol)}
                        className="text-sm font-semibold text-white hover:text-amber-300 flex items-center gap-2"
                      >
                        <span>{a.nameZh}</span>
                        <span className="text-xs font-mono text-slate-400">
                          {getDisplayCode(a.symbol)}
                        </span>
                        {triggered && (
                          <span className="px-2 py-0.5 text-[11px] rounded bg-amber-500 text-slate-950 font-bold">
                            已達目標價！
                          </span>
                        )}
                      </button>
                      <div className="text-xs text-slate-400 mt-0.5">
                        條件：{a.condition === 'above' ? '漲破' : '跌破'}{' '}
                        <span className="font-mono text-amber-300 font-semibold">
                          {formatPrice(a.targetPrice, currency)}
                        </span>
                        {curPrice !== undefined && (
                          <span className="ml-2 font-mono text-slate-300">
                            （目前：{formatPrice(curPrice, currency)}）
                          </span>
                        )}
                        {a.note && <span className="ml-2 text-slate-400">· {a.note}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      onClick={() => onToggleAlert(a)}
                      className={`px-3 py-1.5 rounded-lg border font-medium ${
                        a.active
                          ? 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                          : 'border-slate-700 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {a.active ? '監控中' : '已暫停'}
                    </button>
                    <button
                      onClick={() => onDeleteAlert(a.id)}
                      className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                      title="刪除警示"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
