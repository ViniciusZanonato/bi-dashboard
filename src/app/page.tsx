'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import AmfLogo from '@/components/ui/AmfLogo';
import { Loader2 } from 'lucide-react';

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    // Redireciona para extensão por padrão
    router.push('/extensao');
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background">
      <AmfLogo />
      <Loader2 size={28} className="animate-spin text-gold" />
    </div>
  );
}
