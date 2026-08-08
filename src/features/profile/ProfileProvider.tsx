'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { clearStoredProfile, readStoredProfile, writeStoredProfile } from '@/src/lib/profile/storage';
import { defaultProfileDraft, type InvestorProfile, type ProfileSummary } from '@/src/lib/profile/models';
import { summarizeProfile } from '@/src/lib/profile/logic';
import { ProfileWizard } from './ProfileWizard';

interface ProfileContextValue {
  profile: InvestorProfile | null;
  summary: ProfileSummary | null;
  openWizard: () => void;
  resetProfile: () => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<InvestorProfile | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  useEffect(() => setProfile(readStoredProfile()), []);
  const summary = useMemo(() => profile ? summarizeProfile(profile) : null, [profile]);
  const saveProfile = (nextProfile: InvestorProfile) => { setProfile(nextProfile); writeStoredProfile(nextProfile); setWizardOpen(false); };
  const resetProfile = () => { setProfile(null); clearStoredProfile(); setWizardOpen(false); };
  const value = useMemo(() => ({ profile, summary, openWizard: () => setWizardOpen(true), resetProfile }), [profile, summary]);
  return <ProfileContext.Provider value={value}>{children}<ProfileWizard open={wizardOpen} initialProfile={profile ?? { ...defaultProfileDraft, completedAt: new Date().toISOString() }} onClose={() => setWizardOpen(false)} onComplete={saveProfile} onReset={resetProfile} /></ProfileContext.Provider>;
}

export function useInvestorProfile() { const context = useContext(ProfileContext); if (!context) throw new Error('useInvestorProfile must be used inside ProfileProvider'); return context; }
