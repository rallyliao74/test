/**
 * 本機個人串流金鑰管理（BYOK：Bring Your Own Key）
 * - 金鑰僅保存在使用者自己的瀏覽器 localStorage，絕不上傳伺服器或與他人共用。
 * - 支援富果 Fugle MarketData v1.0（台股上市／上櫃毫秒五檔＋逐筆）與 Finnhub（美股毫秒逐筆）。
 */

export interface StreamKeyPrefs {
  fugleApiKey: string;
  finnhubApiKey: string;
  enabled: boolean;
}

const STORAGE_KEY = 'investing_twus_stream_keys_v1';
export const STREAM_KEYS_UPDATED_EVENT = 'investing_twus_stream_keys_updated';

const DEFAULT_PREFS: StreamKeyPrefs = {
  fugleApiKey: '',
  finnhubApiKey: '',
  enabled: true,
};

export function loadStreamKeyPrefs(): StreamKeyPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      fugleApiKey: typeof parsed?.fugleApiKey === 'string' ? parsed.fugleApiKey.trim() : '',
      finnhubApiKey: typeof parsed?.finnhubApiKey === 'string' ? parsed.finnhubApiKey.trim() : '',
      enabled: parsed?.enabled !== false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveStreamKeyPrefs(prefs: StreamKeyPrefs): StreamKeyPrefs {
  const clean: StreamKeyPrefs = {
    fugleApiKey: (prefs.fugleApiKey || '').trim(),
    finnhubApiKey: (prefs.finnhubApiKey || '').trim(),
    enabled: Boolean(prefs.enabled),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(STREAM_KEYS_UPDATED_EVENT, { detail: clean }));
    } catch {
      // ignore storage quota errors
    }
  }
  return clean;
}

export function clearStreamKeyPrefs(): StreamKeyPrefs {
  return saveStreamKeyPrefs({ fugleApiKey: '', finnhubApiKey: '', enabled: true });
}

export interface KeyTestResult {
  ok: boolean;
  messageZh: string;
}

/**
 * 直接以瀏覽器 WebSocket 驗證富果 Fugle v1.0 API Key 是否有效
 */
export function testFugleApiKey(rawKey: string): Promise<KeyTestResult> {
  const apiKey = rawKey.trim();
  if (!apiKey) {
    return Promise.resolve({ ok: false, messageZh: '請先貼上富果 API Key' });
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: KeyTestResult, ws?: WebSocket) => {
      if (settled) return;
      settled = true;
      try {
        ws?.close();
      } catch {
        // ignore
      }
      resolve(res);
    };

    let ws: WebSocket;
    try {
      ws = new WebSocket('wss://api.fugle.tw/marketdata/v1.0/stock/streaming');
    } catch {
      finish({ ok: false, messageZh: '瀏覽器無法建立 WebSocket 連線' });
      return;
    }

    const timer = window.setTimeout(() => {
      finish({ ok: false, messageZh: '連線逾時（8 秒內未回應），請稍後再試' }, ws);
    }, 8000);

    ws.onopen = () => {
      ws.send(JSON.stringify({ event: 'auth', data: { apikey: apiKey } }));
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data || '{}'));
        if (msg.event === 'authenticated') {
          window.clearTimeout(timer);
          finish(
            {
              ok: true,
              messageZh: '驗證成功！已可啟用台股上市／上櫃毫秒級五檔與逐筆成交',
            },
            ws
          );
        } else if (msg.event === 'error') {
          window.clearTimeout(timer);
          const code = Number(msg.code);
          if (code === 1000) {
            finish(
              {
                ok: false,
                messageZh: 'API Key 無效或非 v1.0 版本金鑰，請確認是否完整複製',
              },
              ws
            );
          } else if (code === 1003) {
            finish(
              {
                ok: false,
                messageZh: '此金鑰已達同時 1 條連線上限，請關閉其他看盤分頁後重試',
              },
              ws
            );
          } else {
            finish(
              {
                ok: false,
                messageZh: `富果驗證拒絕（${msg.data?.message || `代碼 ${code}`}）`,
              },
              ws
            );
          }
        }
      } catch {
        // ignore non-json frames
      }
    };

    ws.onerror = () => {
      window.clearTimeout(timer);
      finish({ ok: false, messageZh: '無法連線至富果串流伺服器，請檢查網路環境' }, ws);
    };

    ws.onclose = (ev) => {
      window.clearTimeout(timer);
      if (ev.code === 1013) {
        finish({
          ok: false,
          messageZh: '連線數已達免費方案上限（同時 1 條），請先關閉其他分頁',
        });
      } else {
        finish({
          ok: false,
          messageZh: '富果伺服器已關閉驗證連線，請確認 API Key 是否正確',
        });
      }
    };
  });
}

/**
 * 透過 Finnhub REST Quote 端點驗證 API Key（不佔用既有的 1 條 WebSocket 連線配額）
 */
export async function testFinnhubApiKey(rawKey: string): Promise<KeyTestResult> {
  const apiKey = rawKey.trim();
  if (!apiKey) {
    return { ok: false, messageZh: '請先貼上 Finnhub API Key' };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `https://finnhub.io/api/v1/quote?symbol=AAPL&token=${encodeURIComponent(apiKey)}`,
      { signal: controller.signal }
    );
    if (res.status === 401 || res.status === 403) {
      return { ok: false, messageZh: 'Finnhub API Key 無效，請重新複製貼上' };
    }
    if (res.status === 429) {
      return { ok: true, messageZh: '金鑰有效（目前請求略頻繁，稍候即可串流）' };
    }
    if (!res.ok) {
      return { ok: false, messageZh: `驗證失敗（HTTP ${res.status}）` };
    }
    const data = await res.json();
    if (data && typeof data.c === 'number') {
      return {
        ok: true,
        messageZh: '驗證成功！已可啟用美股毫秒級逐筆成交串流',
      };
    }
    return { ok: false, messageZh: '回傳格式異常，請確認 API Key 是否正確' };
  } catch {
    return { ok: false, messageZh: '連線逾時或網路異常，請稍後再試' };
  } finally {
    window.clearTimeout(timer);
  }
}
