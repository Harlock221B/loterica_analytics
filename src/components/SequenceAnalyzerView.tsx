'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clover,
  Dices,
  Info,
  RefreshCw,
  Repeat,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Wand2,
  XCircle,
  Zap,
} from 'lucide-react';
import { formatBRL, getLotterySpec } from '@/lib/bolaoRules';
import { buildBolaoFromGameLists } from '@/lib/manualImport';
import { formatProbabilityPct } from '@/lib/probability';
import {
  analyzeChosenSequence,
  generateSuggestedSequences,
  optimizeChosenSequence,
  type SequenceStrategyId,
  type SuggestedSequenceCard,
} from '@/lib/sequenceAnalyzer';
import { formatPad2 } from '@/lib/storage';
import type {
  GeneratedBolao,
  HistoricalStats,
  LotteryType,
  MegaSenaDraw,
} from '@/lib/types';

interface SequenceAnalyzerViewProps {
  lottery: LotteryType;
  stats: HistoricalStats;
  allDraws: MegaSenaDraw[];
  specialMode: boolean;
  savedBoloes: GeneratedBolao[];
  seedNumbers: number[] | null;
  onClearSeedNumbers: () => void;
  onSaveBolao: (bolao: GeneratedBolao, openVolante?: boolean) => void;
}

const STRATEGY_BADGE: Record<
  SequenceStrategyId,
  { bg: string; icon: React.ReactNode; label: string }
> = {
  elite: {
    bg: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
    icon: <Trophy className="h-3.5 w-3.5" />,
    label: 'Elite',
  },
  cycle: {
    bg: 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300',
    icon: <Repeat className="h-3.5 w-3.5" />,
    label: 'Ciclo',
  },
  momentum: {
    bg: 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
    icon: <TrendingUp className="h-3.5 w-3.5" />,
    label: 'Momento',
  },
  antisplit: {
    bg: 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300',
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
    label: 'Anti-Divisão',
  },
};

function getRatingStyle(label: string): string {
  if (label === 'Excelente')
    return 'bg-emerald-600 text-white';
  if (label === 'Forte')
    return 'bg-amber-500 text-white';
  if (label === 'Equilibrado')
    return 'bg-sky-600 text-white';
  if (label === 'Arriscado')
    return 'bg-orange-500 text-white';
  return 'bg-rose-600 text-white';
}

