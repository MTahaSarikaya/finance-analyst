import type { Asset } from '@/src/lib/assets';
import type { InvestorProfile, ProfileContradiction } from '@/src/lib/profile/models';

export type SuitabilityBand = 'strong_fit' | 'potential_fit' | 'mixed_fit' | 'low_fit' | 'insufficient_data' | 'no_profile';

export interface CommunityRiskSignal {
  score: number;
  confidence: number;
  label: 'calm' | 'mixed' | 'elevated';
}

export interface RankingWeights {
  risk: number;
  horizon: number;
  liquidity: number;
  drawdown: number;
  experience: number;
  product: number;
  fee: number;
  returnProfile: number;
  communityRisk: number;
}

export interface SuitabilityRankingOptions {
  weights?: Partial<RankingWeights>;
  communityRisk?: CommunityRiskSignal;
}

export interface FactorContribution {
  factor: keyof RankingWeights;
  label: string;
  score: number;
  weight: number;
  contribution: number;
}

export interface AssetSuitability {
  symbol: string;
  suitabilityScore: number | null;
  suitabilityBand: SuitabilityBand;
  matchReasons: string[];
  mismatchReasons: string[];
  cautionFlags: string[];
  influentialFactors: FactorContribution[];
  dataQuality: 'complete' | 'partial' | 'insufficient';
  profileAvailable: boolean;
  profileContradictions: ProfileContradiction[];
}

export interface SuitabilityRanking {
  asset: Asset;
  result: AssetSuitability;
}

export interface RankingEngineInput {
  asset: Asset;
  profile: InvestorProfile | null;
  options?: SuitabilityRankingOptions;
}
