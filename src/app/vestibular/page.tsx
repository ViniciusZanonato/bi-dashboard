'use client';

import PinGate from '@/components/ui/PinGate';
import VestibularTVPage from './VestibularTVPage';

function VestibularDecorations() {
  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
      <div className="vestibular-dots absolute top-36 left-8">
        {Array.from({ length: 9 }).map((_, i) => <span key={i} />)}
      </div>
      <div className="vestibular-star-filled absolute top-12 right-28 text-7xl">★</div>
      <div className="vestibular-star-outline absolute top-28 right-14 text-5xl">★</div>
    </div>
  );
}

export default function VestibularPage() {
  return (
    <div className="vestibular-theme">
      <VestibularDecorations />
      <PinGate>
        <VestibularTVPage />
      </PinGate>
    </div>
  );
}
