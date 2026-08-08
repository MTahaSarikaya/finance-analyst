import type { SentimentLabel } from './models';

export interface MockPostRecord {
  post_id: string;
  symbol: string;
  source: string;
  author: string;
  created_at: string;
  text: string;
  sentiment_label: SentimentLabel;
  sentiment_score: number;
  engagement_score: number;
  likes: number;
  replies: number;
  reposts: number;
  topic_tags: string[];
  time_bucket: '1D' | '1W' | '1M';
}

export const mockSentimentRecords: Record<string, { overall_score: number; overall_label: SentimentLabel; bullish: number; neutral: number; bearish: number; message_volume: number; trend: 'rising' | 'steady' | 'cooling'; trend_percent: number; history: Array<{ label: string; score: number; message_volume: number }> }> = {
  NVDA: { overall_score: 78, overall_label: 'bullish', bullish: 68, neutral: 19, bearish: 13, message_volume: 18420, trend: 'rising', trend_percent: 12.4, history: [{ label: '1M ago', score: 62, message_volume: 9800 }, { label: '1W ago', score: 71, message_volume: 14400 }, { label: '1D ago', score: 76, message_volume: 17200 }, { label: 'Now', score: 78, message_volume: 18420 }] },
  VTI: { overall_score: 64, overall_label: 'bullish', bullish: 55, neutral: 31, bearish: 14, message_volume: 4620, trend: 'steady', trend_percent: 2.1, history: [{ label: '1M ago', score: 59, message_volume: 3500 }, { label: '1W ago', score: 63, message_volume: 4200 }, { label: '1D ago', score: 64, message_volume: 4510 }, { label: 'Now', score: 64, message_volume: 4620 }] },
  FCNTX: { overall_score: 58, overall_label: 'neutral', bullish: 42, neutral: 40, bearish: 18, message_volume: 1280, trend: 'cooling', trend_percent: -4.8, history: [{ label: '1M ago', score: 65, message_volume: 1800 }, { label: '1W ago', score: 62, message_volume: 1410 }, { label: '1D ago', score: 59, message_volume: 1320 }, { label: 'Now', score: 58, message_volume: 1280 }] },
};

export const mockPostRecords: MockPostRecord[] = [
  { post_id: 'nvda-001', symbol: 'NVDA', source: 'stocktwits', author: 'marketvector', created_at: '12 min ago', text: 'The data center setup is still the story. Watching for the next guide-up, not chasing the candle.', sentiment_label: 'bullish', sentiment_score: 0.82, engagement_score: 94, likes: 148, replies: 31, reposts: 12, topic_tags: ['earnings', 'data-center'], time_bucket: '1D' },
  { post_id: 'nvda-002', symbol: 'NVDA', source: 'stocktwits', author: 'quietcompounder', created_at: '34 min ago', text: 'Premium multiples need premium execution. The growth is real, but expectations are doing a lot of work here.', sentiment_label: 'neutral', sentiment_score: 0.08, engagement_score: 72, likes: 96, replies: 28, reposts: 8, topic_tags: ['valuation', 'earnings'], time_bucket: '1D' },
  { post_id: 'nvda-003', symbol: 'NVDA', source: 'stocktwits', author: 'semisignal', created_at: '1 hr ago', text: 'AI infrastructure spend is broadening beyond a single customer cohort. That is constructive for the next cycle.', sentiment_label: 'bullish', sentiment_score: 0.76, engagement_score: 88, likes: 121, replies: 19, reposts: 17, topic_tags: ['ai', 'data-center'], time_bucket: '1W' },
  { post_id: 'nvda-004', symbol: 'NVDA', source: 'stocktwits', author: 'riskfirst', created_at: '2 hrs ago', text: 'Taking some risk off after the run. Great company, but a lot of good news is already in the price.', sentiment_label: 'bearish', sentiment_score: -0.42, engagement_score: 61, likes: 71, replies: 21, reposts: 5, topic_tags: ['valuation', 'risk'], time_bucket: '1M' },
  { post_id: 'vti-001', symbol: 'VTI', source: 'stocktwits', author: 'indexhabit', created_at: '18 min ago', text: 'Boring is working. Broad exposure, low fee, and a steady contribution schedule still feels hard to beat.', sentiment_label: 'bullish', sentiment_score: 0.68, engagement_score: 81, likes: 104, replies: 14, reposts: 9, topic_tags: ['long-term', 'allocation'], time_bucket: '1D' },
  { post_id: 'vti-002', symbol: 'VTI', source: 'stocktwits', author: 'macroframe', created_at: '3 hrs ago', text: 'Keeping an eye on rates before adding more. No need to force a decision on a core holding.', sentiment_label: 'neutral', sentiment_score: 0.04, engagement_score: 55, likes: 42, replies: 17, reposts: 3, topic_tags: ['macro', 'allocation'], time_bucket: '1W' },
  { post_id: 'fcntx-001', symbol: 'FCNTX', source: 'stocktwits', author: 'fundwatcher', created_at: '46 min ago', text: 'The active sleeve still has interesting names, but concentration makes position sizing matter more than usual.', sentiment_label: 'neutral', sentiment_score: 0.12, engagement_score: 63, likes: 58, replies: 15, reposts: 4, topic_tags: ['allocation', 'risk'], time_bucket: '1D' },
  { post_id: 'fcntx-002', symbol: 'FCNTX', source: 'stocktwits', author: 'growthlens', created_at: '4 hrs ago', text: 'I would like to see breadth improve before calling the next leg higher.', sentiment_label: 'bearish', sentiment_score: -0.24, engagement_score: 48, likes: 34, replies: 11, reposts: 2, topic_tags: ['growth', 'macro'], time_bucket: '1M' },
];
