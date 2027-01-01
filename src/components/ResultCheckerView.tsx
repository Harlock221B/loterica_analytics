'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  Check,
  CheckCircle2,
  Clover,
  Copy,
  DollarSign,
  Download,
  FileText,
  Filter,
  Layers,
  RotateCcw,
  Search,
  SearchCheck,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { checkBolaoResults, formatBRL, getLotterySpec } from '@/lib/bolaoRules';
import { parseManualGamesText } from '@/lib/manualImport';
import {
  compareResultAcrossBoloes,
  compareResultWithSystemSuggestions,
} from '@/lib/resultComparator';
import { formatPad2 } from '@/lib/storage';
import type {
  GameCheckResult,
  GeneratedBolao,
  GeneratedGame,
  HistoricalApiResponse,
  HistoricalStats,
  LotteryType,
  MaisMilionariaTotals,
  MegaSenaDraw,
  Participant,
} from '@/lib/types';

type CompareMode = 'all' | 'single' | 'suggestions';

interface ResultCheckerViewProps {
  lottery: LotteryType;
  activeBolao: GeneratedBolao | null;
  savedBoloes: GeneratedBolao[];
  stats: HistoricalStats;
  specialMode: boolean;
  allDraws: MegaSenaDraw[];
  latestDraw: MegaSenaDraw | null;
  specialDraws: MegaSenaDraw[];
  participants: Participant[];
  participantsByBolao: Record<string, Participant[]>;
  onSelectBolao: (id: string) => void;
  onRefreshApi: () => Promise<HistoricalApiResponse | null>;
  refreshing: boolean;
}

const DEFAULT_PRIZE_VALUES: Record<LotteryType, Record<string, number>> = {
  megasena: { sena: 0, quina: 0, quadra: 0 },
  quina: { quina: 0, quadra: 0, terno: 0, duque: 0 },
  lotofacil: { loto15: 0, loto14: 0, loto13: 30, loto12: 12, loto11: 6 },
  maismilionaria: {
    mm1: 0,
    mm2: 0,
    mm3: 0,
    mm4: 0,
    mm5: 0,
    mm6: 0,
    mm7: 50,
    mm8: 24,
    mm9: 12,
    mm10: 6,
  },
};

function getTierBadgeClass(tier: GameCheckResult['tier'], isQuina: boolean): string {
  if (
    tier === 'sena' ||
    tier === 'loto15' ||
    tier === 'mm1' ||
    tier === 'mm2' ||
    (isQuina && tier === 'quina')
  ) {
    return 'bg-amber-500 text-white';
  }
  if (tier === 'loto14' || tier === 'mm3' || tier === 'mm4') {
    return 'bg-purple-600 text-white';
  }
  if (
    tier === 'quina' ||
    tier === 'loto13' ||
    tier === 'mm5' ||
    tier === 'mm6' ||
    (isQuina && tier === 'quadra')
  ) {
    return 'bg-emerald-600 text-white';
  }
  if (
    tier === 'quadra' ||
    tier === 'terno' ||
    tier === 'loto12' ||
    tier === 'mm7' ||
    tier === 'mm8'
  ) {
    return 'bg-sky-600 text-white';
  }
  if (tier === 'duque' || tier === 'loto11' || tier === 'mm9' || tier === 'mm10') {
    return 'bg-indigo-600 text-white';
  }
  return 'bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-400';
}

function getTierRowClass(tier: GameCheckResult['tier'], isQuina: boolean): string {
  if (
    tier === 'sena' ||
    tier === 'loto15' ||
    tier === 'mm1' ||
    tier === 'mm2' ||
    (isQuina && tier === 'quina')
  ) {
    return 'border-amber-400 bg-amber-50 dark:bg-amber-500/15';
  }
  if (tier === 'loto14' || tier === 'mm3' || tier === 'mm4') {
    return 'border-purple-400 bg-purple-50 dark:bg-purple-500/15';
  }
  if (
    tier === 'quina' ||
    tier === 'loto13' ||
    tier === 'mm5' ||
    tier === 'mm6' ||
    (isQuina && tier === 'quadra')
  ) {
    return 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/15';
  }
  if (
    tier === 'quadra' ||
    tier === 'terno' ||
    tier === 'loto12' ||
    tier === 'mm7' ||
    tier === 'mm8'
  ) {
    return 'border-sky-300 bg-sky-50 dark:bg-sky-500/10';
  }
  if (tier === 'duque' || tier === 'loto11' || tier === 'mm9' || tier === 'mm10') {
    return 'border-indigo-300 bg-indigo-50 dark:bg-indigo-500/10';
  }
  return 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800';
}

function getTierLabel(res: GameCheckResult): string {
  if (res.tier === 'sena') return 'SENA!';
  if (res.tier === 'quina') return 'QUINA!';
  if (res.tier === 'quadra') return 'QUADRA!';
  if (res.tier === 'terno') return 'TERNO!';
  if (res.tier === 'duque') return 'DUQUE!';
  if (res.tier === 'loto15') return '15 ACERTOS!';
  if (res.tier === 'loto14') return '14 ACERTOS!';
  if (res.tier === 'loto13') return '13 ACERTOS!';
  if (res.tier === 'loto12') return '12 ACERTOS!';
  if (res.tier === 'loto11') return '11 ACERTOS!';
  if (res.tier.startsWith('mm')) {
    return `FAIXA ${res.tier.slice(2)} (${res.hits}+${res.trevoHits ?? 0}T)!`;
  }
  return 'Sem prêmio';
}

