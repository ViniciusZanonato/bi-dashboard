'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('dark');
  const [mounted, setMounted] = useState(false);

  // Carregar tema do localStorage na montagem
  useEffect(() => {
    const stored = localStorage.getItem('amf:theme');
    const systemPreference = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    const savedTheme = (stored as Theme) || systemPreference || 'dark';
    
    setThemeState(savedTheme);
    applyTheme(savedTheme);
    setMounted(true);
  }, []);

  const applyTheme = (newTheme: Theme) => {
    const html = document.documentElement;
    const amfScope = document.querySelector('.amf-scope') as HTMLElement;

    if (newTheme === 'light') {
      html.classList.add('light-mode');
      html.classList.remove('dark-mode');
      if (amfScope) {
        amfScope.classList.add('amf-scope-light');
        amfScope.classList.remove('amf-scope-dark');
      }
    } else {
      html.classList.remove('light-mode');
      html.classList.add('dark-mode');
      if (amfScope) {
        amfScope.classList.remove('amf-scope-light');
        amfScope.classList.add('amf-scope-dark');
      }
    }

    // Atualiza a meta tag de color-scheme em runtime para manter consistência
    // com o Samsung Internet após troca de tema pelo usuário
    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.setAttribute('content', newTheme === 'dark' ? 'dark light' : 'light dark');
    }

    localStorage.setItem('amf:theme', newTheme);
    window.dispatchEvent(new CustomEvent('theme-change', { detail: { theme: newTheme } }));
  };

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setThemeState(newTheme);
    applyTheme(newTheme);
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    applyTheme(newTheme);
  };

  if (!mounted) {
    return <>{children}</>;
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
