import React, { useState } from 'react';
import { CalendarDays, Star, FileText, Trash2, Plus } from 'lucide-react';
import type { CalendarEvent, MarketNote } from '../types';

interface CalendarViewProps {
  events: CalendarEvent[];
  notes: MarketNote[];
  isSignedIn: boolean;
  onSelectInstrument: (symbol: string) => void;
  onCreateNote: (payload: {
    symbol: string;
    title: string;
    content: string;
    sentiment: 'bullish' | 'neutral' | 'bearish';
    eventDate: string;
  }) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  notes,
  isSignedIn,
  onSelectInstrument,
  onCreateNote,
  onDeleteNote,
}) => {
  const [countryFilter, setCountryFilter] = useState<'ALL' | 'TW' | 'US'>('ALL');
  const [minImportance, setMinImportance] = useState<number>(1);
  const [title, setTitle] = useState('');
  const [symbol, setSymbol] = useState('MACRO');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [sentiment, setSentiment] = useState<'bullish' | 'neutral' | 'bearish'>('neutral');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = events.filter((ev) => {
    if (countryFilter !== 'ALL' && ev.country !== countryFilter) return false;
    if (ev.importance < minImportance) return false;
    return true;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      await onCreateNote({
        symbol: symbol.trim().toUpperCase() || 'MACRO',
        title: title.trim().slice(0, 120),
        content: content.trim().slice(0, 2000),
        sentiment,
        eventDate,
      });
      setTitle('');
      setContent('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Main Economic & Earnings Calendar */}
      <div className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-amber-400" />
              台美股財經與重量級財報日曆
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              所有公布時間皆已轉換為台北時間 (UTC+8)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(['ALL', 'TW', 'US'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCountryFilter(c)}
                className={`px-3 py-1.5 rounded-lg border font-medium ${
                  countryFilter === c
                    ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                    : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'
                }`}
              >
                {c === 'ALL' ? '全部地區' : c === 'TW' ? '台灣' : '美國'}
              </button>
            ))}
            <button
              onClick={() => setMinImportance((v) => (v === 3 ? 1 : 3))}
              className={`px-3 py-1.5 rounded-lg border font-medium ${
                minImportance === 3
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              僅看三星重要事件
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-950/70 text-slate-400 border-b border-slate-800">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">日期／時間</th>
                <th className="text-left px-3 py-2.5 font-medium">地區／重要性</th>
                <th className="text-left px-3 py-2.5 font-medium">事件內容</th>
                <th className="text-right px-3 py-2.5 font-medium">預測值</th>
                <th className="text-right px-4 py-2.5 font-medium">前值</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 whitespace-nowrap font-mono text-slate-300">
                    <div>{ev.date}</div>
                    <div className="text-[11px] text-slate-500">{ev.timeTaipei}</div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-semibold rounded ${
                          ev.country === 'TW'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-sky-500/15 text-sky-300'
                        }`}
                      >
                        {ev.countryZh}
                      </span>
                      <span className="text-[10px] text-slate-400">{ev.typeZh}</span>
                    </div>
                    <div className="flex items-center gap-0.5 mt-1">
                      {[1, 2, 3].map((star) => (
                        <Star
                          key={star}
                          className={`w-3 h-3 ${
                            star <= ev.importance
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-slate-100 flex items-center gap-2 flex-wrap">
                      <span>{ev.titleZh}</span>
                      {ev.symbol && (
                        <button
                          onClick={() => onSelectInstrument(ev.symbol!)}
                          className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 hover:bg-slate-700"
                        >
                          查看走勢
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{ev.impactNote}</p>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-amber-300 whitespace-nowrap">
                    {ev.forecast}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-400 whitespace-nowrap">
                    {ev.previous}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Personal Research Notes & Event Reminders */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
          <h4 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-sky-400" />
            新增個人盤勢筆記／事件備忘
          </h4>
          <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
            <input
              type="text"
              required
              maxLength={120}
              placeholder="標題（例：FOMC 會議前減碼觀察）"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={32}
                placeholder="代碼或 MACRO"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 font-mono text-slate-100"
              />
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
              />
            </div>
            <select
              value={sentiment}
              onChange={(e) =>
                setSentiment(e.target.value as 'bullish' | 'neutral' | 'bearish')
              }
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            >
              <option value="bullish">觀點：偏多佈局</option>
              <option value="neutral">觀點：中性觀望</option>
              <option value="bearish">觀點：保守避險</option>
            </select>
            <textarea
              required
              rows={3}
              maxLength={2000}
              placeholder="記錄您的應對劇本、重點觀察指標…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-50"
            >
              {saving ? '儲存中…' : '儲存個人筆記'}
            </button>
          </form>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <h4 className="text-sm font-semibold text-white flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-amber-400" />
            我的研究筆記 ({notes.length})
          </h4>
          {notes.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              {isSignedIn
                ? '尚未建立任何筆記，可隨時記錄法說會與總經觀察。'
                : '登入 Google 帳號後即可同步您的跨裝置投資筆記。'}
            </p>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 text-xs space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-100">{n.title}</div>
                    <button
                      onClick={() => onDeleteNote(n.id)}
                      className="text-slate-500 hover:text-rose-400 shrink-0"
                      title="刪除筆記"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-mono text-amber-300">{n.symbol}</span>
                    {n.eventDate && <span>{n.eventDate}</span>}
                    <span>
                      {n.sentiment === 'bullish'
                        ? '偏多'
                        : n.sentiment === 'bearish'
                          ? '偏空'
                          : '中性'}
                    </span>
                  </div>
                  <p className="text-slate-300 whitespace-pre-wrap pt-1">{n.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
