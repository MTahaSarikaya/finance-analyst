import { McpResearchRepository } from './repository';
export const researchRepository = new McpResearchRepository();
export const getAssetResearchBrief = (symbol: string, companyName = '') => researchRepository.getAssetResearchBrief(symbol, companyName);
export const getCommunityAnalysis = (symbol: string, forceRefresh = false, companyName = '') => researchRepository.getCommunityAnalysis(symbol, forceRefresh, companyName);
export * from './models';
