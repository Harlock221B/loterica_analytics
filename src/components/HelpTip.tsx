'use client';

import { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface HelpTipProps {
  text: string;
  label?: string;
}

export function HelpTip({ text, label = 'Entenda este número' }: HelpTipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        aria-label={label}
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-56 -translate-x-1/2 rounded-xl border border-slate-200 bg-slate-900 p-2.5 text-left text-[11px] font-normal normal-case leading-snug text-white shadow-xl dark:border-slate-600 dark:bg-slate-950"
        >
          {text}
        </span>
      )}
    </span>
  );
}
