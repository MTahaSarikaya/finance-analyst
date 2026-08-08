export type InvestmentHorizon = 'under_3_years' | '3_to_7_years' | '7_plus_years';
export type InvestmentObjective = 'growth' | 'income' | 'capital_preservation' | 'balanced';
export type DrawdownTolerance = 'under_5_percent' | '5_to_10_percent' | '10_to_20_percent' | '20_to_35_percent' | 'over_35_percent';
export type LiquidityNeed = 'within_month' | 'within_year' | 'flexible';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type ProductPreference = 'stocks' | 'etfs' | 'funds' | 'bonds' | 'cash_equivalents';
export type ProfileExclusion = 'participation_only' | 'avoid_fx' | 'avoid_high_volatility' | 'avoid_leverage' | 'avoid_sector_concentration';

export interface InvestorProfile {
  version: 1;
  horizon: InvestmentHorizon;
  objective: InvestmentObjective;
  riskTolerance: number;
  drawdownTolerance: DrawdownTolerance;
  liquidityNeed: LiquidityNeed;
  experienceLevel: ExperienceLevel;
  productPreferences: ProductPreference[];
  exclusions: ProfileExclusion[];
  completedAt: string;
}

export interface ProfileContradiction {
  code: string;
  message: string;
  severity: 'attention' | 'warning';
}

export interface ProfileSummary {
  headline: string;
  explanation: string;
  normalizedProfile: InvestorProfile;
  contradictions: ProfileContradiction[];
}

export const defaultProfileDraft: Omit<InvestorProfile, 'completedAt'> = {
  version: 1,
  horizon: '3_to_7_years',
  objective: 'balanced',
  riskTolerance: 4,
  drawdownTolerance: '10_to_20_percent',
  liquidityNeed: 'flexible',
  experienceLevel: 'beginner',
  productPreferences: ['etfs', 'funds'],
  exclusions: [],
};
