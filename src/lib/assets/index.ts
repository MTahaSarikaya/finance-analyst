import { LiveAssetRepository } from './live-repository';
import type { Asset, ComparisonFilters, ComparisonPeriod, ComparisonRow, ComparisonSeries, PriceHistory } from './models';

export const assetRepository = new LiveAssetRepository();
export const getAssetBySymbol = (symbol: string): Promise<Asset | null> => assetRepository.getAssetBySymbol(symbol);
export const searchAssets = (query: string): Promise<Asset[]> => assetRepository.searchAssets(query);
export const getAssetPriceHistory = (symbol: string): Promise<PriceHistory | null> => assetRepository.getAssetPriceHistory(symbol);
export const getIntradayPriceHistory = (symbol: string): Promise<PriceHistory> => assetRepository.getIntradayPriceHistory(symbol);
export const getComparableAssets = (filters?: ComparisonFilters): Promise<Asset[]> => assetRepository.getComparableAssets(filters);
export const getComparisonRows = (symbols: string[], period: ComparisonPeriod): Promise<ComparisonRow[]> => assetRepository.getComparisonRows(symbols, period);
export const getComparisonSeries = (symbols: string[], period: ComparisonPeriod): Promise<ComparisonSeries[]> => assetRepository.getComparisonSeries(symbols, period);
export * from './models';
