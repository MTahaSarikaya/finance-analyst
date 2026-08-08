import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { supabase } from '../../lib/supabase';
import { ensureProfile } from './authApi';

const AUTH_BYPASSED_FOR_DEV = true;

type AuthSessionContextValue = {
  isLoading: boolean;
  session: Session | null;
  signOut: () => Promise<void>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AuthSessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (AUTH_BYPASSED_FOR_DEV) {
      setSession(null);
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!isMounted) {
          return;
        }

        setSession(data.session);

        if (data.session?.user) {
          await ensureProfile(data.session.user.id, data.session.user.email);
        }
      })
      .catch((error) => {
        console.warn('Unable to restore auth session', error);
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);

      if (nextSession?.user) {
        ensureProfile(nextSession.user.id, nextSession.user.email).catch((error) => {
          console.warn('Unable to ensure profile', error);
        });
      }
    });

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({
      isLoading,
      session,
      signOut: async () => {
        if (AUTH_BYPASSED_FOR_DEV) {
          setSession(null);
          return;
        }

        await supabase.auth.signOut();
        setSession(null);
      },
    }),
    [isLoading, session],
  );

  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession() {
  const context = useContext(AuthSessionContext);

  if (!context) {
    throw new Error('useAuthSession must be used inside AuthSessionProvider');
  }

  return context;
}