function PrizeSummaryCards({
  lottery,
  winningCount,
  totalGames,
  totals,
}: {
  lottery: LotteryType;
  winningCount: number;
  totalGames: number;
  totals: {
    totalSenas: number;
    totalQuinas: number;
    totalQuadras: number;
    totalTernos: number;
    totalDuques: number;
    totalLoto15: number;
    totalLoto14: number;
    totalLoto13: number;
    totalLoto12: number;
    totalLoto11: number;
    maismilionariaTotals: MaisMilionariaTotals;
  };
}) {
  if (lottery === 'maismilionaria') {
    const m = totals.maismilionariaTotals;
    const f1f2 = m.f1 + m.f2;
    const f3f4 = m.f3 + m.f4;
    const f5f6 = m.f5 + m.f6;
    const f7f8 = m.f7 + m.f8;
    const f9f10 = m.f9 + m.f10;
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15">
          <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300">
            <Trophy className="h-3.5 w-3.5" /> 6 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {f1f2}
          </div>
          <div className="text-[10px] text-amber-800/80 dark:text-amber-200/80">
            {m.f1}x 6+2T · {m.f2}x 6+1/0
          </div>
        </div>
        <div className="rounded-2xl border border-purple-300 bg-purple-50 p-3.5 shadow-sm dark:border-purple-500/40 dark:bg-purple-500/15">
          <div className="text-[11px] font-bold uppercase text-purple-800 dark:text-purple-300">
            5 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {f3f4}
          </div>
          <div className="text-[10px] text-purple-800/80 dark:text-purple-200/80">
            {m.f3}x 5+2T · {m.f4}x 5+1/0
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15">
          <div className="text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
            4 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {f5f6}
          </div>
          <div className="text-[10px] text-emerald-800/80 dark:text-emerald-200/80">
            {m.f5}x 4+2T · {m.f6}x 4+1/0
          </div>
        </div>
        <div className="rounded-2xl border border-sky-300 bg-sky-50 p-3.5 shadow-sm dark:border-sky-500/40 dark:bg-sky-500/15">
          <div className="text-[11px] font-bold uppercase text-sky-800 dark:text-sky-300">
            3 + Trevo
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {f7f8}
          </div>
          <div className="text-[10px] text-sky-800/80 dark:text-sky-200/80">
            {m.f7}x 3+2T · {m.f8}x 3+1T
          </div>
        </div>
        <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-3.5 shadow-sm dark:border-indigo-500/40 dark:bg-indigo-500/15">
          <div className="text-[11px] font-bold uppercase text-indigo-800 dark:text-indigo-300">
            2 + Trevo
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {f9f10}
          </div>
          <div className="text-[10px] text-indigo-800/80 dark:text-indigo-200/80">
            {m.f9}x 2+2T · {m.f10}x 2+1T
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
            Premiados
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {winningCount}/{totalGames}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            10 faixas oficiais
          </div>
        </div>
      </div>
    );
  }

  if (lottery === 'lotofacil') {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15">
          <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300">
            <Trophy className="h-3.5 w-3.5" /> 15 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalLoto15}
          </div>
        </div>
        <div className="rounded-2xl border border-purple-300 bg-purple-50 p-3.5 shadow-sm dark:border-purple-500/40 dark:bg-purple-500/15">
          <div className="text-[11px] font-bold uppercase text-purple-800 dark:text-purple-300">
            14 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalLoto14}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15">
          <div className="text-[11px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
            13 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalLoto13}
          </div>
        </div>
        <div className="rounded-2xl border border-sky-300 bg-sky-50 p-3.5 shadow-sm dark:border-sky-500/40 dark:bg-sky-500/15">
          <div className="text-[11px] font-bold uppercase text-sky-800 dark:text-sky-300">
            12 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalLoto12}
          </div>
        </div>
        <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-3.5 shadow-sm dark:border-indigo-500/40 dark:bg-indigo-500/15">
          <div className="text-[11px] font-bold uppercase text-indigo-800 dark:text-indigo-300">
            11 Acertos
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalLoto11}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
            Premiados
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {winningCount}/{totalGames}
          </div>
        </div>
      </div>
    );
  }

  if (lottery === 'quina') {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-800 dark:text-amber-300">
            <Trophy className="h-4 w-4" /> Quinas (5)
          </div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalQuinas}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
            <Award className="h-4 w-4" /> Quadras (4)
          </div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalQuadras}
          </div>
        </div>
        <div className="rounded-2xl border border-sky-300 bg-sky-50 p-4 shadow-sm dark:border-sky-500/40 dark:bg-sky-500/15">
          <div className="text-xs font-bold uppercase text-sky-800 dark:text-sky-300">
            Ternos (3)
          </div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalTernos}
          </div>
        </div>
        <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-4 shadow-sm dark:border-indigo-500/40 dark:bg-indigo-500/15">
          <div className="text-xs font-bold uppercase text-indigo-800 dark:text-indigo-300">
            Duques (2)
          </div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
            {totals.totalDuques}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            Premiados (2+)
          </div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
            {winningCount}/{totalGames}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-800 dark:text-amber-300">
          <Trophy className="h-4 w-4" /> Senas (6)
        </div>
        <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
          {totals.totalSenas}
        </div>
      </div>
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
          <Award className="h-4 w-4" /> Quinas (5)
        </div>
        <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
          {totals.totalQuinas}
        </div>
      </div>
      <div className="rounded-2xl border border-sky-300 bg-sky-50 p-4 shadow-sm dark:border-sky-500/40 dark:bg-sky-500/15">
        <div className="text-xs font-bold uppercase text-sky-800 dark:text-sky-300">
          Quadras (4)
        </div>
        <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
          {totals.totalQuadras}
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
          Jogos Premiados
        </div>
        <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
          {winningCount}/{totalGames}
        </div>
      </div>
    </div>
  );
}

