import type { InvestorProfile } from './models';

const STORAGE_KEY = 'kite-investor-profile-v1';

export function readStoredProfile(): InvestorProfile | null {
  if (typeof window === 'undefined') return null;
  try { const value = window.sessionStorage.getItem(STORAGE_KEY); return value ? JSON.parse(value) as InvestorProfile : null; } catch { return null; }
}

export function writeStoredProfile(profile: InvestorProfile): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export function clearStoredProfile(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(STORAGE_KEY);
}
