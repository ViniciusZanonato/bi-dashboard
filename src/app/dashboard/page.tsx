'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';

export default function DashboardIndexPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace('/dashboard/login');
      return;
    }
    // Redirect to the first accessible dashboard
    const first = user.dashboards[0] ?? 'config';
    router.replace(`/dashboard/${first}`);
  }, [isLoading, user, router]);

  return null;
}
