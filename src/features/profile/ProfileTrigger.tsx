'use client';

import { UserRound } from 'lucide-react';
import { useInvestorProfile } from './ProfileProvider';

export function ProfileTrigger() { const { profile, openWizard } = useInvestorProfile(); return <button className="profile-trigger" onClick={openWizard}><UserRound size={14} />{profile ? 'Profile ready' : 'Set your profile'}</button>; }
