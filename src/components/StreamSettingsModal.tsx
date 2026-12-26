import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Radio,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  clearStreamKeyPrefs,
  loadStreamKeyPrefs,
  saveStreamKeyPrefs,
  testFinnhubApiKey,
  testFugleApiKey,
  type KeyTestResult,
} from '../lib/streamKeys';

interface StreamSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const StreamSettingsModal: React.FC<StreamSettingsModalProps> = ({ open, onClose }) => {
  const initial = loadStreamKeyPrefs();
  const [fugleKey, setFugleKey] = useState(initial.fugleApiKey);
  const [finnhubKey, setFinnhubKey] = useState(initial.finnhubApiKey);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [showFugle, setShowFugle] = useState(false);
  const [showFinnhub, setShowFinnhub] = useState(false);

  const [testingFugle, setTestingFugle] = useState(false);
  const [fugleResult, setFugleResult] = useState<KeyTestResult | null>(null);
  const [testingFinnhub, setTestingFinnhub] = useState(false);
  const [finnhubResult, setFinnhubResult] = useState<KeyTestResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!open) return null;

  const handleTestFugle = async () => {
    setTestingFugle(true);
    setFugleResult(null);
    const res = await testFugleApiKey(fugleKey);
    setFugleResult(res);
    setTestingFugle(false);
  };

  const handleTestFinnhub = async () => {
    setTestingFinnhub(true);
    setFinnhubResult(null);
    const res = await testFinnhubApiKey(finnhubKey);
    setFinnhubResult(res);
    setTestingFinnhub(false);
  };

  const handleSave = () => {
    saveStreamKeyPrefs({
      fugleApiKey: fugleKey,
      finnhubApiKey: finnhubKey,
      enabled,
    });
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 650);
  };

  const handleClearAll = () => {
    clearStreamKeyPrefs();
    setFugleKey('');
    setFinnhubKey('');
    setEnabled(true);
    setFugleResult(null);
    setFinnhubResult(null);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/75 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                毫秒級即時串流設定（60 秒開通精靈）
              </h2>
              <p className="text-[11px] text-slate-400">
                選配個人免費 API Key，解鎖毫秒級跳動；不填照樣免費使用 3 秒即時五檔與明細
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉串流設定"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          {/* 安全與親友共用提示 */}
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-2.5 text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-semibold">本機直連・零外洩・親友各自獨立不搶線</div>
              <p className="text-[11px] text-emerald-200/80">
                您填寫的金鑰只保存在這台裝置的瀏覽器本機，不會上傳伺服器。每位朋友只需各自領取免費個人金鑰（皆免綁信用卡），就能獨立享受毫秒串流，不會互相踢斷線。
              </p>
            </div>
          </div>

          {/* 總開關 */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="flex items-center gap-2">
              <Radio className={`w-4 h-4 ${enabled ? 'text-emerald-400' : 'text-slate-500'}`} />
              <div>
                <div className="font-semibold text-slate-100">啟用毫秒級 WebSocket 串流</div>
                <div className="text-[11px] text-slate-400">
                  關閉時自動切回免費 3 秒即時輪詢（不刪除已保存金鑰）
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                enabled ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
              aria-label="切換毫秒級串流開關"
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* 卡片 1：台灣富果 Fugle MarketData */}
          <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                    台股上市＋上櫃
                  </span>
                  <span className="font-bold text-white text-sm">富果 Fugle 行情 API v1.0</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  免費基本用戶享毫秒級「最佳五檔＋逐筆成交」（1 連線 / 5 訂閱，單股僅佔 2 訂閱）
                </p>
              </div>
              <a
                href="https://developer.fugle.tw/docs/data/intro/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-[11px] transition-colors"
              >
                前往富果免費領 Key
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] text-slate-300 bg-slate-900/70 rounded-lg p-2.5 border border-slate-800/80">
              <div>
                <span className="text-amber-300 font-bold mr-1">①</span>免費註冊／登入富果會員
              </div>
              <div>
                <span className="text-amber-300 font-bold mr-1">②</span>點「金鑰申請」建立 v1.0 Key
              </div>
              <div>
                <span className="text-amber-300 font-bold mr-1">③</span>複製貼到下方並點「測試連線」
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showFugle ? 'text' : 'password'}
                  value={fugleKey}
                  onChange={(e) => {
                    setFugleKey(e.target.value);
                    setFugleResult(null);
                  }}
                  placeholder="貼上富果 Fugle API Key（留空則用免費 3 秒證交所五檔）"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pl-8 pr-9 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-emerald-400 focus:outline-none text-slate-100 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowFugle((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  title={showFugle ? '隱藏金鑰' : '顯示金鑰'}
                >
                  {showFugle ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleTestFugle}
                disabled={testingFugle || !fugleKey.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-600 text-slate-100 font-semibold whitespace-nowrap"
              >
                {testingFugle ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                    測試中…
                  </>
                ) : (
                  '測試連線'
                )}
              </button>
            </div>

            {fugleResult && (
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium ${
                  fugleResult.ok
                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
                }`}
              >
                {fugleResult.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{fugleResult.messageZh}</span>
              </div>
            )}
          </div>

          {/* 卡片 2：Finnhub 美股毫秒逐筆 */}
          <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold text-[10px]">
                    美股 NASDAQ / NYSE
                  </span>
                  <span className="font-bold text-white text-sm">Finnhub 即時成交流</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  免費方案支援美股 WebSocket 毫秒級逐筆成交（同時 50 檔；搭配站內免費 Nasdaq 買賣一檔）
                </p>
              </div>
              <a
                href="https://finnhub.io/register"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-semibold text-[11px] transition-colors"
              >
                前往 Finnhub 免費註冊
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] text-slate-300 bg-slate-900/70 rounded-lg p-2.5 border border-slate-800/80">
              <div>
                <span className="text-amber-300 font-bold mr-1">①</span>Email 免費註冊（免綁卡）
              </div>
              <div>
                <span className="text-amber-300 font-bold mr-1">②</span>登入後直接複製 API Key
              </div>
              <div>
                <span className="text-amber-300 font-bold mr-1">③</span>貼到下方並點「測試連線」
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showFinnhub ? 'text' : 'password'}
                  value={finnhubKey}
                  onChange={(e) => {
                    setFinnhubKey(e.target.value);
                    setFinnhubResult(null);
                  }}
                  placeholder="貼上 Finnhub API Key（留空則用免費 3 秒 Nasdaq 即時盤口）"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full pl-8 pr-9 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none text-slate-100 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowFinnhub((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  title={showFinnhub ? '隱藏金鑰' : '顯示金鑰'}
                >
                  {showFinnhub ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleTestFinnhub}
                disabled={testingFinnhub || !finnhubKey.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-600 text-slate-100 font-semibold whitespace-nowrap"
              >
                {testingFinnhub ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                    測試中…
                  </>
                ) : (
                  '測試連線'
                )}
              </button>
            </div>

            {finnhubResult && (
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium ${
                  finnhubResult.ok
                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
                }`}
              >
                {finnhubResult.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{finnhubResult.messageZh}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/75 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={handleClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800/80 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            清除本機金鑰
          </button>

          <div className="flex items-center gap-2">
            {savedNotice && (
              <span className="text-emerald-300 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                已儲存並套用
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shadow-lg shadow-amber-500/20"
            >
              <Zap className="w-3.5 h-3.5" />
              儲存並立即啟用
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
