import { mockAssets } from './mock-data';
import type { AssetRepository } from './repository';
import type { AssetType, ComparisonFilters, ComparisonPeriod, ComparisonRow, ComparisonSeries } from './models';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockAssetRepository implements AssetRepository {
  async getAssetBySymbol(symbol: string) { await delay(350); return mockAssets.find((asset) => asset.symbol.toLowerCase() === symbol.toLowerCase()) ?? null; }
  async searchAssets(query: string) { await delay(120); const normalized = query.trim().toLowerCase(); return mockAssets.filter((asset) => !normalized || `${asset.symbol} ${asset.name}`.toLowerCase().includes(normalized)); }
  async getAssetPriceHistory(symbol: string) { await delay(250); return mockAssets.find((asset) => asset.symbol.toLowerCase() === symbol.toLowerCase())?.priceHistory ?? null; }
  async getComparableAssets(filters: ComparisonFilters = {}) { await delay(160); return mockAssets.filter((asset) => (!filters.types?.length || filters.types.includes(asset.type.type)) && (!filters.riskBand || filters.riskBand === 'all' || asset.riskBand === filters.riskBand) && (!filters.category || filters.category === 'all' || asset.category === filters.category)); }
  async getComparisonRows(symbols: string[], period: ComparisonPeriod): Promise<ComparisonRow[]> { await delay(280); return mockAssets.filter((asset) => symbols.includes(asset.symbol)).map((asset) => ({ asset, price: asset.metrics.price, period, periodReturn: asset.metrics.periodReturns[period], riskScore: asset.riskScore, expenseRatio: asset.metrics.expenseRatio, managementFee: asset.metrics.managementFee, volume: asset.metrics.volume, aum: asset.metrics.aum, volatility: asset.metrics.volatility, maxDrawdown: asset.metrics.maxDrawdown, sharpeLike: asset.metrics.sharpeLike })); }
  async getComparisonSeries(symbols: string[], period: ComparisonPeriod): Promise<ComparisonSeries[]> { await delay(220); const labels = ['Start', 'Month 1', 'Month 2', 'Month 3', 'Month 4', 'Month 5', 'Now']; return mockAssets.filter((asset) => symbols.includes(asset.symbol)).map((asset) => { const total = asset.metrics.periodReturns[period]; return { symbol: asset.symbol, name: asset.name, points: labels.map((label, index) => ({ label, value: Number((100 + total * (index / (labels.length - 1))).toFixed(2)) })) }; }); }
}
