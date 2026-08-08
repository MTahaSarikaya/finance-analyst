import type { Asset, AssetType, ComparisonFilters, ComparisonPeriod, ComparisonRow, ComparisonSeries, PriceHistory } from './models';

export interface AssetRepository {
  getAssetBySymbol(symbol: string): Promise<Asset | null>;
  searchAssets(query: string): Promise<Asset[]>;
  getAssetPriceHistory(symbol: string): Promise<PriceHistory | null>;
  getComparableAssets(filters?: ComparisonFilters): Promise<Asset[]>;
  getComparisonRows(symbols: string[], period: ComparisonPeriod): Promise<ComparisonRow[]>;
  getComparisonSeries(symbols: string[], period: ComparisonPeriod): Promise<ComparisonSeries[]>;
}
