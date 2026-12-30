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
  title: 'MegaBolão Analytics | Mega-Sena, +Milionária, Quina & Lotofácil',
  description:
    'Análise simples e completa da Mega-Sena, Mega da Virada, +Milionária (com Trevos), Quina e Lotofácil. Palpites prontos, Raio-X, divisão de bolão com Pix e volante igual ao papel.',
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
