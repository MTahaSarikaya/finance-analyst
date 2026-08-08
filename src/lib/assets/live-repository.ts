import type { Asset, AssetType, ComparisonFilters, ComparisonPeriod, ComparisonRow, ComparisonSeries, PriceHistory, RiskBand } from './models';
import type { AssetRepository } from './repository';
import { callMcpTool } from '../mcp/client';

type YahooChartResponse = {
  chart?: { result?: Array<{ meta?: Record<string, unknown>; timestamp?: number[]; indicators?: { quote?: Array<{ open?: Array<number | null>; close?: Array<number | null>; volume?: Array<number | null>; high?: Array<number | null>; low?: Array<number | null> }> } }> }; error?: { description?: string };
};

const universe = ['NVDA', 'AAPL', 'MSFT', 'AMZN', 'TSLA', 'META', 'AMD', 'SPY', 'QQQ', 'VTI', 'FCNTX'];
const assetCache = new Map<string, Promise<Asset | null>>();
const periodDays: Record<ComparisonPeriod, number> = { '1M': 31, '3M': 92, '6M': 183, YTD: 365, '1Y': 365, '3Y': 1095, '5Y': 1825 };
async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10000) { const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), timeoutMs); try { return await fetch(url, { ...init, signal: controller.signal }); } finally { clearTimeout(timeout); } }

