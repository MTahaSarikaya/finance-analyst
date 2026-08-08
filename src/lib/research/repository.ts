import { callMcpTool } from '../mcp/client';
import type { AssetResearchBrief, CommunityAnalysis } from './models';

export interface ResearchRepository { getAssetResearchBrief(symbol: string): Promise<AssetResearchBrief>; }

export class McpResearchRepository implements ResearchRepository {
  async getAssetResearchBrief(symbol: string, companyName = '') {
    const normalized = symbol.toUpperCase();
    const analysis = await this.getCommunityAnalysis(normalized, false, companyName);
    const combined = analysis.combinedAnalysis ?? { overallSummary: '', summary: '', topics: [], dataQualityWarnings: [] };
    const topics = Array.isArray(combined.topics) ? combined.topics : [];
    const warnings = Array.isArray(combined.dataQualityWarnings) ? combined.dataQualityWarnings : [];
    const reddit = analysis.sources?.reddit ?? { analyzedItems: 0, retrievedComments: 0 };
    const stocktwits = analysis.sources?.stocktwits ?? { analyzedItems: 0 };
    const signal = analysis.portfolioResearchSignal ?? { signal: 'research_further', confidence: 0.2 };
    return {
      symbol: normalized,
      window: '24h' as const,
      provider: 'nvidia-agent' as const,
      messageCount: reddit.analyzedItems + stocktwits.analyzedItems,
      summary: [
        combined.overallSummary || combined.summary,
        `Reddit: ${reddit.analyzedItems} analyzed posts, ${reddit.retrievedComments} comments. Stocktwits: ${stocktwits.analyzedItems} analyzed posts.`,
        warnings.length ? `Data-quality warnings: ${warnings.join(' ')}` : '',
        `Research signal: ${signal.signal} (${Math.round(signal.confidence * 100)}% confidence).`,
      ].filter(Boolean).join('\n\n'),
      timeRange: analysis.actualTimeRange,
      marketMovement: null,
      sentimentBreakdown: { bullish: 0, bearish: 0, neutral: 0 },
      topics: topics.map((topic) => ({ title: topic.title || 'Community discussion', viewpoint: topic.summary || '', supportingArguments: Array.isArray(topic.bullishArguments) ? topic.bullishArguments : [], repeatedClaims: Array.isArray(topic.repeatedClaims) ? topic.repeatedClaims : [], opposingViews: Array.isArray(topic.bearishArguments) ? topic.bearishArguments : [], postCount: Number(topic.totalUniqueItemCount || 0) })),
      evidence: (Array.isArray(analysis.evidence) ? analysis.evidence : []).map((item) => ({ id: item.id, author: item.author || 'unknown', createdAt: item.createdAt || '', text: item.text, sentiment: 'neutral', likes: Number(item.engagementScore || 0), replies: Number(item.replyCount || 0), reposts: 0 })),
      generatedAt: analysis.generatedAt,
    } satisfies AssetResearchBrief;
  }

  async getCommunityAnalysis(symbol: string, forceRefresh = false, companyName = '') {
    const normalized = symbol.toUpperCase();
    return callMcpTool<CommunityAnalysis>('community_stock_analysis', { ticker: normalized, companyName, requestedTimeRange: '24h', forceRefresh }, 180000);
  }
}
