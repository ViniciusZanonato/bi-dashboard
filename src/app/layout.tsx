import type { Metadata, Viewport } from 'next';
import { DM_Sans, Instrument_Serif, JetBrains_Mono } from 'next/font/google';
import { TVProvider } from '@/contexts/TVContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import './globals.css';

export const dynamic = 'force-dynamic';

const dmSans = DM_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
  weight: ['300', '400', '500', '600', '700'],
});

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-display',
  weight: '400',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-mono',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: process.env.NEXT_PUBLIC_ORG_NAME ? `BI Comercial — ${process.env.NEXT_PUBLIC_ORG_NAME}` : 'BI Dashboard',
  description: 'Central de inteligência comercial',
};

// Sinaliza ao Samsung Internet (e Chromium em geral) que este site já gerencia
// dark/light internamente — inibe o Force Dark Mode automático que corromperia
// o tema escuro customizado nas TVs Samsung.
export const viewport: Viewport = {
  colorScheme: 'dark light',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // dark-mode aplicado no SSR: evita FOUC e sinaliza o tema escuro antes do JS
    <html
      lang="pt-BR"
      className={`${dmSans.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable} dark-mode`}
    >
      <head>
        {/* Meta tag explícita para Samsung Internet — lida antes do CSS */}
        <meta name="color-scheme" content="dark light" />
      </head>
      <body>
        <ThemeProvider>
          <TVProvider>
            {children}
          </TVProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
