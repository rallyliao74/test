# Investing.com 深度研究報告：打造私人版金融資訊網站藍圖

> 本報告針對 **Investing.com** 的產品結構、核心模組、介面佈局、資料與圖表機制進行拆解，並以「**個人／私人專用金融門戶網站**」為目標，整理可行的資料來源（涵蓋美股、台股、外匯、大宗商品、加密貨幣與總經日曆）、技術架構與分階段 MVP 實作建議。

---

## 1. Investing.com 核心產品定位與成功關鍵

Investing.com 本質上是「**跨市場即時報價 + 技術面速覽 + 總經財經日曆 + 個人投資組合/自選股**」的一站式金融入口網站。與純看盤軟體（如 TradingView）或純財報網站（如 Morningstar）相比，它的核心差異在於：

1. **全資產覆蓋（Multi-Asset）**：單一介面整合全球指數、美股／台股／各國個股、外匯（Forex）、大宗商品（黃金／原油）、債券殖利率、ETF、加密貨幣。
2. **高資訊密度儀表板**：首頁與標的頁都強調「一眼判讀」——頂部跑馬燈（Ticker Tape）、分頁式行情總覽表、技術摘要儀表板（強力買進／中立／賣出）、財經日曆倒數。
3. **極強的總經與事件驅動設計**：經濟日曆（Economic Calendar）與財報日曆（Earnings Calendar）是許多交易者每天打開 Investing.com 的首要原因，包含「重要性星等、前值／預測值／實際值」與即時紅綠偏差標示。
4. **近期演進（InvestingPro / WarrenAI）**：2025–2026 年間，Investing.com 大幅強化 AI 與基本面分析，推出 **Fair Value（公允價值估計）**、**Financial Health（財務健康度評分）**、**ProTips（一句話利多／利空摘要）**、**ProPicks AI（AI 選股策略）** 與 **WarrenAI（結合即時數據的 AI 研究助理）**。

**私人網站的優勢**：原站最大的痛點是**大量廣告、彈窗、付費牆（InvestingPro）與過多雜訊**。自建私人網站可以保留最有價值的 20% 核心模組，做到「無廣告、極速載入、完全客製自己關注的市場（例如台股 + 美股 + 總經）、並直接整合自己的 AI 分析與警示通知」。

---

## 2. 功能模組全覽與優先級拆解

下表拆解 Investing.com 的八大功能域，並標註私人網站建議的實作優先級：

| 模組 | Investing.com 原站功能 | 私人網站優先級 | 自建難度與關鍵點 |
| :--- | :--- | :---: | :--- |
| **1. 市場行情總覽 (Markets)** | 指數、股票、外匯、期貨/商品、債券、加密貨幣分類列表、即時跳動價格與漲跌幅 | **P0 (必做)** | 低–中；重點在多資料源統一格式與快取節流 |
| **2. 自選股與投資組合 (Watchlist & Portfolio)** | 多組自選清單、持倉成本/損益/報酬率計算、自訂欄位、匯入 CSV | **P0 (必做)** | 低；私人網站最具個人化價值的核心頁面 |
| **3. 互動式 K 線圖表 (Charts)** | 多週期（1m–1M）、K線/面積/Heikin-Ashi、技術指標疊加、畫線工具、多圖並列 | **P0 (必做)** | 低（嵌入 Widget）或 中（Lightweight Charts 自餵資料） |
| **4. 標的詳情頁 (Instrument Page)** | 報價頭欄、Overview、技術分析、歷史數據（CSV 下載）、財報/基本面、相關新聞 | **P0 (必做)** | 中；透過標準化元件套用於所有資產類別 |
| **5. 技術分析摘要 (Technical Summary)** | 均線（MA5–200 SMA/EMA）、震盪指標（RSI/MACD/KD/ADX/CCI）、樞軸點（Pivot Points）綜合評級 | **P1 (高)** | 低–中；用後端自行計算，完全免費且可自訂規則 |
| **6. 財經／財報日曆 (Calendars)** | 經濟日曆（重要度 1–3 星、國家篩選、前值/預測/實際）、財報日曆、除息日曆、休市日曆 | **P1 (高)** | 中；需找穩定的日曆 API 或整合官方 Widget |
| **7. 警示與推播 (Alerts)** | 價格突破警示、漲跌幅異動、技術指標訊號、財經事件提醒 | **P1 (高)** | 低；私人站可直接串 LINE / Telegram / Discord / Email |
| **8. 選股器與 AI 分析 (Screener & AI)** | 多因子基本面／技術面篩選、Fair Value 估值、新聞摘要、類似 WarrenAI 的對話研究 | **P2 (進階)** | 中–高；結合 LLM + 財報 API 可做出比原站更貼合個人策略的助理 |

