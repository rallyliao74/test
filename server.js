import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEconomicAndEarningsCalendar, resolveInstrumentMeta } from './server/catalog.js';
import { getIntradayPulse, getSymbolIntradayInfo } from './server/intraday.js';
import {
  getInstrumentDetail,
  getMarketOverview,
  searchInstruments,
} from './server/marketData.js';
import { getScreenerUniverse } from './server/screener.js';
import { getSectorsOverview } from './server/sectors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.get('/api/intraday/pulse', async (_req, res) => {
  try {
    const data = await getIntradayPulse();
    res.json(data);
  } catch (err) {
    console.error('Intraday pulse error:', err);
    res.status(500).json({ error: '無法載入盤中即時異動資訊。' });
  }
});

app.get('/api/intraday/:symbol', async (req, res) => {
  try {
    const symbol = decodeURIComponent(req.params.symbol);
    const meta = resolveInstrumentMeta(symbol);
    const data = await getSymbolIntradayInfo(meta.symbol, meta.yahooSymbol, meta.market);
    res.json({ symbol: meta.symbol, intraday: data });
  } catch (err) {
    console.error('Symbol intraday error:', err);
    res.status(500).json({ error: '無法載入該標的盤中即時五檔與明細。' });
  }
});

app.get('/api/markets/overview', async (_req, res) => {
  try {
    const data = await getMarketOverview();
    res.json(data);
  } catch (err) {
    console.error('Overview error:', err);
    res.status(500).json({ error: '無法取得市場總覽資料，請稍後再試。' });
  }
});

app.get('/api/markets/quotes', async (req, res) => {
  try {
    const raw = String(req.query.symbols || '').trim();
    if (!raw) return res.json({ quotes: {} });
    const symbols = [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 30);
    const entries = await Promise.all(
      symbols.map(async (sym) => {
        const detail = await getInstrumentDetail(sym, '6m');
        return [
          detail.symbol,
          {
            symbol: detail.symbol,
            nameZh: detail.nameZh,
            market: detail.market,
            currency: detail.currency,
            quote: detail.quote,
            sparkline: detail.sparkline,
            technicalRating: detail.technical.overall,
          },
        ];
      })
    );
    res.json({ quotes: Object.fromEntries(entries) });
  } catch (err) {
    console.error('Batch quotes error:', err);
    res.status(500).json({ error: '批次報價查詢失敗。' });
  }
});

app.get('/api/screener', async (_req, res) => {
  try {
    const data = await getScreenerUniverse();
    res.json(data);
  } catch (err) {
    console.error('Screener error:', err);
    res.status(500).json({ error: '無法載入股票篩選器資料。' });
  }
});

app.get('/api/sectors/overview', async (_req, res) => {
  try {
    const data = await getSectorsOverview();
    res.json(data);
  } catch (err) {
    console.error('Sectors overview error:', err);
    res.status(500).json({ error: '無法載入板塊與產業鏈資料。' });
  }
});

app.get('/api/markets/search', async (req, res) => {
  try {
    const q = String(req.query.q || '');
    const results = await searchInstruments(q);
    res.json({ results });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: '搜尋標的失敗。' });
  }
});

app.get('/api/instruments/:symbol', async (req, res) => {
  try {
    const symbol = decodeURIComponent(req.params.symbol);
    const range = String(req.query.range || '6m');
    const detail = await getInstrumentDetail(symbol, range);
    res.json(detail);
  } catch (err) {
    console.error('Instrument detail error:', err);
    res.status(500).json({ error: '無法載入該標的詳細資料。' });
  }
});

app.get('/api/calendar', (_req, res) => {
  res.json({ events: buildEconomicAndEarningsCalendar() });
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`Server listening at http://localhost:${port}`);
});
