import { McpSentimentRepository } from './mcp-repository';
import type { CommunityPostFilters, TopicClusterFilters } from './models';

export const sentimentRepository = new McpSentimentRepository();
export const getAssetSentiment = (symbol: string) => sentimentRepository.getAssetSentiment(symbol);
export const getCommunityPosts = (symbol: string, filters?: CommunityPostFilters) => sentimentRepository.getCommunityPosts(symbol, filters);
export const getTopPosts = (symbol: string) => sentimentRepository.getTopPosts(symbol);
export const getTopicClusters = (symbol: string) => sentimentRepository.getTopicClusters(symbol);
export const getClusterPosts = (symbol: string, filters?: TopicClusterFilters) => sentimentRepository.getClusterPosts(symbol, filters);
export const getTopPostsForCluster = (symbol: string, filters?: TopicClusterFilters) => sentimentRepository.getTopPostsForCluster(symbol, filters);
export * from './models';