---

## 3. 關鍵頁面 UI／資訊架構（IA）解剖

### 3.1 全站導覽與首頁結構
- **頂部行情列（Top Ticker Tape）**：固定顯示核心指標（如 S&P 500、NASDAQ、台股加權、USD/TWD、黃金、原油、BTC、美債 10Y 殖利率）。
- **全域搜尋列（Omnibox Search）**：支援代碼（`AAPL`, `2330.TW`, `BTCUSD`）與中英文名稱即時模糊搜尋。
- **首頁雙欄／三欄佈局**：
  - **主內容區（左 70%）**：
    1. 市場總覽分頁表（指數 / 熱門股 / 外匯 / 商品 / 加密貨幣）＋迷你走勢圖（Sparkline）。
    2. 焦點財經新聞與自訂 RSS／AI 每日盤前摘要。
    3. 本週高重要性財經事件精選。
  - **側邊欄（右 30%）**：
    1. 我的自選股快速面板（可切換 Watchlist）。
    2. 市場情緒／漲跌排行（Top Gainers / Losers / Active）。
    3. 近期財報與自訂價格警示狀態。

### 3.2 單一標的詳情頁（Instrument Detail Page）
Investing.com 最經典的頁面結構，建議直接參考其分頁設計：
1. **標頭區（Header）**：名稱、代碼、交易所、即時價格、漲跌點／漲跌幅、盤前／盤後報價、開市／休市狀態、「加入自選」「設定警示」按鈕。
2. **關鍵數據條（Key Stats Strip）**：前收、今開、當日區間、52 週區間、成交量、市值、本益比（P/E）、殖利率、Beta。
3. **分頁切換（Tabs）**：
   - **總覽（Overview）**：互動 K 線圖 + 技術摘要卡片 + 該標的新聞。
   - **圖表（Chart）**：全螢幕互動圖表模式。
   - **技術分析（Technical）**：多週期（5m / 15m / 1H / 1D / 1W）切換，顯示總評儀表板（強力買進 ↔ 強力賣出）、均線表、技術指標表、樞軸點表。
   - **歷史數據（Historical Data）**：日期篩選、日/週/月 OHLCV 表格、一鍵匯出 CSV。
   - **基本面（Financials）**：損益表、資產負債表、現金流量表、EPS 預期 vs 實際、估值倍數。

### 3.3 技術分析摘要引擎（自建演算法拆解）
Investing.com 的「Technical Summary」非常容易在自己後端實作（使用 Python `pandas-ta` / `TA-Lib` 或 TypeScript 指標庫），完全不需要購買昂貴的訊號 API：
- **移動平均線（12 個訊號）**：SMA 與 EMA 各取 `5, 10, 20, 50, 100, 200` 週期，收盤價高於均線計為 `Buy`，低於計為 `Sell`。
- **技術指標（約 10–12 個訊號）**：`RSI(14)`, `STOCH(9,6)`, `STOCHRSI(14)`, `MACD(12,26)`, `ADX(14)`, `Williams %R`, `CCI(14)`, `ATR(14)`, `ROC`, `Bull/Bear Power`, `Ultimate Oscillator`。
- **樞軸點（Pivot Points）**：依前一期 High / Low / Close 計算 `Standard (Classic)`, `Fibonacci`, `Camarilla`, `Woodie's`, `DeMark's` 的 S3–S1、Pivot、R1–R3。
- **綜合評等公式**：將買進／賣出訊號比例映射到五級：`Strong Buy` / `Buy` / `Neutral` / `Sell` / `Strong Sell`。

---

## 4. 圖表方案比較（Charting）

Investing.com 早期採用 TradingView 圖表引擎，近期也升級支援多圖佈局與基本面疊加。私人網站有三種主要圖表方案：

