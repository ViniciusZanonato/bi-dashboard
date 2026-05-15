'use client';

import React, { useState, useEffect } from 'react';
import AmfLogo from './AmfLogo';
import { Lock, Delete } from 'lucide-react';

interface PinGateProps {
  children: React.ReactNode;
}

export default function PinGate({ children }: PinGateProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      const auth = sessionStorage.getItem('dashboard_auth');
      if (auth !== 'true') return;

      try {
        const response = await fetch('/api/auth/pin', { cache: 'no-store' });
        const session = await response.json().catch(() => null);
        if (session?.ok === true) {
          if (!cancelled) setIsAuthenticated(true);
          return;
        }
      } catch {
        // fall through and require PIN again
      }

      sessionStorage.removeItem('dashboard_auth');
      if (!cancelled) setIsAuthenticated(false);
    };

    setIsHydrated(true);
    void restoreSession();
    return () => { cancelled = true; };
  }, []);

  const validatePin = async (value: string) => {
    setIsChecking(true);
    try {
      const response = await fetch('/api/auth/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: value }),
      });

      if (response.ok) {
        sessionStorage.setItem('dashboard_auth', 'true');
        setIsAuthenticated(true);
        return;
      }

      setError(true);
      setTimeout(() => setPin(''), 500);
    } finally {
      setIsChecking(false);
    }
  };

  const handleKeyPress = (digit: string) => {
    if (pin.length < 4 && !isChecking) {
      const newPin = pin + digit;
      setPin(newPin);
      setError(false);

      if (newPin.length === 4) {
        void validatePin(newPin);
      }
    }
  };

  const handleDelete = () => {
    if (isChecking) return;
    setPin(pin.slice(0, -1));
    setError(false);
  };

  if (!isHydrated) return null;

  if (isAuthenticated) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#0a0a0a]">
      <div className="mb-12">
        <AmfLogo />
      </div>

      <div className={`w-full max-w-xs flex flex-col items-center transition-transform ${error ? 'animate-shake' : ''}`}>
        <div className="flex items-center gap-2 mb-8 text-[#d4af37]">
          <Lock size={18} />
          <span className="text-sm font-medium tracking-widest uppercase">Acesso Restrito</span>
        </div>

        <div className="flex gap-4 mb-12">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`w-4 h-4 rounded-full border-2 transition-all duration-200 ${
                pin.length > i 
                  ? 'bg-[#d4af37] border-[#d4af37] scale-110' 
                  : error 
                    ? 'border-red-500' 
                    : 'border-white/20'
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-4 w-full">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleKeyPress(num.toString())}
              className="aspect-square rounded-full flex items-center justify-center text-xl font-light text-white border border-white/5 bg-white/5 hover:bg-white/10 active:bg-[#d4af37]/20 active:border-[#d4af37]/40 transition-all"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            onClick={() => handleKeyPress('0')}
            className="aspect-square rounded-full flex items-center justify-center text-xl font-light text-white border border-white/5 bg-white/5 hover:bg-white/10 active:bg-[#d4af37]/20 active:border-[#d4af37]/40 transition-all"
          >
            0
          </button>
          <button
            onClick={handleDelete}
            className="aspect-square rounded-full flex items-center justify-center text-white border border-transparent hover:text-red-400 transition-colors"
          >
            <Delete size={24} />
          </button>
        </div>
      </div>
    </div>
  );
}