export function SequenceAnalyzerView({
  lottery,
  stats,
  allDraws,
  specialMode,
  savedBoloes,
  seedNumbers,
  onClearSeedNumbers,
  onSaveBolao,
}: SequenceAnalyzerViewProps) {
  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const isMaisMilionaria = lottery === 'maismilionaria';

  const [subMode, setSubMode] = useState<'suggestions' | 'xray'>(
    seedNumbers && seedNumbers.length > 0 ? 'xray' : 'suggestions'
  );
  const [suggestedK, setSuggestedK] = useState<number>(spec.minNumbersPerGame);
  const [strategyFilter, setStrategyFilter] = useState<'all' | SequenceStrategyId>('all');
  const [seedCounter, setSeedCounter] = useState<number>(2026);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);

  // Estado do Raio-X da Escolha
  const [chosenNumbers, setChosenNumbers] = useState<number[]>(
    seedNumbers && seedNumbers.length > 0 ? [...seedNumbers].sort((a, b) => a - b) : []
  );
  const [chosenTrevos, setChosenTrevos] = useState<number[]>([1, 2]);
  const [manualInput, setManualInput] = useState('');

  useEffect(() => {
    setSuggestedK(spec.minNumbersPerGame);
    setSelectedCardIds([]);
    if (!seedNumbers) {
      setChosenNumbers([]);
      setManualInput('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lottery, spec.minNumbersPerGame]);

  useEffect(() => {
    if (seedNumbers && seedNumbers.length > 0) {
      const cleaned = Array.from(
        new Set(seedNumbers.filter((n) => n >= 1 && n <= spec.totalBalls))
      ).sort((a, b) => a - b);
      setChosenNumbers(cleaned);
      setSubMode('xray');
      onClearSeedNumbers();
    }
  }, [seedNumbers, spec.totalBalls, onClearSeedNumbers]);

  const suggestions = useMemo<SuggestedSequenceCard[]>(() => {
    if (stats.totalDraws === 0) return [];
    return generateSuggestedSequences(stats, allDraws, {
      k: Math.max(spec.minNumbersPerGame, Math.min(spec.maxNumbersPerGame, suggestedK)),
      specialMode,
      countPerStrategy: 2,
      seed: seedCounter,
    });
  }, [stats, allDraws, spec.minNumbersPerGame, spec.maxNumbersPerGame, suggestedK, specialMode, seedCounter]);

  const filteredSuggestions = useMemo(
    () =>
      strategyFilter === 'all'
        ? suggestions
        : suggestions.filter((s) => s.strategyId === strategyFilter),
    [suggestions, strategyFilter]
  );

  const canAnalyze =
    chosenNumbers.length >= spec.minNumbersPerGame &&
    chosenNumbers.length <= spec.maxNumbersPerGame;

  const xrayReport = useMemo(() => {
    if (!canAnalyze || stats.totalDraws === 0) return null;
    try {
      return analyzeChosenSequence(
        chosenNumbers,
        stats,
        allDraws,
        specialMode,
        isMaisMilionaria ? chosenTrevos : undefined
      );
    } catch {
      return null;
    }
  }, [canAnalyze, chosenNumbers, chosenTrevos, isMaisMilionaria, stats, allDraws, specialMode]);

  const optimization = useMemo(() => {
    if (!canAnalyze || !xrayReport || stats.totalDraws === 0) return null;
    try {
      return optimizeChosenSequence(chosenNumbers, stats, allDraws, specialMode);
    } catch {
      return null;
    }
  }, [canAnalyze, xrayReport, chosenNumbers, stats, allDraws, specialMode]);

  const toggleChosenTrevo = (t: number) => {
    setChosenTrevos((prev) => {
      if (prev.includes(t)) {
        return prev.length > 2 ? prev.filter((x) => x !== t) : prev;
      }
      if (prev.length >= 6) return prev;
      return [...prev, t].sort((a, b) => a - b);
    });
  };

  const toggleChosenNumber = (num: number) => {
    setChosenNumbers((prev) => {
      if (prev.includes(num)) return prev.filter((n) => n !== num);
      if (prev.length >= spec.maxNumbersPerGame) return prev;
      return [...prev, num].sort((a, b) => a - b);
    });
  };

  const applyManualText = () => {
    const parsed = manualInput
      .split(/[\s,;.\-·|/]+/)
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls);
    const unique = Array.from(new Set(parsed))
      .slice(0, spec.maxNumbersPerGame)
      .sort((a, b) => a - b);
    setChosenNumbers(unique);
  };

  const handleCompleteWithElite = () => {
    const targetK = Math.max(spec.minNumbersPerGame, chosenNumbers.length);
    const existing = new Set(chosenNumbers);
    const pool = stats.topProbable.map((m) => m.dezena);
    const fallback = stats.numbers
      .slice()
      .sort((a, b) => b.probabilityScorePct - a.probabilityScorePct)
      .map((m) => m.dezena);
    const next = [...chosenNumbers];
    for (const n of [...pool, ...fallback]) {
      if (next.length >= targetK) break;
      if (!existing.has(n)) {
        existing.add(n);
        next.push(n);
      }
    }
    setChosenNumbers(next.sort((a, b) => a - b));
  };

  const handleToggleSelectCard = (id: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveSelectedCards = () => {
    const picked = suggestions.filter((s) => selectedCardIds.includes(s.id));
    if (picked.length === 0) return;
    const bolao = buildBolaoFromGameLists({
      lottery,
      name: `Seleção Sugerida ${spec.name} (${picked.length}x ${suggestedK} dez.)`,
      gamesDezenas: picked.map((p) => p.analysis.dezenas),
      ...(isMaisMilionaria
        ? { gamesTrevos: picked.map((p) => p.analysis.trevos ?? [1, 2]) }
        : {}),
      quotasCount: 6,
      viradaMode: specialMode,
      stats,
      sourceLabel: 'Sequências sugeridas do analisador',
    });
    onSaveBolao(bolao, true);
    setSelectedCardIds([]);
  };

  const handleSaveSingleSequence = (dezenas: number[], label: string, trevos?: number[]) => {
    const bolao = buildBolaoFromGameLists({
      lottery,
      name: label,
      gamesDezenas: [dezenas],
      ...(isMaisMilionaria ? { gamesTrevos: [trevos ?? chosenTrevos] } : {}),
      quotasCount: 1,
      viradaMode: specialMode,
      stats,
      sourceLabel: 'Analisador de Sequências & Raio-X',
    });
    onSaveBolao(bolao, true);
  };

  const missingSet = useMemo(
    () => new Set(stats.currentCycle.missingNumbers),
    [stats.currentCycle.missingNumbers]
  );
  const latestSet = useMemo(
    () => new Set(stats.latestDraw?.dezenas ?? []),
    [stats.latestDraw]
  );
  const risingSet = useMemo(
    () =>
      new Set(
        stats.momentumRanking
          .filter((m) => m.deltaPct >= 1.2)
          .map((m) => m.dezena)
      ),
    [stats.momentumRanking]
  );

  const cardClass =
    'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800';
  const ballClass = isLotofacil
    ? 'bg-gradient-to-b from-purple-500 to-purple-700 text-white'
    : isQuina
    ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 text-white'
    : specialMode
    ? 'bg-gradient-to-b from-amber-400 to-amber-600 text-white'
    : 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white';

  const savedGamesFlat = useMemo(() => {
    const out: Array<{ label: string; dezenas: number[] }> = [];
    savedBoloes.forEach((b) => {
      b.games.slice(0, 12).forEach((g) => {
        out.push({
          label: `${b.name} — Jogo #${formatPad2(g.index)}`,
          dezenas: g.dezenas,
        });
      });
    });
    return out;
  }, [savedBoloes]);

  const kOptions = useMemo(() => {
    const maxQuick = Math.min(spec.maxNumbersPerGame, spec.minNumbersPerGame + 4);
    const list: number[] = [];
    for (let k = spec.minNumbersPerGame; k <= maxQuick; k++) list.push(k);
    return list;
  }, [spec.minNumbersPerGame, spec.maxNumbersPerGame]);

  return (
    <div className="space-y-5">
      {/* Cabeçalho com alternância Sugestões vs Raio-X */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-800">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <ScanSearch
              className={`h-5 w-5 ${
                isLotofacil
                  ? 'text-purple-600 dark:text-purple-400'
                  : isQuina
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
            Sequências Sugeridas &amp; Raio-X de Probabilidade — {spec.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Veja sequências prontas com sua chance real de cair ou analise qualquer combinação
            que você mesmo escolher.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setSubMode('suggestions')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subMode === 'suggestions'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Palpites Prontos
          </button>
          <button
            type="button"
            onClick={() => setSubMode('xray')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subMode === 'xray'
                ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            Testar Meus Números
          </button>
        </div>
      </div>

      {/* MODO 1: SEQUÊNCIAS SUGERIDAS */}
      {subMode === 'suggestions' && (
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center dark:border-slate-700 dark:bg-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Dezenas:
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
                {kOptions.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setSuggestedK(k);
                      setSelectedCardIds([]);
                    }}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold transition ${
                      suggestedK === k
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <div className="ml-1 flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'Todas (8)'],
                    ['elite', 'Elite'],
                    ['cycle', 'Ciclo'],
                    ['momentum', 'Momento'],
                    ['antisplit', 'Anti-Divisão'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStrategyFilter(id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      strategyFilter === id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedCardIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveSelectedCards}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Salvar {selectedCardIds.length} como Bolão
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSeedCounter((prev) => prev + 37);
                  setSelectedCardIds([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Gerar Novas Sequências
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filteredSuggestions.map((card) => {
              const badge = STRATEGY_BADGE[card.strategyId];
              const isSelected = selectedCardIds.includes(card.id);
              const rep = card.analysis;

              return (
                <div
                  key={card.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 shadow-sm transition ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-400 dark:border-emerald-400 dark:bg-emerald-950/30'
                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.bg}`}
                      >
                        {badge.icon}
                        {card.strategyTitle}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${getRatingStyle(
                            rep.ratingLabel
                          )}`}
                        >
                          {rep.ratingLabel}
                        </span>
                        <span className="rounded-full bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-extrabold text-amber-300 dark:bg-slate-950">
                          {rep.affinityScorePct.toFixed(1).replace('.', ',')}%
                        </span>
                      </div>
                    </div>

                    <p className="mb-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {card.rationale}
                    </p>

                    {/* Dezenas com micro-indicadores */}
                    <div className="mb-3 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                      {rep.dezenas.map((n) => {
                        const miss = missingSet.has(n);
                        const repeated = latestSet.has(n);
                        const rising = risingSet.has(n);
                        return (
                          <span
                            key={n}
                            className={`relative inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-extrabold shadow-sm ${ballClass} ${
                              miss ? 'ring-2 ring-rose-400' : rising ? 'ring-2 ring-amber-300' : ''
                            }`}
                            title={`${formatPad2(n)}${miss ? ' • Falta no ciclo' : ''}${
                              repeated ? ' • Repetida do último' : ''
                            }${rising ? ' • Em alta recente' : ''}`}
                          >
                            {formatPad2(n)}
                            {repeated && (
                              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-sky-400 ring-1 ring-white" />
                            )}
                          </span>
                        );
                      })}
                      {isMaisMilionaria && rep.trevos && (
                        <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 font-mono text-[11px] font-extrabold text-sky-900 dark:bg-sky-500/20 dark:text-sky-200">
                          <Clover className="h-3 w-3" />
                          {rep.trevos.join(' · ')}
                        </span>
                      )}
                    </div>

                    {/* Probabilidades & Backtest */}
                    <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                      <div className="rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900/70">
                        <div className="font-sans text-[9px] font-bold uppercase text-slate-500">
                          Prêmio Oficial
                        </div>
                        <div className="font-extrabold text-amber-700 dark:text-amber-300">
                          {formatProbabilityPct(rep.officialPrizePct)}
                        </div>
                        <div className="font-sans text-[9px] text-slate-500">
                          {rep.officialPrizeOdds}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900/70">
                        <div className="font-sans text-[9px] font-bold uppercase text-slate-500">
                          Backtest Real
                        </div>
                        <div className="font-extrabold text-emerald-700 dark:text-emerald-300">
                          {rep.bestHistoricalDraw?.hits ?? 0} ac. máx.
                        </div>
                        <div className="font-sans text-[9px] text-slate-500">
                          {rep.recent100PrizeHits}x nos últ. 100
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900/70">
                        <div className="font-sans text-[9px] font-bold uppercase text-slate-500">
                          Critérios OK
                        </div>
                        <div className="font-extrabold text-slate-900 dark:text-white">
                          {rep.passedChecks}/{rep.totalChecks}
                        </div>
                        <div className="font-sans text-[9px] text-slate-500">
                          {formatBRL(rep.betPrice)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => {
                        setChosenNumbers([...rep.dezenas]);
                        if (isMaisMilionaria && rep.trevos) {
                          setChosenTrevos([...rep.trevos]);
                        }
                        setSubMode('xray');
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-700 dark:bg-white dark:text-slate-900"
                    >
                      <ScanSearch className="h-3.5 w-3.5" />
                      Analisar no Raio-X
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSelectCard(card.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isSelected ? 'Selecionada' : 'Selecionar'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveSingleSequence(
                          rep.dezenas,
                          `${card.strategyTitle} — ${spec.name} (${rep.k} dez.)`,
                          rep.trevos
                        )
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
                    >
                      <Dices className="h-3.5 w-3.5" />
                      Salvar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Borda vermelha = Falta no ciclo atual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300" /> Borda dourada = Em alta recente
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Ponto azul = Repetida do último sorteio
            </span>
          </div>
        </div>
      )}

      {/* MODO 2: RAIO-X DA MINHA ESCOLHA */}
      {subMode === 'xray' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Esquerda: Seletor Interativo */}
            <div className={`${cardClass} space-y-4 lg:col-span-5`}>
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Escolha suas Dezenas ({chosenNumbers.length}/{spec.minNumbersPerGame}–{spec.maxNumbersPerGame})
                  </h3>
                  {chosenNumbers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setChosenNumbers([])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    >
                      <RotateCcw className="h-3 w-3" /> Limpar
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Clique no volante, cole uma sequência ou carregue um jogo de um bolão salvo.
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Ex.: 04 12 23 38 47 59"
                  className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={applyManualText}
                  className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Aplicar
                </button>
              </div>

              {savedGamesFlat.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    if (Number.isInteger(idx) && savedGamesFlat[idx]) {
                      setChosenNumbers([...savedGamesFlat[idx].dezenas]);
                    }
                    e.target.value = '';
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="">Carregar jogo de um bolão salvo...</option>
                  {savedGamesFlat.map((item, idx) => (
                    <option key={idx} value={idx}>
                      {item.label} ({item.dezenas.map(formatPad2).join(' ')})
                    </option>
                  ))}
                </select>
              )}

              <div
                className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 ${
                  spec.gridCols === 5 ? 'mx-auto max-w-xs grid-cols-5' : 'grid-cols-10'
                }`}
              >
                {Array.from({ length: spec.totalBalls }, (_, i) => {
                  const num = i + 1;
                  const active = chosenNumbers.includes(num);
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => toggleChosenNumber(num)}
                      className={`flex aspect-square items-center justify-center rounded-md border font-mono text-[11px] font-bold transition ${
                        active
                          ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {formatPad2(num)}
                    </button>
                  );
                })}
              </div>

              {isMaisMilionaria && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-500/35 dark:bg-sky-500/10">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
                    <span className="inline-flex items-center gap-1">
                      <Clover className="h-3.5 w-3.5" /> Seus Trevos ({chosenTrevos.length}/2–6)
                    </span>
                    <span className="text-[10px] font-normal text-sky-700 dark:text-sky-300">
                      Mínimo 2 trevos
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((t) => {
                      const active = chosenTrevos.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => toggleChosenTrevo(t)}
                          className={`flex h-9 items-center justify-center rounded-lg border font-mono text-xs font-extrabold transition ${
                            active
                              ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                              : 'border-sky-200 bg-white text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCompleteWithElite}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Completar c/ Elite
                </button>
                {xrayReport && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveSingleSequence(
                        xrayReport.dezenas,
                        `Minha Escolha Analisada (${xrayReport.k} dez.)`
                      )
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-500"
                  >
                    Salvar como Bolão
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Direita: Resultado Executivo do Raio-X */}
            <div className="space-y-4 lg:col-span-7">
              {!xrayReport ? (
                <div className={`${cardClass} flex h-full flex-col items-center justify-center py-16 text-center`}>
                  <ScanSearch className="mb-3 h-12 w-12 text-slate-300 dark:text-slate-600" />
                  <h3 className="text-base font-bold text-slate-800 dark:text-white">
                    Selecione pelo menos {spec.minNumbersPerGame} dezenas
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                    Assim que você marcar entre {spec.minNumbersPerGame} e{' '}
                    {spec.maxNumbersPerGame} números no volante ao lado, o Raio-X calcula
                    instantaneamente a probabilidade matemática, o backtest histórico e
                    sugestões de melhoria.
                  </p>
                </div>
              ) : (
                <>
                  {/* Card Executivo */}
                  <div className={cardClass}>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-700">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${getRatingStyle(
                              xrayReport.ratingLabel
                            )}`}
                          >
                            {xrayReport.ratingLabel}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              xrayReport.alreadyDrawnExact
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                            }`}
                          >
                            {xrayReport.alreadyDrawnExact
                              ? xrayReport.exactMatchConcurso
                                ? `Já saiu no #${xrayReport.exactMatchConcurso}!`
                                : 'Contém sorteio passado!'
                              : 'Combinação Inédita'}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {xrayReport.dezenas.map((n) => (
                            <span
                              key={n}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-extrabold shadow-sm ${ballClass}`}
                            >
                              {formatPad2(n)}
                            </span>
                          ))}
                          {isMaisMilionaria && xrayReport.trevos && (
                            <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 font-mono text-xs font-extrabold text-sky-900 dark:bg-sky-500/20 dark:text-sky-200">
                              <Clover className="h-3.5 w-3.5" />
                              {xrayReport.trevos.join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Score do Sistema
                        </div>
                        <div className="font-mono text-4xl font-black text-slate-900 dark:text-amber-300">
                          {xrayReport.affinityScorePct.toFixed(1).replace('.', ',')}%
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {xrayReport.passedChecks}/{xrayReport.totalChecks} critérios aprovados
                        </div>
                      </div>
                    </div>

                    {/* Sub-scores e KPIs matemáticos */}
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                        <div className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300">
                          Prêmio Oficial
                        </div>
                        <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                          {formatProbabilityPct(xrayReport.officialPrizePct)}
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-300">
                          {xrayReport.officialPrizeOdds}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                        <div className="text-[10px] font-bold uppercase text-slate-500">
                          Prêmio Máximo
                        </div>
                        <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                          {xrayReport.simpleEquiv.toLocaleString('pt-BR')}x
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {xrayReport.mainPrizeOdds}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                        <div className="text-[10px] font-bold uppercase text-slate-500">
                          Custo Caixa
                        </div>
                        <div className="font-mono text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatBRL(xrayReport.betPrice)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {xrayReport.k} dezenas
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                        <div className="text-[10px] font-bold uppercase text-slate-500">
                          Melhor Histórico
                        </div>
                        <div className="font-mono text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                          {xrayReport.bestHistoricalDraw?.hits ?? 0} acertos
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Conc. #{xrayReport.bestHistoricalDraw?.concurso ?? '—'}
                        </div>
                      </div>
                    </div>

                    {/* Barras de composição do score */}
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {[
                        { label: 'Força das Dezenas (42%)', val: xrayReport.subScores.numbersPct, color: 'bg-emerald-500' },
                        { label: 'Sinergia de Duplas (23%)', val: xrayReport.subScores.pairsPct, color: 'bg-indigo-500' },
                        { label: 'Padrão Geométrico (35%)', val: xrayReport.subScores.patternPct, color: 'bg-amber-500' },
                      ].map((bar) => (
                        <div key={bar.label}>
                          <div className="mb-1 flex justify-between text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              {bar.label}
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {bar.val.toFixed(1).replace('.', ',')}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-900">
                            <div
                              className={`h-full rounded-full ${bar.color}`}
                              style={{ width: `${Math.min(100, bar.val)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Sugestão de Otimização Inteligente */}
                  {optimization && (
                    <div
                      className={`rounded-2xl border p-4 shadow-sm ${
                        optimization.improved
                          ? 'border-amber-300 bg-amber-50/80 dark:border-amber-500/40 dark:bg-amber-500/15'
                          : 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                      }`}
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                          <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                            <Wand2 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            {optimization.improved
                              ? `Otimização sugerida: ${optimization.originalScore
                                  .toFixed(1)
                                  .replace('.', ',')}% → ${optimization.optimizedScore
                                  .toFixed(1)
                                  .replace('.', ',')}%`
                              : 'Sequência já otimizada!'}
                          </h4>
                          <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-200">
                            {optimization.reason}
                          </p>
                        </div>
                        {optimization.improved && (
                          <button
                            type="button"
                            onClick={() => setChosenNumbers([...optimization.optimizedDezenas])}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            Aplicar Otimização
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {xrayReport && (
            <>
              {/* Tabela de Probabilidades por Faixa + Melhor Concurso */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className={`${cardClass} lg:col-span-7`}>
                  <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                    Probabilidade Matemática Exata &amp; Backtest por Faixa
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                    <table className="w-full min-w-[480px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-900">
                        <tr>
                          <th className="px-3 py-2">Faixa</th>
                          <th className="px-3 py-2">Exata %</th>
                          <th className="px-3 py-2">Acumulada (≥)</th>
                          <th className="px-3 py-2">Chance</th>
                          <th className="px-3 py-2 text-right">Histórico ({xrayReport.totalDrawsEvaluated})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-700">
                        {xrayReport.tierRows.map((row) => (
                          <tr
                            key={row.hits}
                            className={
                              row.isOfficialPrize
                                ? 'bg-amber-50/40 dark:bg-amber-500/10'
                                : ''
                            }
                          >
                            <td className="px-3 py-2 font-sans font-bold text-slate-800 dark:text-slate-100">
                              {row.label}
                              {row.isOfficialPrize && (
                                <span className="ml-1.5 rounded bg-amber-200/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-950 dark:bg-amber-500/25 dark:text-amber-200">
                                  PRÊMIO
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                              {formatProbabilityPct(row.exactPct)}
                            </td>
                            <td className="px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300">
                              {formatProbabilityPct(row.cumulativePct)}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                              {row.oddsLabel}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-900 dark:text-white">
                              {row.historicalCount}x ({row.historicalPct.toFixed(2).replace('.', ',')}%)
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Checklist Combinatório (8 critérios) */}
                <div className={`${cardClass} lg:col-span-5`}>
                  <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                    Checklist Combinatório ({xrayReport.passedChecks}/{xrayReport.totalChecks} OK)
                  </h3>
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {xrayReport.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
                          chk.status === 'pass'
                            ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                            : chk.status === 'warn'
                            ? 'border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10'
                            : 'border-rose-200 bg-rose-50/70 dark:border-rose-500/30 dark:bg-rose-500/10'
                        }`}
                      >
                        {chk.status === 'pass' ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : chk.status === 'warn' ? (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-1 font-bold text-slate-800 dark:text-slate-100">
                            <span>{chk.label}</span>
                            <span className="font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              {chk.actual} <span className="opacity-60">(ideal: {chk.ideal})</span>
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                            {chk.tip}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Análise individual de cada dezena escolhida */}
              <div className={cardClass}>
                <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
                  Desempenho Individual de Cada Dezena Escolhida
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                  {xrayReport.perNumber.map((item) => (
                    <div
                      key={item.dezena}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/70"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span
                          className={`flex h-9 w-9 items-center justify-center rounded-full font-mono text-sm font-black shadow-sm ${ballClass}`}
                        >
                          {formatPad2(item.dezena)}
                        </span>
                        <div className="text-right font-mono">
                          <div className="text-sm font-extrabold text-amber-700 dark:text-amber-300">
                            {item.probabilityScorePct.toFixed(1).replace('.', ',')}%
                          </div>
                          <div className="text-[9px] text-slate-500">Score</div>
                        </div>
                      </div>
                      <div className="space-y-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                        <div>Taxa: {item.appearanceRatePct.toFixed(1).replace('.', ',')}% • Rec.: {item.recentRatePct.toFixed(1).replace('.', ',')}%</div>
                        <div>Atraso: {item.delay} conc. • Ciclo: {item.cyclePressurePct}%</div>
                        <div>Sinergia interna: {item.avgSynergyWithChosen.toFixed(0)}%</div>
                      </div>
                      {item.tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-white px-2 py-0.5 text-[9px] font-bold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-600"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Nota transparente */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p>
          <strong className="font-semibold text-slate-800 dark:text-white">
            Transparência estatística:
          </strong>{' '}
          As probabilidades matemáticas exatas (ex.: {spec.drawnBalls} acertos:{' '}
          {isLotofacil ? '1 em 3.268.760' : isQuina ? '1 em 24.040.016' : '1 em 50.063.860'})
          são idênticas para toda aposta simples do mesmo tamanho. O <strong>Score do Sistema</strong>{' '}
          mede aderência a padrões históricos reais, sinergia entre dezenas e proteção contra
          divisão de prêmio.
        </p>
      </div>
    </div>
  );
}
