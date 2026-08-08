export type AssetType = 'stock' | 'etf' | 'fund';
export type ComparisonPeriod = '1M' | '3M' | '6M' | 'YTD' | '1Y' | '3Y' | '5Y';
export type RiskBand = 'Low' | 'Moderate' | 'High' | 'Very high';

export interface AssetTypeMetadata {
  type: AssetType;
  label: string;
  description: string;
}

export interface AssetSummary {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  type: AssetTypeMetadata;
  category: string;
  riskScore: number;
  riskBand: RiskBand;
}

export interface AssetMetrics {
  price: number;
  dailyChange: number;
  dailyChangePercent: number;
  dayOpen?: number;
  dayHigh?: number;
  dayLow?: number;
  previousClose?: number;
  peRatio?: number;
  volume: number;
  averageVolume: number;
  week52High: number;
  week52Low: number;
  marketCap: number;
  dividendYield: number;
  priceToBook: number;
  eps: number;
  beta: number;
  periodReturns: Record<ComparisonPeriod, number>;
  expenseRatio?: number;
  managementFee?: number;
  aum?: number;
  volatility: number;
  maxDrawdown: number;
  sharpeLike: number;
}

export interface ChartPoint {
  date: string;
  label: string;
  price: number;
}

export interface PriceHistory {
  symbol: string;
  points: ChartPoint[];
  period: string;
}

export interface Asset extends AssetSummary {
  metrics: AssetMetrics;
  priceHistory: PriceHistory;
  aiSummary: string;
  aiHighlights: string[];
}

export interface ComparisonFilters {
  types?: AssetType[];
  riskBand?: RiskBand | 'all';
  category?: string | 'all';
}

export interface ComparisonRow {
  asset: AssetSummary;
  price: number;
  period: ComparisonPeriod;
  periodReturn: number;
  riskScore: number;
  expenseRatio?: number;
  managementFee?: number;
  volume?: number;
  aum?: number;
  volatility: number;
  maxDrawdown: number;
  sharpeLike: number;
}

export interface ComparisonChartPoint {
  label: string;
  value: number;
}

export interface ComparisonSeries {
  symbol: string;
  name: string;
  points: ComparisonChartPoint[];
}
