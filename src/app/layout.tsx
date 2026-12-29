import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'MegaBolão Analytics | Mega-Sena, Virada, Quina, Lotofácil & Analisador',
  description:
    'Análise estatística histórica da Mega-Sena, Mega da Virada 2026, Quina e Lotofácil, sequências sugeridas, Raio-X analisador de probabilidades, gerador combinatório otimizado e espelho fiel do volante da Caixa.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-[#f3f6f8] font-sans text-slate-900 antialiased transition-colors duration-200 selection:bg-emerald-200 selection:text-emerald-950 dark:bg-slate-900 dark:text-slate-100 dark:selection:bg-emerald-500/30 dark:selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}
