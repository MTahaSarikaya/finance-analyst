import type { InvestorProfile, ProfileContradiction, ProfileSummary } from './models';

const horizonCopy: Record<InvestorProfile['horizon'], string> = { under_3_years: 'a shorter horizon', '3_to_7_years': 'a medium-term horizon', '7_plus_years': 'a long-term horizon' };
const objectiveCopy: Record<InvestorProfile['objective'], string> = { growth: 'growth', income: 'income', capital_preservation: 'capital preservation', balanced: 'a balance of growth and stability' };
const riskCopy = ['very cautious', 'cautious', 'measured', 'balanced', 'growth-oriented', 'assertive', 'high-risk'];

export function detectContradictions(profile: InvestorProfile): ProfileContradiction[] {
  const contradictions: ProfileContradiction[] = [];
  if (profile.objective === 'capital_preservation' && profile.riskTolerance >= 5) contradictions.push({ code: 'preservation_high_risk', severity: 'warning', message: 'Capital preservation is paired with a relatively high risk score. Review whether protecting principal or pursuing growth comes first.' });
  if (profile.objective === 'capital_preservation' && ['20_to_35_percent', 'over_35_percent'].includes(profile.drawdownTolerance)) contradictions.push({ code: 'preservation_drawdown', severity: 'warning', message: 'Your drawdown tolerance is wider than usually associated with capital preservation.' });
  if (profile.exclusions.includes('avoid_high_volatility') && profile.riskTolerance >= 5) contradictions.push({ code: 'volatility_conflict', severity: 'attention', message: 'Avoiding high volatility conflicts with a higher risk tolerance. The ranking engine should prioritize the explicit exclusion.' });
  if (profile.liquidityNeed === 'within_month' && profile.horizon === '7_plus_years') contradictions.push({ code: 'liquidity_horizon', severity: 'attention', message: 'You indicated both immediate liquidity needs and a long horizon. Keep near-term funds separate from long-term research ideas.' });
  if (profile.productPreferences.length === 0) contradictions.push({ code: 'no_products', severity: 'attention', message: 'No product preferences are selected, so future ranking should use a broad universe.' });
  return contradictions;
}

export function summarizeProfile(profile: InvestorProfile): ProfileSummary {
  const contradictions = detectContradictions(profile);
  const exclusionText = profile.exclusions.length ? ` with ${profile.exclusions.length} explicit exclusion${profile.exclusions.length === 1 ? '' : 's'}` : '';
  return { headline: `${riskCopy[profile.riskTolerance - 1]} investor · ${objectiveCopy[profile.objective]}`, explanation: `Your profile describes ${horizonCopy[profile.horizon]}, a ${profile.liquidityNeed.replaceAll('_', ' ')} liquidity need, and preferences for ${profile.productPreferences.join(', ')}${exclusionText}. This is a research preference profile, not financial advice.`, normalizedProfile: profile, contradictions };
}
