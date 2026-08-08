export type MarketAsset = {
  symbol: string;
  name: string;
  type: 'stock' | 'crypto' | 'fund';
  price: number;
  change1m: number;
  change3m: number;
  change6m: number;
  change1y: number;
  watchers: number;
};

export type MarketComment = {
  id: string;
  symbol: string;
  date: string;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  topic: 'earnings' | 'macro' | 'technical' | 'news' | 'valuation';
  text: string;
};

export const marketAssets: MarketAsset[] = [
  { symbol: 'AAPL', name: 'Apple Inc.', type: 'stock', price: 213.4, change1m: 3.2, change3m: 8.5, change6m: 12.1, change1y: 21.4, watchers: 492300 },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', type: 'stock', price: 178.9, change1m: 7.8, change3m: 22.4, change6m: 39.7, change1y: 86.2, watchers: 781120 },
  { symbol: 'TSLA', name: 'Tesla Inc.', type: 'stock', price: 287.6, change1m: -4.4, change3m: 9.2, change6m: 17.6, change1y: 31.8, watchers: 654800 },
  { symbol: 'MSTR', name: 'Strategy', type: 'stock', price: 92.2, change1m: -6.1, change3m: 14.8, change6m: 29.3, change1y: 64.7, watchers: 81361 },
  { symbol: 'BTC', name: 'Bitcoin', type: 'crypto', price: 118400, change1m: 5.7, change3m: 18.9, change6m: 33.2, change1y: 74.5, watchers: 990000 },
  { symbol: 'ETH', name: 'Ethereum', type: 'crypto', price: 3890, change1m: 2.9, change3m: 11.2, change6m: 20.5, change1y: 48.3, watchers: 720000 },
  { symbol: 'DIS', name: 'Walt Disney Co.', type: 'stock', price: 96.81, change1m: 1.8, change3m: -2.3, change6m: 4.6, change1y: 10.2, watchers: 290116 },
  { symbol: 'USO', name: 'United States Oil Fund', type: 'fund', price: 121.4, change1m: -3.2, change3m: -6.0, change6m: 2.4, change1y: 7.1, watchers: 74393 },
];

export const marketComments: MarketComment[] = [
  { id: 'c1', symbol: 'NVDA', date: '2026-08-03', sentiment: 'bullish', topic: 'earnings', text: 'People expect another strong datacenter quarter and margin strength.' },
  { id: 'c2', symbol: 'NVDA', date: '2026-08-03', sentiment: 'neutral', topic: 'valuation', text: 'Several comments say the business is excellent but valuation leaves less room for error.' },
  { id: 'c3', symbol: 'NVDA', date: '2026-08-03', sentiment: 'bullish', topic: 'news', text: 'AI infrastructure demand is still the dominant positive narrative.' },
  { id: 'c4', symbol: 'TSLA', date: '2026-08-03', sentiment: 'bearish', topic: 'valuation', text: 'Comments focus on delivery risk and whether growth assumptions are too optimistic.' },
  { id: 'c5', symbol: 'TSLA', date: '2026-08-03', sentiment: 'neutral', topic: 'technical', text: 'Traders are watching whether price can hold the recent support zone.' },
  { id: 'c6', symbol: 'BTC', date: '2026-08-03', sentiment: 'bullish', topic: 'macro', text: 'Macro liquidity and ETF demand are framed as the strongest bullish drivers.' },
  { id: 'c7', symbol: 'BTC', date: '2026-08-03', sentiment: 'neutral', topic: 'technical', text: 'Comments are split around a breakout versus a short consolidation.' },
  { id: 'c8', symbol: 'AAPL', date: '2026-08-03', sentiment: 'neutral', topic: 'earnings', text: 'Users are waiting for clearer services and device-cycle signals.' },
];

export function findMentionedAssets(input: string) {
  const upper = input.toUpperCase();

  return marketAssets.filter((asset) => new RegExp(`(^|[^A-Z0-9])\\$?${asset.symbol}([^A-Z0-9]|$)`).test(upper));
}

export function extractRequestedSymbols(input: string) {
  const symbols = new Set<string>();
  const cashtagMatches = input.toUpperCase().matchAll(/\$([A-Z][A-Z0-9.]{0,9})\b/g);

  for (const match of cashtagMatches) {
    symbols.add(match[1]);
  }

  for (const asset of findMentionedAssets(input)) {
    symbols.add(asset.symbol);
  }

  return [...symbols];
}

export function commentsForSymbols(symbols: string[], date?: string) {
  const symbolSet = new Set(symbols.map((symbol) => symbol.toUpperCase()));

  return marketComments.filter((comment) => symbolSet.has(comment.symbol) && (!date || comment.date === date));
}

export function assetToMetric(asset: MarketAsset, period: '1m' | '3m' | '6m' | '1y') {
  const valueByPeriod = {
    '1m': asset.change1m,
    '3m': asset.change3m,
    '6m': asset.change6m,
    '1y': asset.change1y,
  };

  return {
    label: asset.symbol,
    value: Number(valueByPeriod[period].toFixed(1)),
  };
}