async function fetchChart(symbol: string, range = '5y', interval = '1d'): Promise<{ meta: Record<string, unknown>; timestamps: number[]; opens: number[]; closes: number[]; volumes: number[]; highs: number[]; lows: number[] }> {
  try {
    const data = await callMcpTool<{ meta: Record<string, unknown>; rows: Array<{ timestamp: number; open?: number; close: number; volume?: number; high?: number; low?: number }> }>('market_chart', { symbol, range, interval });
    return { meta: data.meta, timestamps: data.rows.map((row) => row.timestamp), opens: data.rows.map((row) => row.open ?? row.close), closes: data.rows.map((row) => row.close), volumes: data.rows.map((row) => row.volume ?? 0), highs: data.rows.map((row) => row.high ?? row.close), lows: data.rows.map((row) => row.low ?? row.close) };
  } catch (mcpError) {
    console.warn(`MCP market tool unavailable for ${symbol}; trying direct provider fallback.`, mcpError);
  }
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let result: NonNullable<NonNullable<YahooChartResponse['chart']>['result']>[number] | undefined;
  let lastError = 'unknown provider error';
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}&events=div%2Csplits`;
      const response = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) { lastError = `${host} returned ${response.status}`; continue; }
      const payload = await response.json() as YahooChartResponse;
      result = payload.chart?.result?.[0];
      if (result?.timestamp?.length && result.indicators?.quote?.[0]) break;
      lastError = `${host} returned no chart data`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
  }
  if (!result?.timestamp?.length || !result.indicators?.quote?.[0]) throw new Error(`No live market data for ${symbol}: ${lastError}`);
  const quote = result.indicators.quote[0];
  const rows = result.timestamp.map((timestamp, index) => ({ timestamp, open: quote.open?.[index] ?? null, close: quote.close?.[index] ?? null, volume: quote.volume?.[index] ?? null, high: quote.high?.[index] ?? null, low: quote.low?.[index] ?? null })).filter((row): row is { timestamp: number; open: number | null; close: number; volume: number | null; high: number | null; low: number | null } => row.close != null && Number.isFinite(row.close));
  return { meta: result.meta ?? {}, timestamps: rows.map((row) => row.timestamp), opens: rows.map((row) => row.open ?? row.close), closes: rows.map((row) => row.close), volumes: rows.map((row) => row.volume ?? 0), highs: rows.map((row) => row.high ?? row.close), lows: rows.map((row) => row.low ?? row.close) };
}

function typeFor(meta: Record<string, unknown>): AssetType { const quoteType = String(meta.instrumentType ?? meta.quoteType ?? '').toLowerCase(); return quoteType === 'etf' ? 'etf' : quoteType === 'mutualfund' ? 'fund' : 'stock'; }
function riskFor(volatility: number): { riskScore: number; riskBand: RiskBand } { const riskScore = volatility < 12 ? 1 : volatility < 20 ? 2 : volatility < 30 ? 3 : volatility < 45 ? 4 : 5; return { riskScore, riskBand: riskScore <= 1 ? 'Low' : riskScore <= 3 ? 'Moderate' : riskScore === 4 ? 'High' : 'Very high' }; }
function returnFor(timestamps: number[], closes: number[], period: ComparisonPeriod): number { const cutoff = Date.now() / 1000 - periodDays[period] * 86400; const index = timestamps.findIndex((timestamp) => timestamp >= cutoff); const start = closes[Math.max(index, 0)] ?? closes[0]; const end = closes[closes.length - 1]; return start ? ((end / start) - 1) * 100 : 0; }
function stddev(values: number[]): number { if (!values.length) return 0; const mean = values.reduce((sum, value) => sum + value, 0) / values.length; return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length); }
function normalize(symbol: string, data: Awaited<ReturnType<typeof fetchChart>>): Asset {
  const { meta, timestamps, opens, closes, volumes, highs, lows } = data;
  const dailyReturns = closes.slice(1).map((close, index) => closes[index] ? close / closes[index] - 1 : 0).filter(Number.isFinite);
  const volatility = stddev(dailyReturns) * Math.sqrt(252) * 100;
  const maxDrawdown = closes.reduce((worst, close, index) => { const peak = Math.max(...closes.slice(0, index + 1)); return Math.min(worst, (close / peak - 1) * 100); }, 0);
  const { riskScore, riskBand } = riskFor(volatility);
  const type = typeFor(meta);
  const points = timestamps.map((timestamp, index) => ({ date: new Date(timestamp * 1000).toISOString(), label: new Date(timestamp * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), price: closes[index] }));
  // Use adjacent chart closes for the daily move. Provider metadata can mix
  // adjusted and regular-session values, which can create false 900% moves.
  const currentPrice = Number(closes.at(-1) ?? meta.regularMarketPrice ?? 0);
  const previousClose = Number(closes.at(-2) ?? meta.chartPreviousClose ?? currentPrice);
  const metrics = { price: currentPrice, dailyChange: currentPrice - previousClose, dailyChangePercent: previousClose ? ((currentPrice / previousClose) - 1) * 100 : 0, dayOpen: Number(meta.regularMarketOpen ?? opens.at(-1) ?? currentPrice), dayHigh: Number(meta.regularMarketDayHigh ?? highs.at(-1) ?? currentPrice), dayLow: Number(meta.regularMarketDayLow ?? lows.at(-1) ?? currentPrice), previousClose, peRatio: Number(meta.trailingPE ?? meta.forwardPE ?? 0), volume: Number(meta.regularMarketVolume ?? volumes.at(-1) ?? 0), averageVolume: volumes.slice(-30).reduce((sum, value) => sum + value, 0) / Math.max(volumes.slice(-30).length, 1), week52High: Number(meta.fiftyTwoWeekHigh ?? Math.max(...closes.slice(-252))), week52Low: Number(meta.fiftyTwoWeekLow ?? Math.min(...closes.slice(-252))), marketCap: Number(meta.marketCap ?? 0), dividendYield: 0, priceToBook: 0, eps: 0, beta: 0, periodReturns: { '1M': returnFor(timestamps, closes, '1M'), '3M': returnFor(timestamps, closes, '3M'), '6M': returnFor(timestamps, closes, '6M'), YTD: returnFor(timestamps, closes, 'YTD'), '1Y': returnFor(timestamps, closes, '1Y'), '3Y': returnFor(timestamps, closes, '3Y'), '5Y': returnFor(timestamps, closes, '5Y') }, volatility, maxDrawdown, sharpeLike: volatility ? (returnFor(timestamps, closes, '1Y') - 4) / volatility : 0 };
  return { symbol, name: String(meta.longName ?? meta.shortName ?? symbol), exchange: String(meta.exchangeName ?? meta.fullExchangeName ?? '—'), currency: String(meta.currency ?? 'USD'), category: type === 'etf' ? 'ETF' : type === 'fund' ? 'Mutual fund' : 'Equity', riskScore, riskBand, type: { type, label: type === 'etf' ? 'ETF' : type === 'fund' ? 'Mutual fund' : 'Stock', description: 'Live market instrument' }, metrics, priceHistory: { symbol, period: '5Y', points }, aiSummary: 'Live market data is connected. Fundamental commentary is not generated until a trusted filings or research source is configured.', aiHighlights: ['Price and market statistics are sourced live', 'Some fundamental fields may be unavailable from the market-data feed'] };
}

export class LiveAssetRepository implements AssetRepository {
  async getAssetBySymbol(symbol: string) { const key = symbol.trim().toUpperCase(); const cached = assetCache.get(key); if (cached) return cached; const request = (async () => { try { const asset = normalize(key, await fetchChart(key)); try { const pulse = await callMcpTool<{ price?: number; change?: number; open?: number; high?: number; low?: number; previousClose?: number; marketCap?: number; peRatio?: number; volume?: number }>('stocktwits_pulse', { symbol: key }); const stocktwitsPrice = Number(pulse.price); const stocktwitsChange = Number(pulse.change); const previousPrice = Number.isFinite(stocktwitsPrice) && Number.isFinite(stocktwitsChange) && stocktwitsChange > -99.99 ? stocktwitsPrice / (1 + stocktwitsChange / 100) : asset.metrics.price - asset.metrics.dailyChange; const metric = (value: number | undefined, fallback: number | undefined) => Number.isFinite(Number(value)) ? Number(value) : fallback; return { ...asset, metrics: { ...asset.metrics, price: Number.isFinite(stocktwitsPrice) ? stocktwitsPrice : asset.metrics.price, dailyChangePercent: Number.isFinite(stocktwitsChange) ? stocktwitsChange : asset.metrics.dailyChangePercent, dailyChange: Number.isFinite(stocktwitsPrice) ? stocktwitsPrice - previousPrice : asset.metrics.dailyChange, dayOpen: metric(pulse.open, asset.metrics.dayOpen), dayHigh: metric(pulse.high, asset.metrics.dayHigh), dayLow: metric(pulse.low, asset.metrics.dayLow), previousClose: metric(pulse.previousClose, asset.metrics.previousClose), marketCap: metric(pulse.marketCap, asset.metrics.marketCap) ?? 0, peRatio: metric(pulse.peRatio, asset.metrics.peRatio), volume: metric(pulse.volume, asset.metrics.volume) ?? asset.metrics.volume } }; } catch { /* chart data remains the fallback */ } return asset; } catch { return null; } })(); assetCache.set(key, request); return request; }
  async searchAssets(query: string) { const normalized = query.trim().toUpperCase(); return (await Promise.all(universe.filter((symbol) => !normalized || symbol.includes(normalized)).map((symbol) => this.getAssetBySymbol(symbol)))).filter((asset): asset is Asset => Boolean(asset)); }
  async getAssetPriceHistory(symbol: string) { const asset = await this.getAssetBySymbol(symbol); return asset?.priceHistory ?? null; }
  async getIntradayPriceHistory(symbol: string) { const key = symbol.trim().toUpperCase(); const data = await fetchChart(key, '1d', '1h'); return { symbol: key, period: '1D', points: data.timestamps.map((timestamp, index) => ({ date: new Date(timestamp * 1000).toISOString(), label: new Date(timestamp * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }), price: data.closes[index] })) }; }
  async getComparableAssets(filters: ComparisonFilters = {}) { const assets = (await Promise.all(universe.map((symbol) => this.getAssetBySymbol(symbol)))).filter((asset): asset is Asset => Boolean(asset)); return assets.filter((asset) => (!filters.types?.length || filters.types.includes(asset.type.type)) && (!filters.riskBand || filters.riskBand === 'all' || asset.riskBand === filters.riskBand) && (!filters.category || filters.category === 'all' || asset.category === filters.category)); }
  async getComparisonRows(symbols: string[], period: ComparisonPeriod) { const assets = (await Promise.all(symbols.map((symbol) => this.getAssetBySymbol(symbol)))).filter((asset): asset is Asset => Boolean(asset)); return assets.map((asset): ComparisonRow => ({ asset, price: asset.metrics.price, period, periodReturn: asset.metrics.periodReturns[period], riskScore: asset.riskScore, volume: asset.metrics.volume, volatility: asset.metrics.volatility, maxDrawdown: asset.metrics.maxDrawdown, sharpeLike: asset.metrics.sharpeLike })); }
  async getComparisonSeries(symbols: string[], period: ComparisonPeriod) { const assets = (await Promise.all(symbols.map((symbol) => this.getAssetBySymbol(symbol)))).filter((asset): asset is Asset => Boolean(asset)); return assets.map((asset): ComparisonSeries => ({ symbol: asset.symbol, name: asset.name, points: [{ label: 'Start', value: 100 }, { label: 'Now', value: Number((100 * (1 + asset.metrics.periodReturns[period] / 100)).toFixed(2)) }] })); }
}
