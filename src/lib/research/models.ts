export interface ResearchEvidencePost { id: string; author: string; createdAt: string; text: string; sentiment: string; likes: number; replies: number; reposts: number; }
export interface ResearchTopic { title: string; viewpoint: string; supportingArguments: string[]; repeatedClaims: string[]; opposingViews: string[]; postCount: number; }
export interface AssetResearchBrief { symbol: string; window: '24h'; summary: string; provider: 'nvidia-agent'; messageCount: number; timeRange?: { from: string; to: string }; marketMovement?: { first: number; last: number; high: number; low: number; changePercent: number; points: number } | null; sentimentBreakdown: { bullish: number; bearish: number; neutral: number }; topics: ResearchTopic[]; evidence: ResearchEvidencePost[]; generatedAt: string; }

export type CommunityStockItem = {
  id: string;
  source: 'reddit' | 'stocktwits';
  itemType: 'post' | 'comment';
  ticker: string;
  title?: string;
  text: string;
  author?: string;
  community?: string;
  createdAt?: string;
  url?: string;
  engagementScore?: number;
  replyCount?: number;
  sourceSentimentLabel?: 'bullish' | 'bearish' | 'neutral';
  relevanceScore: number;
  qualityScore: number;
  parentId?: string;
};

export type CommunityTopic = {
  title: string;
  summary: string;
  bullishArguments: string[];
  bearishArguments: string[];
  repeatedClaims: string[];
  disagreements: string[];
  redditItemCount: number;
  stocktwitsItemCount: number;
  totalUniqueItemCount: number;
  confidence: number;
  evidenceItemIds: string[];
  classification: 'fundamental' | 'technical' | 'catalyst' | 'risk' | 'rumor' | 'mixed';
};

export type CommunityAnalysis = {
  ticker: string;
  companyName: string;
  generatedAt: string;
  requestedTimeRange: string;
  actualTimeRange: { from: string; to: string };
  sources: Record<'reddit' | 'stocktwits', { status: string; retrievedPosts: number; retrievedComments: number; relevantItems: number; analyzedItems: number; duplicateItems: number; lowQualityItems: number; error?: string }>;
  redditAnalysis: SourceAnalysis;
  stocktwitsAnalysis: SourceAnalysis;
  combinedAnalysis: CombinedAnalysis;
  portfolioResearchSignal: { signal: 'avoid' | 'watch' | 'research_further' | 'possible_opportunity'; confidence: number; reasons: string[]; warnings: string[] };
  evidence?: Array<{ id: string; source: 'reddit' | 'stocktwits'; itemType: 'post' | 'comment'; text: string; author?: string; engagementScore?: number; replyCount?: number; createdAt?: string; url?: string }>;
};

export type SourceAnalysis = { summary: string; topics: CommunityTopic[]; bullishThesis: string[]; bearishThesis: string[]; catalysts: string[]; risks: string[]; rumors: string[]; sentiment: { label: 'bullish' | 'bearish' | 'mixed' | 'neutral'; confidence: number } };
export type CombinedAnalysis = SourceAnalysis & { overallSummary: string; sharedThemes: string[]; agreements: string[]; disagreements: string[]; redditOnlyThemes: string[]; stocktwitsOnlyThemes: string[]; contentSentiment: { label: 'bullish' | 'bearish' | 'mixed' | 'neutral'; score: number; confidence: number }; discussionQuality: { score: number; speculationRatio: number; sourceDiversityScore: number }; dataQualityWarnings: string[] };