function GameHitRow({
  label,
  subLabel,
  res,
  drawnSet,
  drawnTrevosSet,
  specDrawnBalls,
  isQuina,
  isMaisMilionaria,
}: {
  label: string;
  subLabel?: string;
  res: GameCheckResult;
  drawnSet: Set<number>;
  drawnTrevosSet: Set<number>;
  specDrawnBalls: number;
  isQuina: boolean;
  isMaisMilionaria: boolean;
}) {
  return (
    <div
      className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 shadow-sm sm:flex-row sm:items-center ${getTierRowClass(
        res.tier,
        isQuina
      )}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="mr-1.5 flex flex-col">
          <span className="font-mono text-xs font-extrabold text-slate-700 dark:text-amber-300">
            {label}
          </span>
          {subLabel && (
            <span className="max-w-[170px] truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
              {subLabel}
            </span>
          )}
        </div>
        {res.dezenas.map((n) => {
          const hit = drawnSet.has(n);
          return (
            <span
              key={n}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-extrabold ${
                hit
                  ? 'bg-gradient-to-b from-amber-400 to-amber-600 text-white shadow ring-2 ring-amber-200'
                  : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-700'
              }`}
            >
              {formatPad2(n)}
            </span>
          );
        })}
        {isMaisMilionaria && res.trevos && res.trevos.length > 0 && (
          <div className="ml-1 flex items-center gap-1 rounded-full bg-sky-100/80 px-2 py-1 dark:bg-sky-900/40">
            <Clover className="h-3 w-3 text-sky-700 dark:text-sky-300" />
            {res.trevos.map((t) => {
              const tHit = drawnTrevosSet.has(t);
              return (
                <span
                  key={t}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-extrabold ${
                    tHit
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'bg-white text-slate-500 ring-1 ring-sky-200 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {t}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
          {res.hits} {res.hits === 1 ? 'acerto' : 'acertos'}
          {isMaisMilionaria ? ` + ${res.trevoHits ?? 0}T` : ''}
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 font-bold uppercase ${getTierBadgeClass(
            res.tier,
            isQuina
          )}`}
        >
          {getTierLabel(res)}
        </span>
        {res.tier !== 'none' &&
          res.dezenas.length > specDrawnBalls &&
          !res.tier.startsWith('mm') && (
            <span className="font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
              (
              {res.multipliers.lotofacil
                ? [
                    res.multipliers.lotofacil.acertos15 > 0
                      ? `${res.multipliers.lotofacil.acertos15}x15`
                      : '',
                    res.multipliers.lotofacil.acertos14 > 0
                      ? `${res.multipliers.lotofacil.acertos14}x14`
                      : '',
                    res.multipliers.lotofacil.acertos13 > 0
                      ? `${res.multipliers.lotofacil.acertos13}x13`
                      : '',
                    res.multipliers.lotofacil.acertos12 > 0
                      ? `${res.multipliers.lotofacil.acertos12}x12`
                      : '',
                    res.multipliers.lotofacil.acertos11 > 0
                      ? `${res.multipliers.lotofacil.acertos11}x11`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                : [
                    res.multipliers.senas > 0 ? `${res.multipliers.senas}S` : '',
                    res.multipliers.quinas > 0 ? `${res.multipliers.quinas}Q` : '',
                    res.multipliers.quadras > 0 ? `${res.multipliers.quadras}Qd` : '',
                    res.multipliers.ternos > 0 ? `${res.multipliers.ternos}T` : '',
                    res.multipliers.duques > 0 ? `${res.multipliers.duques}D` : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
              )
            </span>
          )}
      </div>
    </div>
  );
}

export function ResultCheckerView({
  lottery,
  activeBolao,
  savedBoloes,
  stats,
  specialMode,
  allDraws,
  latestDraw,
  specialDraws,
  participants,
  participantsByBolao,
  onSelectBolao,
  onRefreshApi,
  refreshing,
}: ResultCheckerViewProps) {
  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const isMaisMilionaria = lottery === 'maismilionaria';

  const [compareMode, setCompareMode] = useState<CompareMode>(
    savedBoloes.length > 0 ? 'all' : 'suggestions'
  );
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>(
    latestDraw?.dezenas ?? []
  );
  const [selectedTrevos, setSelectedTrevos] = useState<number[]>(
    latestDraw?.trevos ?? [1, 2]
  );
  const [manualInput, setManualInput] = useState('');
  const [concursoSearch, setConcursoSearch] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>(
    latestDraw
      ? `Último concurso carregado (#${latestDraw.concurso})`
      : `Digite ou clique nas ${spec.drawnBalls} dezenas`
  );
  const [prizeValues, setPrizeValues] = useState<Record<string, number>>(
    DEFAULT_PRIZE_VALUES[lottery]
  );
  const [copiedRateio, setCopiedRateio] = useState(false);

  const [sortByHits, setSortByHits] = useState(true);
  const [onlyWinners, setOnlyWinners] = useState(false);
  const [selectedSingleBolaoId, setSelectedSingleBolaoId] = useState<string>(
    activeBolao?.id ?? savedBoloes[0]?.id ?? ''
  );

  // Estado para comparar jogos avulsos colados na hora
  const [adhocText, setAdhocText] = useState('');

  useEffect(() => {
    setSelectedNumbers(latestDraw?.dezenas ?? []);
    if (isMaisMilionaria) {
      setSelectedTrevos(latestDraw?.trevos ?? [1, 2]);
    }
    setManualInput('');
    setConcursoSearch('');
    setSearchError(null);
    setPrizeValues(DEFAULT_PRIZE_VALUES[lottery]);
    setAdhocText('');
    setSourceLabel(
      latestDraw
        ? `Último concurso ${spec.name} (#${latestDraw.concurso})`
        : `Digite ou clique nas ${spec.drawnBalls} dezenas`
    );
  }, [lottery, isMaisMilionaria, latestDraw, spec.name, spec.drawnBalls]);

  useEffect(() => {
    if (activeBolao?.id) {
      setSelectedSingleBolaoId(activeBolao.id);
    } else if (savedBoloes[0]?.id) {
      setSelectedSingleBolaoId(savedBoloes[0].id);
    }
  }, [activeBolao?.id, savedBoloes]);

  useEffect(() => {
    if (savedBoloes.length === 0 && compareMode !== 'suggestions') {
      setCompareMode('suggestions');
    }
  }, [savedBoloes.length, compareMode]);

  const toggleTrevo = (t: number) => {
    setSourceLabel('Seleção manual');
    setSelectedTrevos((prev) => {
      if (prev.includes(t)) return prev.filter((x) => x !== t);
      if (prev.length >= 2) return prev;
      return [...prev, t].sort((a, b) => a - b);
    });
  };

  const toggleNumber = (num: number) => {
    setSourceLabel('Seleção manual');
    setSelectedNumbers((prev) => {
      if (prev.includes(num)) return prev.filter((n) => n !== num);
      if (prev.length >= spec.drawnBalls) return prev;
      return [...prev, num].sort((a, b) => a - b);
    });
  };

  const applyManualText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsed = manualInput
      .split(/[\s,;.\-·|/]+/)
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls);
    const unique = Array.from(new Set(parsed))
      .slice(0, spec.drawnBalls)
      .sort((a, b) => a - b);
    if (unique.length === 0) return;
    setSelectedNumbers(unique);
    setSourceLabel(`Resultado digitado (${unique.length}/${spec.drawnBalls})`);
    setSearchError(null);
  };

  const handleSearchConcurso = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    const num = Number.parseInt(concursoSearch.trim(), 10);
    if (!Number.isInteger(num) || num <= 0) {
      setSearchError('Digite um número de concurso válido.');
      return;
    }
    const found = allDraws.find((d) => d.concurso === num);
    if (!found) {
      setSearchError(`Concurso #${num} não encontrado no histórico carregado da ${spec.name}.`);
      return;
    }
    setSelectedNumbers([...found.dezenas].sort((a, b) => a - b));
    if (isMaisMilionaria && found.trevos) {
      setSelectedTrevos([...found.trevos].sort((a, b) => a - b));
    }
    setSourceLabel(
      `Concurso #${found.concurso}${found.data ? ` (${found.data.split('-').reverse().join('/')})` : ''}`
    );
  };

  const handleLoadLatest = async () => {
    const fresh = await onRefreshApi();
    const targetDraw =
      fresh && fresh.draws.length > 0
        ? fresh.draws[fresh.draws.length - 1]
        : latestDraw;
    if (targetDraw) {
      setSelectedNumbers([...targetDraw.dezenas].sort((a, b) => a - b));
      if (isMaisMilionaria && targetDraw.trevos) {
        setSelectedTrevos([...targetDraw.trevos].sort((a, b) => a - b));
      }
      setSourceLabel(
        `Concurso #${targetDraw.concurso}${targetDraw.data ? ` (${targetDraw.data.split('-').reverse().join('/')})` : ''}`
      );
      setSearchError(null);
    }
  };

  const singleBolao = useMemo(
    () =>
      savedBoloes.find((b) => b.id === selectedSingleBolaoId) ??
      activeBolao ??
      savedBoloes[0] ??
      null,
    [savedBoloes, selectedSingleBolaoId, activeBolao]
  );

  const singleParticipants = useMemo(() => {
    if (!singleBolao) return participants;
    return participantsByBolao[singleBolao.id] ?? participants;
  }, [singleBolao, participantsByBolao, participants]);

  // Relatório consolidado: todos os bolões salvos
  const multiReport = useMemo(() => {
    if (savedBoloes.length === 0 || selectedNumbers.length === 0) return null;
    return compareResultAcrossBoloes(
      savedBoloes,
      selectedNumbers,
      lottery,
      isMaisMilionaria ? selectedTrevos : []
    );
  }, [savedBoloes, selectedNumbers, selectedTrevos, isMaisMilionaria, lottery]);

  // Relatório de 1 bolão (com rateio)
  const summary = useMemo(() => {
    if (!singleBolao || selectedNumbers.length === 0) return null;
    return checkBolaoResults(
      singleBolao.games,
      selectedNumbers,
      lottery,
      isMaisMilionaria ? selectedTrevos : []
    );
  }, [singleBolao, selectedNumbers, selectedTrevos, isMaisMilionaria, lottery]);

  // Comparação contra os palpites prontos do sistema
  const suggestionsReport = useMemo(() => {
    if (compareMode !== 'suggestions' || selectedNumbers.length === 0 || stats.totalDraws === 0) {
      return null;
    }
    return compareResultWithSystemSuggestions(
      stats,
      allDraws,
      selectedNumbers,
      lottery,
      isMaisMilionaria ? selectedTrevos : [],
      { k: spec.minNumbersPerGame, specialMode, seed: 2026 }
    );
  }, [
    compareMode,
    selectedNumbers,
    selectedTrevos,
    stats,
    allDraws,
    lottery,
    isMaisMilionaria,
    spec.minNumbersPerGame,
    specialMode,
  ]);

  // Comparação de jogos avulsos colados na hora
  const adhocComparison = useMemo(() => {
    if (!adhocText.trim() || selectedNumbers.length === 0) return null;
    const parsed = parseManualGamesText(adhocText, lottery);
    if (parsed.validGames.length === 0) return { parsed, summary: null };
    const pseudoGames: GeneratedGame[] = parsed.validGames.map((dezenas, idx) => ({
      id: `adhoc-${idx + 1}`,
      index: idx + 1,
      dezenas,
      ...(isMaisMilionaria && parsed.validTrevos?.[idx]
        ? { trevos: parsed.validTrevos[idx] }
        : {}),
      sum: 0,
      evens: 0,
      odds: 0,
      above31: 0,
      maxRowCount: 0,
      maxConsecutive: 0,
      maxOverlapWithOthers: 0,
      relaxedOverlapUsed: 0,
      usedFallbackRelaxation: false,
    }));
    const check = checkBolaoResults(
      pseudoGames,
      selectedNumbers,
      lottery,
      isMaisMilionaria ? selectedTrevos : []
    );
    return { parsed, summary: check };
  }, [adhocText, selectedNumbers, selectedTrevos, lottery, isMaisMilionaria]);

  const recentDraws = useMemo(() => [...allDraws].slice(-20).reverse(), [allDraws]);
  const drawnSet = useMemo(() => new Set(selectedNumbers), [selectedNumbers]);
  const drawnTrevosSet = useMemo(
    () => new Set(isMaisMilionaria ? selectedTrevos : []),
    [isMaisMilionaria, selectedTrevos]
  );

  // Cálculo do Rateio de Prêmios (modo 1 bolão)
  const totalPrizeGross = useMemo(() => {
    if (!summary) return 0;
    if (isMaisMilionaria && summary.maismilionariaTotals) {
      const m = summary.maismilionariaTotals;
      return (
        m.f1 * (prizeValues.mm1 ?? 0) +
        m.f2 * (prizeValues.mm2 ?? 0) +
        m.f3 * (prizeValues.mm3 ?? 0) +
        m.f4 * (prizeValues.mm4 ?? 0) +
        m.f5 * (prizeValues.mm5 ?? 0) +
        m.f6 * (prizeValues.mm6 ?? 0) +
        m.f7 * (prizeValues.mm7 ?? 0) +
        m.f8 * (prizeValues.mm8 ?? 0) +
        m.f9 * (prizeValues.mm9 ?? 0) +
        m.f10 * (prizeValues.mm10 ?? 0)
      );
    }
    if (isLotofacil) {
      return (
        (summary.totalLoto15 ?? 0) * (prizeValues.loto15 ?? 0) +
        (summary.totalLoto14 ?? 0) * (prizeValues.loto14 ?? 0) +
        (summary.totalLoto13 ?? 0) * (prizeValues.loto13 ?? 0) +
        (summary.totalLoto12 ?? 0) * (prizeValues.loto12 ?? 0) +
        (summary.totalLoto11 ?? 0) * (prizeValues.loto11 ?? 0)
      );
    }
    if (isQuina) {
      return (
        summary.totalQuinas * (prizeValues.quina ?? 0) +
        summary.totalQuadras * (prizeValues.quadra ?? 0) +
        summary.totalTernos * (prizeValues.terno ?? 0) +
        summary.totalDuques * (prizeValues.duque ?? 0)
      );
    }
    return (
      summary.totalSenas * (prizeValues.sena ?? 0) +
      summary.totalQuinas * (prizeValues.quina ?? 0) +
      summary.totalQuadras * (prizeValues.quadra ?? 0)
    );
  }, [summary, isMaisMilionaria, isLotofacil, isQuina, prizeValues]);

  const netProfit = singleBolao ? totalPrizeGross - singleBolao.totalCost : 0;
  const prizePerQuota =
    singleBolao && singleBolao.quotasCount > 0
      ? totalPrizeGross / singleBolao.quotasCount
      : 0;

  const handleCopyRateio = async () => {
    if (!singleBolao || !summary) return;
    const lines = [
      `🎉 *RESULTADO DO BOLÃO: ${singleBolao.name}*`,
      `📋 ${sourceLabel}`,
      `🎱 Dezenas: ${selectedNumbers.map(formatPad2).join(' - ')}${
        isMaisMilionaria ? ` | 🍀 Trevos: ${selectedTrevos.join(' - ')}` : ''
      }`,
      `🏆 Jogos premiados: ${summary.winningGamesCount}/${singleBolao.games.length}`,
      `💰 Prêmio total: *${formatBRL(totalPrizeGross)}*`,
      `📊 Saldo líquido: ${netProfit >= 0 ? '+' : ''}${formatBRL(netProfit)}`,
      `🎟️ Valor por cota (${singleBolao.quotasCount} cotas): *${formatBRL(prizePerQuota)}*`,
    ];
    if (singleParticipants.length > 0 && totalPrizeGross > 0) {
      lines.push('');
      lines.push('👨‍👩‍👧‍👦 *RATEIO POR PARTICIPANTE*');
      singleParticipants.forEach((p) => {
        lines.push(`• ${p.name} (${p.quotas}x): *${formatBRL(p.quotas * prizePerQuota)}*`);
      });
    }
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedRateio(true);
    setTimeout(() => setCopiedRateio(false), 2400);
  };

  const ballSelectedClass = isMaisMilionaria
    ? 'bg-gradient-to-b from-sky-500 to-sky-700 text-white'
    : isLotofacil
    ? 'bg-gradient-to-b from-purple-500 to-purple-700 text-white'
    : isQuina
    ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 text-white'
    : 'bg-gradient-to-b from-amber-400 to-amber-600 text-white';

  const missingCount = Math.max(0, spec.drawnBalls - selectedNumbers.length);
  const missingTrevos = isMaisMilionaria ? Math.max(0, 2 - selectedTrevos.length) : 0;
  const isResultComplete = missingCount === 0 && missingTrevos === 0;

  const filteredAllGames = useMemo(() => {
    if (!multiReport) return [];
    let list = [...multiReport.allGames];
    if (onlyWinners) list = list.filter((item) => item.result.tier !== 'none');
    if (sortByHits) {
      list.sort(
        (a, b) =>
          b.result.hits - a.result.hits ||
          (b.result.trevoHits ?? 0) - (a.result.trevoHits ?? 0) ||
          a.result.gameIndex - b.result.gameIndex
      );
    }
    return list;
  }, [multiReport, onlyWinners, sortByHits]);

  const filteredSingleResults = useMemo(() => {
    if (!summary) return [];
    let list = [...summary.results];
    if (onlyWinners) list = list.filter((r) => r.tier !== 'none');
    if (sortByHits) {
      list.sort(
        (a, b) =>
          b.hits - a.hits ||
          (b.trevoHits ?? 0) - (a.trevoHits ?? 0) ||
          a.gameIndex - b.gameIndex
      );
    }
    return list;
  }, [summary, onlyWinners, sortByHits]);

  const totalSavedGamesCount = useMemo(
    () => savedBoloes.reduce((acc, b) => acc + b.games.length, 0),
    [savedBoloes]
  );

  return (
    <div className="space-y-6">
      {/* Passo 1: Informar o Resultado Sorteado */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
              Passo 1 · Resultado Oficial
            </div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <SearchCheck
                className={`h-5 w-5 ${
                  isMaisMilionaria
                    ? 'text-sky-600 dark:text-sky-400'
                    : isLotofacil
                    ? 'text-purple-600 dark:text-purple-400'
                    : isQuina
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              Comparar Resultado com Meus Jogos &amp; Palpites — {spec.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Digite as {spec.drawnBalls} dezenas que saíram no sorteio (ou clique no volante /
              puxe da API) para comparar tudo na hora.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLoadLatest}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
          >
            <Download className={`h-4 w-4 ${refreshing ? 'animate-pulse' : ''}`} />
            {refreshing ? 'Atualizando...' : 'Puxar Último Concurso'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {/* Entrada manual de dezenas (aceita Enter) */}
            <form onSubmit={applyManualText} className="flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={
                  isLotofacil
                    ? 'Cole as 15 dezenas (ex.: 01 02 03 ... 25)'
                    : isQuina
                    ? 'Digite as 5 dezenas (ex.: 11 27 42 51 68)'
                    : 'Digite as 6 dezenas (ex.: 09 13 21 32 33 59)'
                }
                className="flex-1 rounded-xl border-2 border-emerald-300 bg-emerald-50/40 px-3.5 py-2 font-mono text-xs font-semibold text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:border-emerald-500/40 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500"
              >
                Comparar
              </button>
            </form>

            {/* Busca por número do concurso */}
            <form onSubmit={handleSearchConcurso} className="flex gap-2">
              <input
                type="number"
                min={1}
                value={concursoSearch}
                onChange={(e) => setConcursoSearch(e.target.value)}
                placeholder="Ou busque concurso por nº (ex.: 2950)"
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900"
              >
                <Search className="h-3.5 w-3.5" />
                Buscar
              </button>
            </form>
            {searchError && (
              <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                {searchError}
              </p>
            )}

            {/* Preview visual do resultado + status */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {sourceLabel}
                </span>
                {(selectedNumbers.length > 0 || (isMaisMilionaria && selectedTrevos.length > 0)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNumbers([]);
                      if (isMaisMilionaria) setSelectedTrevos([]);
                      setManualInput('');
                      setSourceLabel(`Digite ou clique nas ${spec.drawnBalls} dezenas`);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  >
                    <RotateCcw className="h-3 w-3" /> Limpar
                  </button>
                )}
              </div>

              <div className="flex min-h-[2.5rem] flex-wrap items-center gap-1.5">
                {selectedNumbers.map((n) => (
                  <span
                    key={n}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-black shadow ${ballSelectedClass}`}
                  >
                    {formatPad2(n)}
                  </span>
                ))}
                {Array.from({ length: Math.min(missingCount, 15) }, (_, idx) => (
                  <span
                    key={`empty-${idx}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-dashed border-slate-300 font-mono text-[10px] text-slate-400 dark:border-slate-600"
                  >
                    --
                  </span>
                ))}
                {isMaisMilionaria &&
                  selectedTrevos.map((t) => (
                    <span
                      key={`t-${t}`}
                      className="inline-flex h-8 items-center gap-0.5 rounded-full bg-amber-500 px-2 font-mono text-xs font-black text-white shadow"
                    >
                      <Clover className="h-3 w-3" />
                      {t}
                    </span>
                  ))}
              </div>

              <div
                className={`mt-2 flex items-center gap-1.5 text-[11px] font-bold ${
                  isResultComplete
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {isResultComplete ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Resultado completo — comparando automaticamente abaixo!
                  </>
                ) : (
                  <>
                    Faltam {missingCount} {missingCount === 1 ? 'dezena' : 'dezenas'}
                    {missingTrevos > 0
                      ? ` e ${missingTrevos} ${missingTrevos === 1 ? 'trevo' : 'trevos'}`
                      : ''}
                    .
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recentDraws.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Últimos 20 concursos:
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const conc = Number(e.target.value);
                      const found = recentDraws.find((d) => d.concurso === conc);
                      if (found) {
                        setSelectedNumbers([...found.dezenas].sort((a, b) => a - b));
                        if (isMaisMilionaria && found.trevos) {
                          setSelectedTrevos([...found.trevos].sort((a, b) => a - b));
                        }
                        setSourceLabel(
                          `Concurso #${found.concurso}${found.data ? ` (${found.data.split('-').reverse().join('/')})` : ''}`
                        );
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Escolher recente...</option>
                    {recentDraws.map((d) => (
                      <option key={d.concurso} value={d.concurso}>
                        #{d.concurso} ({d.data ? d.data.split('-').reverse().join('/') : '—'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {specialDraws.length > 0 && (
                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    <Sparkles className="h-3 w-3" /> {spec.specialShortName}:
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const conc = Number(e.target.value);
                      const found = specialDraws.find((d) => d.concurso === conc);
                      if (found) {
                        setSelectedNumbers([...found.dezenas].sort((a, b) => a - b));
                        setSourceLabel(
                          `Simulação ${spec.specialName} #${found.concurso}${found.data ? ` (${found.data.slice(0, 4)})` : ''}`
                        );
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Escolher especial...</option>
                    {[...specialDraws].reverse().map((d) => (
                      <option key={d.concurso} value={d.concurso}>
                        #{d.concurso} ({d.data ? d.data.slice(0, 4) : '—'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div
              className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 ${
                spec.gridCols === 5 ? 'mx-auto max-w-xs grid-cols-5' : 'grid-cols-10'
              }`}
            >
              {Array.from({ length: spec.totalBalls }, (_, idx) => {
                const num = idx + 1;
                const active = drawnSet.has(num);
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => toggleNumber(num)}
                    className={`flex aspect-square items-center justify-center rounded-md border font-mono text-[11px] font-bold transition ${
                      active
                        ? isMaisMilionaria
                          ? 'border-sky-700 bg-sky-600 text-white shadow-sm'
                          : isLotofacil
                          ? 'border-purple-700 bg-purple-600 text-white shadow-sm'
                          : isQuina
                          ? 'border-indigo-700 bg-indigo-600 text-white shadow-sm'
                          : 'border-amber-600 bg-amber-500 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {formatPad2(num)}
                  </button>
                );
              })}
            </div>

            {isMaisMilionaria && (
              <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-500/35 dark:bg-sky-500/10">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
                  <span className="inline-flex items-center gap-1">
                    <Clover className="h-3.5 w-3.5" /> 2 Trevos Sorteados ({selectedTrevos.length}/2)
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {[1, 2, 3, 4, 5, 6].map((t) => {
                    const active = selectedTrevos.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleTrevo(t)}
                        className={`flex h-9 items-center justify-center rounded-lg border font-mono text-xs font-extrabold transition ${
                          active
                            ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                            : 'border-sky-200 bg-white text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <Clover className="mr-0.5 h-3 w-3" />
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Passo 2: O que comparar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCompareMode('all')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              compareMode === 'all'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Todos os Meus Jogos ({totalSavedGamesCount})
          </button>
          <button
            type="button"
            onClick={() => setCompareMode('single')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              compareMode === 'single'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <DollarSign className="h-3.5 w-3.5" />
            1 Bolão + Rateio
          </button>
          <button
            type="button"
            onClick={() => setCompareMode('suggestions')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              compareMode === 'suggestions'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            Palpites do Sistema &amp; Avulsos
          </button>
        </div>

        {(compareMode === 'all' || compareMode === 'single') && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSortByHits((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                sortByHits
                  ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortByHits ? 'Mais acertos primeiro' : 'Ordem original'}
            </button>
            <button
              type="button"
              onClick={() => setOnlyWinners((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                onlyWinners
                  ? 'border-emerald-400 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              Só premiados
            </button>
          </div>
        )}
      </div>

      {/* MODO 1: TODOS OS MEUS JOGOS SALVOS */}
      {compareMode === 'all' && (
        <div className="space-y-4">
          {savedBoloes.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              Você ainda não tem jogos salvos na {spec.name}. Crie um bolão ou teste a aba{' '}
              <strong>Palpites do Sistema &amp; Avulsos</strong> acima!
            </div>
          ) : !multiReport ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              Informe pelo menos 1 número sorteado acima para comparar com seus{' '}
              <strong>{totalSavedGamesCount} jogos</strong> salvos.
            </div>
          ) : (
            <>
              {/* Placar resumo em linguagem humana */}
              <div
                className={`rounded-2xl border p-4 shadow-sm ${
                  multiReport.totalWinningGames > 0
                    ? 'border-emerald-400 bg-gradient-to-r from-emerald-50 via-white to-amber-50 dark:border-emerald-500/40 dark:from-emerald-950/30 dark:via-slate-800 dark:to-amber-950/20'
                    : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {multiReport.totalWinningGames > 0
                        ? `🎉 ${multiReport.totalWinningGames} ${
                            multiReport.totalWinningGames === 1
                              ? 'jogo premiado encontrado!'
                              : 'jogos premiados encontrados!'
                          }`
                        : `Melhor resultado: ${multiReport.bestHits} ${
                            multiReport.bestHits === 1 ? 'acerto' : 'acertos'
                          } (nenhum prêmio oficial desta vez)`}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Conferimos <strong>{multiReport.totalGames} jogos</strong> em{' '}
                      <strong>
                        {multiReport.totalBoloes}{' '}
                        {multiReport.totalBoloes === 1 ? 'bolão salvo' : 'bolões salvos'}
                      </strong>
                      {multiReport.bestGame
                        ? ` • Melhor jogo: "${multiReport.bestGame.bolaoName}" (Jogo ${formatPad2(
                            multiReport.bestGame.result.gameIndex
                          )})`
                        : ''}
                      .
                    </p>
                  </div>
                </div>

                {/* Cobertura de cada número sorteado */}
                <div className="mt-3 border-t border-slate-200/80 pt-3 dark:border-slate-700">
                  <div className="mb-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Quantos dos seus jogos tinham cada número sorteado:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {multiReport.drawnNumberCoverage.map((item) => (
                      <div
                        key={item.numero}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-bold ${
                          item.gamesCount > 0
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                            : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                        }`}
                      >
                        <span className="font-black">{formatPad2(item.numero)}</span>
                        <span className="font-sans text-[10px] font-semibold">
                          {item.gamesCount > 0 ? `em ${item.gamesCount}j` : 'ausente'}
                        </span>
                      </div>
                    ))}
                    {isMaisMilionaria &&
                      multiReport.drawnTrevoCoverage.map((item) => (
                        <div
                          key={`tc-${item.numero}`}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-xs font-bold ${
                            item.gamesCount > 0
                              ? 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200'
                              : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                          }`}
                        >
                          <Clover className="h-3 w-3" />
                          <span>{item.numero}</span>
                          <span className="font-sans text-[10px] font-semibold">
                            {item.gamesCount > 0 ? `em ${item.gamesCount}j` : 'ausente'}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              <PrizeSummaryCards
                lottery={lottery}
                winningCount={multiReport.totalWinningGames}
                totalGames={multiReport.totalGames}
                totals={multiReport.totals}
              />

              {/* Resumo por bolão salvo */}
              {multiReport.perBolao.length > 1 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Resumo por Bolão (clique para ver rateio)
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {multiReport.perBolao.map((entry) => (
                      <button
                        key={entry.bolao.id}
                        type="button"
                        onClick={() => {
                          setSelectedSingleBolaoId(entry.bolao.id);
                          onSelectBolao(entry.bolao.id);
                          setCompareMode('single');
                        }}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left transition hover:border-emerald-400 ${
                          entry.winningCount > 0
                            ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                            : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {entry.bolao.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.bolao.games.length} jogos · Melhor: {entry.bestHits} ac.
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                            entry.winningCount > 0
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {entry.winningCount} prem.
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Lista plana de jogos conferidos */}
              <div className="space-y-2.5">
                {filteredAllGames.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                    Nenhum jogo premiado com o filtro atual. Desmarque{' '}
                    <strong>Só premiados</strong> para ver todos os jogos conferidos.
                  </div>
                ) : (
                  filteredAllGames.map((item) => (
                    <GameHitRow
                      key={`${item.bolaoId}-${item.result.gameId}`}
                      label={`Jogo ${formatPad2(item.result.gameIndex)}`}
                      subLabel={item.bolaoName}
                      res={item.result}
                      drawnSet={drawnSet}
                      drawnTrevosSet={drawnTrevosSet}
                      specDrawnBalls={spec.drawnBalls}
                      isQuina={isQuina}
                      isMaisMilionaria={isMaisMilionaria}
                    />
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* MODO 2: 1 BOLÃO ESPECÍFICO + RATEIO */}
      {compareMode === 'single' && (
        <div className="space-y-4">
          {savedBoloes.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Bolão selecionado:
              </label>
              <select
                value={singleBolao?.id ?? ''}
                onChange={(e) => {
                  setSelectedSingleBolaoId(e.target.value);
                  onSelectBolao(e.target.value);
                }}
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              >
                {savedBoloes.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.games.length} jogos · {b.quotasCount} cotas ·{' '}
                    {formatBRL(b.totalCost)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {!singleBolao ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              Gere ou selecione um bolão da {spec.name} para conferir seus jogos e calcular o
              rateio.
            </div>
          ) : summary ? (
            <>
              <PrizeSummaryCards
                lottery={lottery}
                winningCount={summary.winningGamesCount}
                totalGames={singleBolao.games.length}
                totals={{
                  totalSenas: summary.totalSenas,
                  totalQuinas: summary.totalQuinas,
                  totalQuadras: summary.totalQuadras,
                  totalTernos: summary.totalTernos,
                  totalDuques: summary.totalDuques,
                  totalLoto15: summary.totalLoto15 ?? 0,
                  totalLoto14: summary.totalLoto14 ?? 0,
                  totalLoto13: summary.totalLoto13 ?? 0,
                  totalLoto12: summary.totalLoto12 ?? 0,
                  totalLoto11: summary.totalLoto11 ?? 0,
                  maismilionariaTotals: summary.maismilionariaTotals ?? {
                    f1: 0,
                    f2: 0,
                    f3: 0,
                    f4: 0,
                    f5: 0,
                    f6: 0,
                    f7: 0,
                    f8: 0,
                    f9: 0,
                    f10: 0,
                  },
                }}
              />

              {/* Calculadora de Rateio por Cota */}
              {summary.winningGamesCount > 0 && (
                <div className="rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-5 shadow-sm dark:border-emerald-500/40 dark:from-emerald-950/30 dark:via-slate-800 dark:to-amber-950/20">
                  <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="flex items-center gap-2 text-base font-extrabold text-emerald-900 dark:text-emerald-300">
                        <DollarSign className="h-5 w-5" />
                        Calculadora de Rateio por Cota
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Informe o valor pago por faixa (prêmios em cascata de apostas múltiplas
                        já multiplicados automaticamente).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyRateio}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
                    >
                      {copiedRateio ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedRateio ? 'Copiado!' : 'Copiar Resultado + Rateio'}
                    </button>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                    {(isMaisMilionaria && summary.maismilionariaTotals
                      ? [
                          { key: 'mm1', label: '6+2 Trevos', count: summary.maismilionariaTotals.f1 },
                          { key: 'mm2', label: '6+1/0', count: summary.maismilionariaTotals.f2 },
                          { key: 'mm3', label: '5+2 Trevos', count: summary.maismilionariaTotals.f3 },
                          { key: 'mm4', label: '5+1/0', count: summary.maismilionariaTotals.f4 },
                          { key: 'mm5', label: '4+2 Trevos', count: summary.maismilionariaTotals.f5 },
                          { key: 'mm6', label: '4+1/0', count: summary.maismilionariaTotals.f6 },
                          { key: 'mm7', label: '3+2 Trevos', count: summary.maismilionariaTotals.f7 },
                          { key: 'mm8', label: '3+1 Trevo', count: summary.maismilionariaTotals.f8 },
                          { key: 'mm9', label: '2+2 Trevos', count: summary.maismilionariaTotals.f9 },
                          { key: 'mm10', label: '2+1 Trevo', count: summary.maismilionariaTotals.f10 },
                        ]
                      : isLotofacil
                      ? [
                          { key: 'loto15', label: '15 acertos', count: summary.totalLoto15 ?? 0 },
                          { key: 'loto14', label: '14 acertos', count: summary.totalLoto14 ?? 0 },
                          { key: 'loto13', label: '13 acertos', count: summary.totalLoto13 ?? 0 },
                          { key: 'loto12', label: '12 acertos', count: summary.totalLoto12 ?? 0 },
                          { key: 'loto11', label: '11 acertos', count: summary.totalLoto11 ?? 0 },
                        ]
                      : isQuina
                      ? [
                          { key: 'quina', label: 'Quina (5)', count: summary.totalQuinas },
                          { key: 'quadra', label: 'Quadra (4)', count: summary.totalQuadras },
                          { key: 'terno', label: 'Terno (3)', count: summary.totalTernos },
                          { key: 'duque', label: 'Duque (2)', count: summary.totalDuques },
                        ]
                      : [
                          { key: 'sena', label: 'Sena (6)', count: summary.totalSenas },
                          { key: 'quina', label: 'Quina (5)', count: summary.totalQuinas },
                          { key: 'quadra', label: 'Quadra (4)', count: summary.totalQuadras },
                        ]
                    ).map((tier) => (
                      <div
                        key={tier.key}
                        className={`rounded-xl border p-2.5 ${
                          tier.count > 0
                            ? 'border-amber-300 bg-white dark:border-amber-500/40 dark:bg-slate-900'
                            : 'border-slate-200 bg-slate-50 opacity-60 dark:border-slate-700 dark:bg-slate-900/50'
                        }`}
                      >
                        <label className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          <span>{tier.label}</span>
                          <span className="font-mono text-amber-700 dark:text-amber-300">
                            {tier.count}x
                          </span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={prizeValues[tier.key] ?? 0}
                          onChange={(e) =>
                            setPrizeValues((prev) => ({
                              ...prev,
                              [tier.key]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Prêmio Total Bruto
                      </div>
                      <div className="font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatBRL(totalPrizeGross)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Saldo Líquido (Prêmio − Custo)
                      </div>
                      <div
                        className={`font-mono text-2xl font-extrabold ${
                          netProfit >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {netProfit >= 0 ? '+' : ''}
                        {formatBRL(netProfit)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
                      <div className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                        Valor por Cota ({singleBolao.quotasCount})
                      </div>
                      <div className="font-mono text-2xl font-extrabold text-amber-700 dark:text-amber-300">
                        {formatBRL(prizePerQuota)}
                      </div>
                    </div>
                  </div>

                  {singleParticipants.length > 0 && totalPrizeGross > 0 && (
                    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 dark:bg-slate-800">
                          <tr>
                            <th className="px-3 py-2">Participante</th>
                            <th className="px-3 py-2">Cotas</th>
                            <th className="px-3 py-2 text-right">A Receber</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {singleParticipants.map((p) => (
                            <tr key={p.id}>
                              <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-100">
                                {p.name}
                              </td>
                              <td className="px-3 py-2 font-mono">{p.quotas}</td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300">
                                {formatBRL(p.quotas * prizePerQuota)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2.5">
                {filteredSingleResults.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                    Nenhum jogo premiado neste bolão.
                  </div>
                ) : (
                  filteredSingleResults.map((res) => (
                    <GameHitRow
                      key={res.gameId}
                      label={`Jogo ${formatPad2(res.gameIndex)}`}
                      res={res}
                      drawnSet={drawnSet}
                      drawnTrevosSet={drawnTrevosSet}
                      specDrawnBalls={spec.drawnBalls}
                      isQuina={isQuina}
                      isMaisMilionaria={isMaisMilionaria}
                    />
                  ))
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* MODO 3: COMPARAR COM PALPITES DO SISTEMA & JOGOS AVULSOS */}
      {compareMode === 'suggestions' && (
        <div className="space-y-5">
          {/* Caixa para colar jogos avulsos na hora */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <FileText className="h-4 w-4 text-emerald-600" />
              Comparar Jogos Avulsos na Hora (opcional)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Cole aqui qualquer jogo que você fez no papel ou recebeu no WhatsApp (1 por linha)
              para comparar sem precisar criar um bolão.
            </p>
            <textarea
              rows={3}
              value={adhocText}
              onChange={(e) => setAdhocText(e.target.value)}
              placeholder={
                isMaisMilionaria
                  ? 'Ex.: 04 12 23 35 42 49 + T: 1 5'
                  : isLotofacil
                  ? 'Ex.: 01 02 03 05 06 08 10 12 13 15 17 19 20 22 24'
                  : isQuina
                  ? 'Ex.: 05 18 32 49 71'
                  : 'Ex.:\n04 12 23 38 47 59\n07 15 28 34 46 58'
              }
              className="mt-3 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
            />
            {adhocComparison?.parsed.errors.length ? (
              <div className="mt-2 space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                {adhocComparison.parsed.errors.map((err, i) => (
                  <div key={i}>• {err}</div>
                ))}
              </div>
            ) : null}
            {adhocComparison?.summary && (
              <div className="mt-3 space-y-2">
                {adhocComparison.summary.results.map((res) => (
                  <GameHitRow
                    key={res.gameId}
                    label={`Avulso ${formatPad2(res.gameIndex)}`}
                    res={res}
                    drawnSet={drawnSet}
                    drawnTrevosSet={drawnTrevosSet}
                    specDrawnBalls={spec.drawnBalls}
                    isQuina={isQuina}
                    isMaisMilionaria={isMaisMilionaria}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Comparação contra os 8 palpites sugeridos do sistema */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <Target className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  Desempenho dos Palpites Prontos do Sistema
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Veja quantos acertos as 4 estratégias automáticas do sistema fariam neste
                  resultado.
                </p>
              </div>
              {suggestionsReport && (
                <span className="rounded-full bg-indigo-100 px-3 py-1 font-mono text-xs font-extrabold text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200">
                  Melhor: {suggestionsReport.bestHits} acertos · {suggestionsReport.winningCount}/
                  {suggestionsReport.items.length} premiados
                </span>
              )}
            </div>

            {!suggestionsReport ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Informe o resultado sorteado acima para comparar com os palpites do sistema.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {suggestionsReport.strategyStats.map((st) => (
                    <div
                      key={st.strategyId}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {st.title}
                      </div>
                      <div className="mt-1 flex items-baseline justify-between font-mono">
                        <span className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                          {st.bestHits} ac.
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Média {st.avgHits.toFixed(1).replace('.', ',')} · {st.winningCount} prem.
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {suggestionsReport.items.map(({ card, check }, idx) => (
                    <GameHitRow
                      key={card.id}
                      label={`Palpite ${formatPad2(idx + 1)}`}
                      subLabel={card.strategyTitle}
                      res={check}
                      drawnSet={drawnSet}
                      drawnTrevosSet={drawnTrevosSet}
                      specDrawnBalls={spec.drawnBalls}
                      isQuina={isQuina}
                      isMaisMilionaria={isMaisMilionaria}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
