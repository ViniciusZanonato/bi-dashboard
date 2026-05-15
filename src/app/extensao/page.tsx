'use client';

import PinGate from '@/components/ui/PinGate';
import ExtensaoTVPage from './ExtensaoTVPage';

function ExtensaoDecorations() {
  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
      <div className="extensao-dots absolute top-36 left-8">
        {Array.from({ length: 9 }).map((_, i) => <span key={i} />)}
      </div>
      <div className="extensao-diamond-filled absolute top-10 right-24 text-7xl">◆</div>
      <div className="extensao-diamond-outline absolute top-28 right-12 text-5xl">◆</div>
      <div className="extensao-diamond-gold absolute bottom-24 right-20 text-6xl">◆</div>
      <div className="extensao-dots absolute bottom-32 left-10">
        {Array.from({ length: 9 }).map((_, i) => <span key={i} />)}
      </div>
    </div>
  );
}

export default function ExtensaoPage() {
  return (
    <div className="extensao-theme">
      <ExtensaoDecorations />
      <PinGate>
        <ExtensaoTVPage />
      </PinGate>
    </div>
  );
}
