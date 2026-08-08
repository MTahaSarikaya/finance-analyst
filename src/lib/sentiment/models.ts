export type SentimentLabel = 'bullish' | 'neutral' | 'bearish';
export type TimeBucket = '1D' | '1W' | '1M';

export interface EngagementStats {
  likes: number;
  replies: number;
  reposts: number;
  score: number;
}

export interface SentimentHistoryPoint {
  label: string;
  score: number;
  messageVolume: number;
}

export interface TopicAssignment {
  id: string;
  label: string;
  weight: number;
}

export interface TopicCluster {
  id: string;
  label: string;
  postCount: number;
  engagementScore: number;
  sentimentBreakdown: Record<SentimentLabel, number>;
  representativePosts: CommunityPost[];
}

export interface SentimentSummary {
  symbol: string;
  overallScore: number;
  overallLabel: SentimentLabel;
  breakdown: Record<SentimentLabel, number>;
  messageVolume: number;
  trend: 'rising' | 'steady' | 'cooling';
  trendPercent: number;
  history: SentimentHistoryPoint[];
  volumeHistory: SentimentHistoryPoint[];
}

export interface CommunityPost {
  id: string;
  symbol: string;
  source: string;
  author: string;
  createdAt: string;
  text: string;
  sentimentLabel: SentimentLabel;
  sentimentSegment: SentimentLabel;
  sentimentScore: number;
  topics: TopicAssignment[];
  timeBucket: TimeBucket;
  engagement: EngagementStats;
  topicTags: string[];
}

export interface CommunityPostFilters {
  sentiment?: SentimentLabel | 'all';
  topic?: string | 'all';
  sort?: 'recent' | 'engagement';
  topicId?: string | 'all';
  timeBucket?: TimeBucket | 'all';
}

export interface TopicClusterFilters {
  topicId?: string | 'all';
  sentiment?: SentimentLabel | 'all';
  timeBucket?: TimeBucket | 'all';
  sort?: 'recent' | 'engagement';
}
