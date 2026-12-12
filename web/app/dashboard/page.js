'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Dashboard from '@/components/Dashboard';
import SetupNeeded from '@/components/SetupNeeded';
import { supabase, api, isConfigured } from '@/lib/client';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!isConfigured) return undefined;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      if (!data.session) router.replace('/');
      else setUser(data.session.user);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => { if (!session) router.replace('/'); });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  if (!isConfigured) return <SetupNeeded />;
  if (!user) return <main className="wrap"><div className="loading">Loading your picks…</div></main>;
  return <Dashboard call={api} user={user} onSignOut={() => supabase().auth.signOut()} />;
}
