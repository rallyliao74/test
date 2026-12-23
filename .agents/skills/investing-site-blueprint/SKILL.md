---
name: investing-site-blueprint
description: >-
  Domain reference and architecture blueprint for building a private
  Investing.com-like financial portal. Use when designing features, choosing
  market data APIs, implementing charts, technical summary engines, watchlists,
  portfolios, calendars, or alerts in this repository.
---

# Private Investing.com-Like Site Blueprint

Use this skill whenever planning, designing, or implementing features for the
private financial portal in this project.

## Core Design Principles

1. **Private-First & Noise-Free**: No ads, no paywalls, strict private access
   (auth or zero-trust tunnel), tailored to the owner's tracked markets.
2. **Unified Instrument Abstraction**: Normalize all assets behind canonical IDs
   (e.g. `US:AAPL`, `TW:2330`, `FX:USDTWD`, `CRYPTO:BTCUSDT`, `INDEX:SPX`) with
   swappable market-data adapters.
3. **Tiered Caching**: Never let the frontend hit third-party market APIs
   directly. Cache live quotes in memory/Redis with short TTL, persist EOD OHLCV
   and financials in DB.
4. **Hybrid Charting**: Use TradingView Lightweight Charts for custom data,
   indicators, and portfolio overlays; optionally offer TradingView Embed Widget
   for full drawing tools with zero maintenance.
5. **Self-Computed Technical Summary**: Compute Moving Averages (SMA/EMA
   5/10/20/50/100/200), standard oscillators (RSI, MACD, STOCH, ADX, CCI,
   Williams %R), and Pivot Points (Classic/Fibonacci/Camarilla) on the backend
   to generate a 5-level rating (`Strong Buy` .. `Strong Sell`).
6. **Pro Investor 5-Step Workflow**: Pair an 11-category multi-factor Stock
   Screener (with custom Min/Max inputs, 9 result view tabs, applied filter
   chips, and master preset strategies) with Fair Value range estimation,
   5-dimension Financial Health scoring (1–5), Piotroski F-Score (0–9), and
   side-by-side Peer Comparison.

## Recommended Data Sources (Private / Low-Cost)

- **US Stocks & News**: Finnhub (free tier + WebSocket), FMP / Alpha Vantage for
  fundamentals.
- **Taiwan Stocks**: FinMind + TWSE/TPEx OpenAPI (plus personal broker API if
  intraday ticks are required).
- **Global / Fallback EOD**: Yahoo Finance (`yfinance` / `yahoo-finance2`) via
  backend scheduled sync only.
- **Crypto**: Binance Public WebSocket/REST + CoinGecko.
- **Macro**: FRED API (US rates, CPI, yields).
- **Economic Calendar**: Official widget for MVP, or Finnhub/FMP/TradingEconomics
  API for structured data.

## Detailed Reference

For full Investing.com module anatomy, UI layout breakdown, architecture
diagram, and phased MVP roadmap, read
[investing-com-research.md](./references/investing-com-research.md).
For Investing.com professional investor workflows, Fair Value & Financial Health
scoring models, and the 11-category Stock Screener parity matrix, read
[pro-workflows-and-screener-parity.md](./references/pro-workflows-and-screener-parity.md).
