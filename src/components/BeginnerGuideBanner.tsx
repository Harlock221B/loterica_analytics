'use client';

import { ArrowRight, Calculator, Dices, Grid3X3, Sparkles, X } from 'lucide-react';

interface BeginnerGuideBannerProps {
  lotteryName: string;
  onGoAnalyzer: () => void;
  onGoGenerator: () => void;
  onGoBudget: () => void;
  onGoVolante: () => void;
  onGoChecker: () => void;
  onDismiss: () => void;
}

export function BeginnerGuideBanner({
  lotteryName,
  onGoAnalyzer,
  onGoGenerator,
  onGoBudget,
  onGoVolante,
  onGoChecker,
  onDismiss,
}: BeginnerGuideBannerProps) {
  return (
    <div className="mb-5 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-sky-50 p-4 shadow-sm dark:border-emerald-500/30 dark:from-emerald-950/30 dark:via-slate-800 dark:to-sky-950/25">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
            <Sparkles className="h-3 w-3" /> Guia Rápido — {lotteryName}
          </span>
          <h2 className="mt-1 text-sm font-extrabold text-slate-900 sm:text-base dark:text-white">
            Primeira vez aqui? Faça seu bolão em 3 passos simples:
          </h2>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
          title="Ocultar este guia"
        >
          <X className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Já sei usar</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/70">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 font-mono text-[11px] text-white">
                1
              </span>
              Escolha ou crie seus jogos
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              Pegue palpites prontos ou deixe o sistema montar um bolão equilibrado para você
              em segundos.
            </p>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onGoGenerator}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
            >
              <Dices className="h-3 w-3" /> Criar Bolão
            </button>
            <button
              type="button"
              onClick={onGoAnalyzer}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Palpites Prontos
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/70">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-700 dark:text-amber-300">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 font-mono text-[11px] text-white">
                2
              </span>
              Divida o valor com a família
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              Descubra quanto cada pessoa paga, gere QR Code Pix e marque quem já acertou a
              parte.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoBudget}
            className="mt-2.5 inline-flex w-fit items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-600"
          >
            <Calculator className="h-3 w-3" /> Dividir Valor &amp; Pix
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/70">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-sky-700 dark:text-sky-300">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 font-mono text-[11px] text-white">
                3
              </span>
              Preencha na lotérica e confira
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              Veja cada jogo desenhado igual ao papel para não errar, e depois confira se
              ganhou.
            </p>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onGoVolante}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-500"
            >
              <Grid3X3 className="h-3 w-3" /> Volante no Papel
            </button>
            <button
              type="button"
              onClick={onGoChecker}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Conferir <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