| 方案 | 優點 | 限制 | 適用情境 |
| :--- | :--- | :--- | :--- |
| **A. TradingView Lightweight Charts（開源 Apache 2.0）** | 僅 ~45 KB、效能極高、完全客製外觀、可餵任何自己的資料（台股/美股/自算指標/買賣點標記） | 不含市場資料；技術指標與畫線需自行實作或套用 plugin | **最推薦作為私人站主力圖表**，特別是要疊加個人持倉線、自訂指標或台股資料時 |
| **B. TradingView 免費 Embed Widgets** | 零成本、自帶全球即時/延遲資料、內建數十種技術指標與畫線工具、支援 Ticker Tape / Heatmap / Screener | 不可餵入自有資料、客製化受限、會有 TradingView 浮水印、部分台股即時報價受限 | **MVP 快速上線首選**，或與方案 A 並存（看盤切進階圖用 Embed，自選/持倉用 Lightweight Charts） |
| **C. TradingView Advanced Charts Library** | 完整專業級介面，可接自己的 Datafeed API（`onReady`, `resolveSymbol`, `getBars`, `subscribeBars`） | 需向 TradingView 申請免費授權（要求公開可檢視網站，私人站較難通過），整合成本高 | 僅適合公開商業或半公開專案 |

**混合策略（Hybrid）**對私人網站最划算：標的總覽與持倉分析用 **TradingView Lightweight Charts**（接自己的資料庫與指標）；另外提供一個「進階畫線圖」分頁嵌入 **TradingView Advanced Chart Widget**，零維護成本就能有全套畫線與 100+ 指標。

---

## 5. 金融資料來源與 API 選型矩陣

私人網站不需要花費數千美元買交易所商業授權（Exchange Redistribution License），只要針對「個人使用、合理輪詢與後端快取」挑選合適的免費／低價資料源即可：

| 資料類型 | 推薦資料源 | 免費額度 / 特性 | 備註 |
| :--- | :--- | :--- | :--- |
| **美股即時 / 基本面 / 新聞** | **Finnhub** | 免費 60 req/min、含 WebSocket 即時美股成交、公司新聞、財報日曆 | 非常適合私人即時面板與新聞流 |
| **美股財報 / 估值 / 篩選** | **Financial Modeling Prep (FMP)** / **Alpha Vantage** | FMP 適合完整財報與估值指標；Alpha Vantage 涵蓋股票/外匯/技術指標 | 建議定期同步進自家 DB，避免重複打額度 |
| **全球多市場歷史 / 備援** | **Yahoo Finance (`yfinance` / `yahoo-finance2`)** | 免費、涵蓋全球指數、美股、台股（`.TW`/`.TWO`）、外匯、商品期貨 | 非官方 API，適合**後端定時抓取 + 快取**，不可直接讓前端高頻呼叫 |
| **台股日線 / 籌碼 / 財報** | **FinMind** + **TWSE / TPEx OpenAPI** | FinMind 免費版涵蓋台股日線、三大法人、月營收、財報；證交所 OpenAPI 官方免費 | 若需台股盤中即時報價，可搭配個人券商 API（如 **富邦 Neo API / 永豐 Shioaji / 玉山 Fugle**） |
| **加密貨幣** | **Binance Public API / WebSocket** + **CoinGecko** | Binance 免金鑰即可用 WebSocket 取得即時報價與 K 線；CoinGecko 查市值排行 | 穩定度最高、幾乎零成本 |
| **總經數據（利率/CPI/殖利率）** | **FRED API（聖路易聯準會）** | 完全免費、官方權威，涵蓋美國 CPI、非農、失業率、美債殖利率曲線 | 適合繪製總經趨勢圖 |
| **經濟日曆（Economic Calendar）** | **Finnhub / TradingEconomics / FMP** 或 **Investing.com / TradingView 官方 Widget** | 免費結構化「預測值 vs 實際值」API 較稀缺；MVP 可先嵌入官方 Widget，進階再串付費或排程整合 | 經濟日曆是最難找到完全免費又即時的結構化資料項 |
| **財經新聞聚合** | **Finnhub News** + **RSS（Reuters / CNBC / 鉅亨網 / 經濟日報）** | 免費、可透過排程抓取並交給 LLM 做去重、翻譯與情緒分類 | 可直接打造私人版「焦點新聞 + AI 重點摘要」 |

