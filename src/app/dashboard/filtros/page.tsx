'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function DashboardFiltrosRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/config?tab=filtros');
  }, [router]);

  return null;
}
