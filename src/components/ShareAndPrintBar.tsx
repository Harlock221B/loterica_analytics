'use client';

import { useState } from 'react';
import { Check, Copy, Printer } from 'lucide-react';
import { formatWhatsAppShareText } from '@/lib/storage';
import type { GeneratedBolao, Participant } from '@/lib/types';

interface ShareAndPrintBarProps {
  activeBolao: GeneratedBolao | null;
  participants: Participant[];
  compact?: boolean;
}

export function ShareAndPrintBar({
  activeBolao,
  participants,
  compact = false,
}: ShareAndPrintBarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyWhatsApp = async () => {
    if (!activeBolao) return;
    const text = formatWhatsAppShareText(activeBolao, participants);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2600);
  };

  const handlePrint = () => {
    if (!activeBolao) return;
    window.print();
  };

  const disabled = !activeBolao;

  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={handleCopyWhatsApp}
        className={`inline-flex items-center gap-1.5 rounded-xl border font-semibold transition-all ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${
          disabled
            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
            : copied
            ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25'
        }`}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Copiado!' : 'WhatsApp'}
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={handlePrint}
        className={`inline-flex items-center gap-1.5 rounded-xl border font-semibold transition-all ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${
          disabled
            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
            : 'border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-400 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25'
        }`}
      >
        <Printer className="h-3.5 w-3.5" />
        Imprimir / PDF
      </button>
    </div>
  );
}
