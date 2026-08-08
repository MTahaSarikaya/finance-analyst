import type { CommunityPost, CommunityPostFilters, SentimentSummary, TopicCluster, TopicClusterFilters } from './models';

export interface SentimentRepository {
  getAssetSentiment(symbol: string): Promise<SentimentSummary | null>;
  getCommunityPosts(symbol: string, filters?: CommunityPostFilters): Promise<CommunityPost[]>;
  getTopPosts(symbol: string): Promise<CommunityPost[]>;
  getTopicClusters(symbol: string): Promise<TopicCluster[]>;
  getClusterPosts(symbol: string, filters?: TopicClusterFilters): Promise<CommunityPost[]>;
  getTopPostsForCluster(symbol: string, filters?: TopicClusterFilters): Promise<CommunityPost[]>;
}