---

## 6. 私人網站推薦系統架構

```mermaid
flowchart TD
    User["使用者瀏覽器 (Desktop / Mobile)"] --> Web["前端 Web App (Next.js / React + Tailwind)"]
    Web --> Charts["圖表層: Lightweight Charts + TradingView Widget"]
    Web --> API["後端 API / BFF (FastAPI 或 Next.js Route Handlers)"]
    API --> Cache["快取層 (Redis / In-Memory TTL Cache)"]
    API --> DB["資料庫 (PostgreSQL + TimescaleDB 或 SQLite)"]
    API --> Auth["私人存取保護 (單人密碼 / Google OAuth / Cloudflare Access)"]

    subgraph DataLayer["資料抓取與排程層 (Worker / Cron)"]
        Fetcher["Market Data Adapter (統一資產抽象層)"]
        TechEngine["技術指標引擎 (MA / RSI / MACD / Pivot)"]
        AlertEngine["警示引擎 (價格 / 指標 / 事件觸發)"]
        AIWorker["AI 分析模組 (財報摘要 / 新聞整理 / 對話研究)"]
    end

    Fetcher --> ExtUS["美股/新聞: Finnhub / yfinance / FMP"]
    Fetcher --> ExtTW["台股: FinMind / TWSE / 券商 API"]
    Fetcher --> ExtCrypto["加密/總經: Binance WS / FRED"]
    Fetcher --> DB
    Fetcher --> Cache
    TechEngine --> DB
    AlertEngine --> Notify["推播通知 (Telegram / LINE / Discord / Email)"]
```

### 關鍵工程設計原則
1. **統一標的抽象層（Unified Instrument Model）**：
   將所有市場統一為標準識別碼（例如 `US:AAPL`、`TW:2330`、`FX:USDTWD`、`CRYPTO:BTCUSDT`、`INDEX:SPX`），並定義不同資料源的 Adapter（`FinnhubAdapter`, `FinMindAdapter`, `YFinanceAdapter`, `BinanceAdapter`），未來替換 API 時前端完全不必改動。
2. **分層快取（Tiered Caching）避免 API 限流**：
   - 即時報價：WebSocket 推送或 15–60 秒記憶體快取（僅針對「正在瀏覽」或「自選股」）。
   - 日線 OHLCV 與技術指標：盤後批次寫入 DB，盤中僅更新最新一根 K 棒。
   - 財報與公司基本面：每季或每週更新並存 DB。
3. **私人安全邊界（Private-First Security）**：
   - 私人網站不建議直接裸奔公開，可用 **單人帳號登入（Auth）** 或 **Tailscale / Cloudflare Zero Trust Access** 保護，避免 API Key 額度被陌生爬蟲耗盡，也保護個人持倉隱私。
4. **時區與交易時段處理**：
   - 統一以 UTC 儲存時間戳，前端自動轉為使用者時區（例如 `Asia/Taipei`），並清楚標示各市場開盤／盤前盤後／休市狀態。

---

## 7. 分階段開發路線圖（MVP → 完整版）

### Phase 1：核心看盤 MVP（約 1–2 週）
- 全域搜尋 + 市場行情總覽首頁（美股指數、台股加權、外匯、黃金/原油、BTC）。
- 單一標的頁（報價標頭 + Lightweight Charts K 線 + 歷史數據表格與 CSV 匯出）。
- 個人自選股清單（Watchlist）＋簡單登入保護。

### Phase 2：分析與事件驅動（約 2 週）
- 自建「技術分析摘要引擎」（MA / 震盪指標 / Pivot Points / 五級買賣儀表板）。
- 投資組合持倉管理（記錄買賣成本、計算即時未實現損益、資產配置圓餅圖）。
- 經濟日曆與財報日曆整合。
- 價格／漲跌幅警示推播至 Telegram / Discord / Email。

### Phase 3：進階個人化與 AI 助理（持續迭代）
- 多條件自訂選股器（基本面 + 技術面）。
- 財經新聞聚合器（去重、標記關聯自選股、每日開盤前 AI 晨報）。
- 私人版「WarrenAI」：結合自家 DB 報價、財報與個人持倉，用自然語言問答與健檢投資組合。
