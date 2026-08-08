import { supabase } from '../../lib/supabase';

export async function signInWithEmail(email: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: getEmailRedirectTo(),
      shouldCreateUser: true,
    },
  });

  if (error) {
    throw error;
  }
}

function getEmailRedirectTo() {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return undefined;
}

export async function ensureProfile(userId: string, email?: string) {
  const { data: existingProfile, error: selectError } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (selectError) {
    throw selectError;
  }

  if (existingProfile) {
    return;
  }

  const { error: insertError } = await supabase.from('profiles').insert({
    id: userId,
    full_name: email?.split('@')[0] ?? null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });

  if (insertError) {
    throw insertError;
  }
}
