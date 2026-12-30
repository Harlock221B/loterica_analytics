'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  BarChart2,
  Check,
  ChevronDown,
  ChevronUp,
  Clover,
  Dices,
  Edit3,
  FileText,
  Filter,
  Info,
  Layers,
  Lock,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import {
  formatBRL,
  getLotterySpec,
  getPriceRule,
  validateCaixaBolao,
} from '@/lib/bolaoRules';
import {
  generateBolao,
  getBaseMaxOverlap,
  getEvenOddBounds,
  getMaxAllowedConsecutive,
  getMaxPerRow,
  getMinAbove31,
  getSumBounds,
  recomputeBolaoMetrics,
  regenerateSingleGame,
  regenerateUnlockedGames,
} from '@/lib/generator';
import { buildBolaoFromGameLists, parseManualGamesText } from '@/lib/manualImport';
import {
  analyzeBolaoProbabilities,
  formatProbabilityPct,
} from '@/lib/probability';
import { formatPad2 } from '@/lib/storage';
import {
  generateMathematicalWheel,
  getWheelPresets,
  type WheelResult,
} from '@/lib/wheeling';
import type {
  GeneratedBolao,
  GeneratorFilters,
  HistoricalStats,
  LotteryType,
  WeightMode,
} from '@/lib/types';

interface BolaoGeneratorViewProps {
  lottery: LotteryType;
  stats: HistoricalStats;
  specialMode: boolean;
  onToggleSpecialMode: (val: boolean) => void;
  savedBoloes: GeneratedBolao[];
  activeBolao: GeneratedBolao | null;
  onSelectBolao: (id: string) => void;
  onDeleteBolao: (id: string) => void;
  onUpdateBolao?: (bolao: GeneratedBolao) => void;
  onBolaoGenerated: (bolao: GeneratedBolao) => void;
  onAnalyzeGame?: (dezenas: number[]) => void;
  onOpenVolante: () => void;
  presetRequest: {
    gamesCount: number;
    numbersPerGame: number;
    weightMode?: WeightMode;
    token: number;
  } | null;
}

const DEFAULT_FILTERS: GeneratorFilters = {
  blockHistorical: true,
  sumRange: true,
  evenOddBalance: true,
  noThreeConsecutive: true,
  maxPerRow: true,
  antiPrizeSplit: true,
  maxOverlap: true,
};

const WEIGHT_MODES: Array<{
  id: WeightMode;
  title: string;
  desc: string;
  badge?: string;
}> = [
  {
    id: 'probabilidade',
    title: 'Inteligente — Melhores Chances (Recomendado)',
    desc: 'Equilibra números fortes, duplas frequentes e boa cobertura no bolão',
    badge: 'MAIS USADO',
  },
  { id: 'hibrido', title: 'Misto (Equilíbrio Geral)', desc: 'Mistura mais sorteados + recentes + atrasados' },
  { id: 'equilibrado', title: 'Aleatório Inteligente', desc: 'Sem preferência de número — foco em filtros e variedade' },
  { id: 'quentes', title: 'Números que Mais Saem', desc: 'Dá preferência aos números mais sorteados da história' },
  { id: 'atrasados', title: 'Números Atrasados', desc: 'Dá preferência aos que estão há mais tempo sem sair' },
];

const QUICK_GAMES_COUNTS = [3, 6, 10, 15, 20];

export function BolaoGeneratorView({
  lottery,
  stats,
  specialMode,
  onToggleSpecialMode,
  savedBoloes,
  activeBolao,
  onSelectBolao,
  onDeleteBolao,
  onUpdateBolao,
  onBolaoGenerated,
  onAnalyzeGame,
  onOpenVolante,
  presetRequest,
}: BolaoGeneratorViewProps) {
  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const isMaisMilionaria = lottery === 'maismilionaria';
  const isVirada = lottery === 'megasena' && specialMode;

  const [genMode, setGenMode] = useState<'stats' | 'wheel' | 'manual'>('stats');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [bolaoName, setBolaoName] = useState('');
  const [gamesCount, setGamesCount] = useState<number>(presetRequest?.gamesCount ?? 6);
  const [numbersPerGame, setNumbersPerGame] = useState<number>(
    presetRequest?.numbersPerGame ?? spec.minNumbersPerGame
  );
  const [trevosPerGame, setTrevosPerGame] = useState<number>(2);
  const [quotasCount, setQuotasCount] = useState<number>(6);
  const [weightMode, setWeightMode] = useState<WeightMode>(
    presetRequest?.weightMode ?? 'probabilidade'
  );
  const [sortGamesBy, setSortGamesBy] = useState<'order' | 'probability'>('probability');
  const [filters, setFilters] = useState<GeneratorFilters>(DEFAULT_FILTERS);
  const [fixedNumbers, setFixedNumbers] = useState<number[]>([]);
  const [excludedNumbers, setExcludedNumbers] = useState<number[]>([]);
  const [pickerTool, setPickerTool] = useState<'fixed' | 'excluded'>('fixed');
  const [error, setError] = useState<string | null>(null);
  const [lastPresetToken, setLastPresetToken] = useState<number>(presetRequest?.token ?? 0);

  // Estados do Fechamento Matemático
  const wheelPresets = useMemo(() => getWheelPresets(lottery), [lottery]);
  const [selectedWheelPresetId, setSelectedWheelPresetId] = useState<string>(
    wheelPresets[0]?.id ?? ''
  );
  const [wheelPool, setWheelPool] = useState<number[]>([]);
  const [wheelMaxGames, setWheelMaxGames] = useState<number>(20);
  const [wheelResult, setWheelResult] = useState<WheelResult | null>(null);
  const [wheelError, setWheelError] = useState<string | null>(null);

  // Estados de Importação Manual
  const [manualText, setManualText] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualQuotas, setManualQuotas] = useState<number>(6);

  // Estado de edição individual de um jogo
  const [editingGame, setEditingGame] = useState<{
    id: string;
    index: number;
    targetK: number;
    dezenas: number[];
  } | null>(null);

  useEffect(() => {
    setSelectedWheelPresetId(wheelPresets[0]?.id ?? '');
    setWheelPool([]);
    setWheelResult(null);
    setWheelError(null);
    setManualText('');
    setEditingGame(null);
  }, [lottery, wheelPresets]);

  const activeWheelPreset =
    wheelPresets.find((p) => p.id === selectedWheelPresetId) ?? wheelPresets[0];

  const manualParsed = useMemo(
    () => (manualText.trim() ? parseManualGamesText(manualText, lottery) : null),
    [manualText, lottery]
  );

  const handleSelectTopEliteForWheel = () => {
    const count = activeWheelPreset?.defaultPool ?? Math.min(spec.totalBalls, spec.minNumbersPerGame + 3);
    const topNums = stats.topProbable
      .slice(0, count)
      .map((m) => m.dezena)
      .sort((a, b) => a - b);
    setWheelPool(topNums);
    setWheelResult(null);
    setWheelError(null);
  };

  const toggleWheelNumber = (num: number) => {
    setWheelError(null);
    setWheelResult(null);
    setWheelPool((prev) => {
      if (prev.includes(num)) return prev.filter((n) => n !== num);
      if (prev.length >= (activeWheelPreset?.maxPool ?? 20)) {
        setWheelError(
          `Este preset suporta até ${activeWheelPreset?.maxPool ?? 20} dezenas no grupo.`
        );
        return prev;
      }
      return [...prev, num].sort((a, b) => a - b);
    });
  };

  const handleRunWheel = () => {
    if (!activeWheelPreset) return;
    setWheelError(null);
    try {
      const res = generateMathematicalWheel({
        lottery,
        pool: wheelPool,
        k: activeWheelPreset.k,
        guaranteeHits: activeWheelPreset.guaranteeHits,
        ifHits: activeWheelPreset.ifHits,
        maxGames: wheelMaxGames,
      });
      setWheelResult(res);
    } catch (err) {
      setWheelError(
        err instanceof Error ? err.message : 'Erro ao calcular fechamento matemático.'
      );
    }
  };

  const handleSaveWheelAsBolao = () => {
    if (!wheelResult || wheelResult.games.length === 0) return;
    const bolao = buildBolaoFromGameLists({
      lottery,
      name:
        bolaoName.trim() ||
        `Fechamento ${spec.name} ${activeWheelPreset?.shortLabel ?? ''} (${wheelResult.poolSize} dez.)`,
      gamesDezenas: wheelResult.games,
      quotasCount,
      viradaMode: specialMode,
      stats,
      sourceLabel: `Fechamento matemático (${wheelResult.coveragePct}% coberto)`,
    });
    onBolaoGenerated(bolao);
  };

  const handleImportManualBolao = () => {
    if (!manualParsed || manualParsed.validGames.length === 0) return;
    try {
      const bolao = buildBolaoFromGameLists({
        lottery,
        name:
          manualName.trim() ||
          `Bolão Manual ${spec.name} (${manualParsed.validGames.length} jogos)`,
        gamesDezenas: manualParsed.validGames,
        ...(isMaisMilionaria && manualParsed.validTrevos
          ? { gamesTrevos: manualParsed.validTrevos }
          : {}),
        quotasCount: manualQuotas,
        viradaMode: specialMode,
        stats,
        sourceLabel: 'Jogos importados manualmente',
      });
      onBolaoGenerated(bolao);
      setManualText('');
      setManualName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao importar jogos.');
    }
  };

  const handleToggleLockGame = (gameId: string) => {
    if (!activeBolao || !onUpdateBolao) return;
    const nextGames = activeBolao.games.map((g) =>
      g.id === gameId ? { ...g, locked: !g.locked } : g
    );
    onUpdateBolao({ ...activeBolao, games: nextGames });
  };

  const handleRegenerateOne = (gameId: string) => {
    if (!activeBolao || !onUpdateBolao) return;
    onUpdateBolao(regenerateSingleGame(activeBolao, gameId, stats));
  };

  const handleRegenerateUnlocked = () => {
    if (!activeBolao || !onUpdateBolao) return;
    onUpdateBolao(regenerateUnlockedGames(activeBolao, stats));
  };

  const handleSaveEditedGame = () => {
    if (!activeBolao || !onUpdateBolao || !editingGame) return;
    if (editingGame.dezenas.length !== editingGame.targetK) return;
    const nextGames = activeBolao.games.map((g) =>
      g.id === editingGame.id
        ? { ...g, dezenas: [...editingGame.dezenas].sort((a, b) => a - b), locked: true }
        : g
    );
    onUpdateBolao(recomputeBolaoMetrics({ ...activeBolao, games: nextGames }, stats));
    setEditingGame(null);
  };

  useEffect(() => {
    setNumbersPerGame((prev) =>
      Math.max(spec.minNumbersPerGame, Math.min(spec.maxNumbersPerGame, prev))
    );
    setFixedNumbers((prev) => prev.filter((n) => n <= spec.totalBalls));
    setExcludedNumbers((prev) => prev.filter((n) => n <= spec.totalBalls));
    setError(null);
  }, [lottery, spec.minNumbersPerGame, spec.maxNumbersPerGame, spec.totalBalls]);

  useEffect(() => {
    if (specialMode) {
      setFilters((prev) =>
        prev.antiPrizeSplit ? prev : { ...prev, antiPrizeSplit: true }
      );
    }
  }, [specialMode]);

  if (presetRequest && presetRequest.token !== lastPresetToken) {
    setLastPresetToken(presetRequest.token);
    setGamesCount(Math.max(1, Math.min(50, presetRequest.gamesCount)));
    setNumbersPerGame(
      Math.max(
        spec.minNumbersPerGame,
        Math.min(spec.maxNumbersPerGame, presetRequest.numbersPerGame)
      )
    );
    if (presetRequest.weightMode) {
      setWeightMode(presetRequest.weightMode);
    }
  }

  const clampedK = Math.max(
    spec.minNumbersPerGame,
    Math.min(spec.maxNumbersPerGame, numbersPerGame)
  );
  const priceRule = useMemo(
    () => getPriceRule(clampedK, lottery, isMaisMilionaria ? trevosPerGame : 2),
    [clampedK, lottery, isMaisMilionaria, trevosPerGame]
  );
  const estimatedCost = priceRule.price * gamesCount;
  const estimatedQuota = estimatedCost / Math.max(1, quotasCount);

  const sumBounds = useMemo(
    () => getSumBounds(clampedK, stats, lottery),
    [clampedK, stats, lottery]
  );
  const evenOddBounds = useMemo(
    () => getEvenOddBounds(clampedK, lottery),
    [clampedK, lottery]
  );
  const maxAllowedConsec = useMemo(
    () => getMaxAllowedConsecutive(clampedK, lottery),
    [clampedK, lottery]
  );
  const rowLimit = useMemo(() => getMaxPerRow(clampedK, lottery), [clampedK, lottery]);
  const minAbove31 = useMemo(() => getMinAbove31(clampedK, lottery), [clampedK, lottery]);
  const baseOverlap = useMemo(() => getBaseMaxOverlap(clampedK, lottery), [clampedK, lottery]);

  const caixaAlerts = useMemo(
    () => validateCaixaBolao(gamesCount, clampedK, quotasCount, lottery),
    [gamesCount, clampedK, quotasCount, lottery]
  );

  const toggleNumber = (num: number) => {
    setError(null);
    if (pickerTool === 'fixed') {
      if (fixedNumbers.includes(num)) {
        setFixedNumbers((prev) => prev.filter((n) => n !== num));
      } else {
        if (fixedNumbers.length >= clampedK) {
          setError(`Você só pode fixar até ${clampedK} dezenas para jogos de ${clampedK}.`);
          return;
        }
        setExcludedNumbers((prev) => prev.filter((n) => n !== num));
        setFixedNumbers((prev) => [...prev, num].sort((a, b) => a - b));
      }
    } else {
      if (excludedNumbers.includes(num)) {
        setExcludedNumbers((prev) => prev.filter((n) => n !== num));
      } else {
        setFixedNumbers((prev) => prev.filter((n) => n !== num));
        setExcludedNumbers((prev) => [...prev, num].sort((a, b) => a - b));
      }
    }
  };

  const handleGenerate = (
    overrideMode?: WeightMode,
    overrideFilters?: GeneratorFilters
  ) => {
    setError(null);
    const modeToUse = overrideMode ?? weightMode;
    const filtersToUse = overrideFilters ?? filters;
    if (overrideMode) setWeightMode(overrideMode);
    if (overrideFilters) setFilters(overrideFilters);
    try {
      const bolao = generateBolao(
        {
          lottery,
          name: bolaoName.trim() || undefined,
          gamesCount,
          numbersPerGame: clampedK,
          ...(isMaisMilionaria ? { trevosPerGame } : {}),
          weightMode: modeToUse,
          viradaMode: specialMode,
          fixedNumbers,
          excludedNumbers,
          filters: filtersToUse,
          quotasCount,
        },
        stats
      );
      onBolaoGenerated(bolao);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível gerar o bolão.'
      );
    }
  };

  const probAnalysis = useMemo(() => {
    if (!activeBolao) return null;
    return analyzeBolaoProbabilities(activeBolao, stats);
  }, [activeBolao, stats]);

  const displayedGames = useMemo(() => {
    if (!activeBolao) return [];
    const list = [...activeBolao.games];
    if (sortGamesBy === 'probability' && probAnalysis) {
      list.sort((a, b) => {
        const ra = probAnalysis.perGameReports[a.id];
        const rb = probAnalysis.perGameReports[b.id];
        return (
          (rb?.affinityScorePct ?? 0) - (ra?.affinityScorePct ?? 0) ||
          (rb?.hit3PlusPct ?? 0) - (ra?.hit3PlusPct ?? 0) ||
          a.index - b.index
        );
      });
    }
    return list;
  }, [activeBolao, sortGamesBy, probAnalysis]);

  const toggleFilter = (key: keyof GeneratorFilters) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeSpec = getLotterySpec(activeBolao?.config.lottery ?? lottery);
  const activeIsQuina = activeSpec.id === 'quina';
  const activeIsLotofacil = activeSpec.id === 'lotofacil';
  const activeIsMaisMilionaria = activeSpec.id === 'maismilionaria';
  const maxHeat = activeBolao ? Math.max(1, ...activeBolao.heatmap) : 1;

  const cardClass =
    'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800';
  const accentBtn = isMaisMilionaria
    ? 'from-sky-600 to-cyan-600 hover:from-sky-500 hover:to-cyan-500'
    : isLotofacil
    ? 'from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500'
    : isQuina
    ? 'from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500'
    : 'from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500';
  const activeBallClass = activeIsMaisMilionaria
    ? 'bg-sky-100 text-sky-900 ring-1 ring-sky-300 dark:bg-sky-500/25 dark:text-sky-200 dark:ring-sky-400/40'
    : activeIsLotofacil
    ? 'bg-purple-100 text-purple-900 ring-1 ring-purple-300 dark:bg-purple-500/25 dark:text-purple-200 dark:ring-purple-400/40'
    : activeIsQuina
    ? 'bg-indigo-100 text-indigo-900 ring-1 ring-indigo-300 dark:bg-indigo-500/25 dark:text-indigo-200 dark:ring-indigo-400/40'
    : 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-500/25 dark:text-emerald-200 dark:ring-emerald-400/40';

  return (
    <div className="space-y-6">
      {/* Sub-abas do Gerador */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setGenMode('stats')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            genMode === 'stats'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          <Dices className="h-4 w-4" />
          Gerador Estatístico
        </button>
        <button
          type="button"
          onClick={() => setGenMode('wheel')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            genMode === 'wheel'
              ? 'bg-amber-500 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          <Layers className="h-4 w-4" />
          Fechamento Matemático
        </button>
        <button
          type="button"
          onClick={() => setGenMode('manual')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
            genMode === 'manual'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
          }`}
        >
          <FileText className="h-4 w-4" />
          Importar Jogos Manuais
        </button>
      </div>

      {genMode === 'wheel' && activeWheelPreset && (
        <div className={cardClass}>
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                <Layers className="h-5 w-5 text-amber-500" />
                Fechamento Matemático (Desdobramento) — {spec.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Escolha um grupo de dezenas e gere o menor conjunto de jogos simples que{' '}
                <strong>garante</strong> a premiação se as sorteadas caírem no seu grupo.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSelectTopEliteForWheel}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600"
            >
              <Zap className="h-3.5 w-3.5" />
              Usar Top {activeWheelPreset.defaultPool} Elite
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Garantia do Fechamento
                </label>
                <div className="space-y-2">
                  {wheelPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedWheelPresetId(preset.id);
                        setWheelResult(null);
                        setWheelError(null);
                      }}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        activeWheelPreset.id === preset.id
                          ? 'border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-500/15'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                        <span>{preset.label}</span>
                        <span className="rounded bg-amber-200/80 px-1.5 py-0.5 font-mono text-[10px] text-amber-950 dark:bg-amber-500/20 dark:text-amber-300">
                          {preset.minPool}–{preset.maxPool} dez.
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {preset.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Limite máx. de jogos</span>
                  <span className="font-mono font-bold text-amber-600">{wheelMaxGames}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={50}
                  value={wheelMaxGames}
                  onChange={(e) => setWheelMaxGames(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>

              {wheelError && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
                  {wheelError}
                </div>
              )}

              <button
                type="button"
                onClick={handleRunWheel}
                disabled={wheelPool.length < activeWheelPreset.k}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 py-3 text-sm font-extrabold text-white shadow-md transition hover:brightness-105 disabled:opacity-40"
              >
                <Layers className="h-4 w-4" />
                Calcular Fechamento ({wheelPool.length}/{activeWheelPreset.maxPool} dez.)
              </button>

              {wheelResult && (
                <div className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 dark:border-emerald-500/40 dark:bg-emerald-500/10">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      {wheelResult.exactVerification
                        ? 'Cobertura Matemática EXATA'
                        : 'Cobertura Estimada (amostra 2.500)'}
                    </span>
                    <span className="font-mono text-lg font-black text-emerald-700 dark:text-emerald-300">
                      {wheelResult.coveragePct.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="rounded-lg bg-white p-2 dark:bg-slate-800">
                      <div className="text-[10px] text-slate-500">Jogos gerados</div>
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {wheelResult.games.length}x {activeWheelPreset.k} dez.
                      </div>
                    </div>
                    <div className="rounded-lg bg-white p-2 dark:bg-slate-800">
                      <div className="text-[10px] text-slate-500">Custo total</div>
                      <div className="font-extrabold text-amber-700 dark:text-amber-300">
                        {formatBRL(wheelResult.cost)}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-700 dark:text-slate-300">
                    Cenários cobertos:{' '}
                    <strong>
                      {wheelResult.coveredScenarios.toLocaleString('pt-BR')}/
                      {wheelResult.totalScenarios.toLocaleString('pt-BR')}
                    </strong>
                    {wheelResult.truncated && ' (aumente o limite de jogos para atingir 100%)'}
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveWheelAsBolao}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500"
                  >
                    <Check className="h-4 w-4" />
                    Salvar Fechamento como Bolão Ativo
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  Selecione de {activeWheelPreset.minPool} a {activeWheelPreset.maxPool}{' '}
                  dezenas ({wheelPool.length} marcadas)
                </span>
                {wheelPool.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setWheelPool([]);
                      setWheelResult(null);
                    }}
                    className="font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  >
                    Limpar grupo
                  </button>
                )}
              </div>
              <div
                className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 ${
                  spec.gridCols === 5 ? 'mx-auto max-w-xs grid-cols-5' : 'grid-cols-10'
                }`}
              >
                {Array.from({ length: spec.totalBalls }, (_, i) => {
                  const num = i + 1;
                  const active = wheelPool.includes(num);
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => toggleWheelNumber(num)}
                      className={`flex aspect-square items-center justify-center rounded-md border font-mono text-xs font-bold transition ${
                        active
                          ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {formatPad2(num)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {genMode === 'manual' && (
        <div className={cardClass}>
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <FileText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            Importar Jogos Manuais (WhatsApp / Papel) — {spec.name}
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Cole 1 jogo por linha (aceita espaços, traços, vírgulas ou formato{' '}
            <code>Jogo 01: 04 12 23 38 47 59</code>). Todos os jogos serão validados para
            visualização no Volante e Conferidor.
          </p>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <textarea
                rows={7}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder={
                  isLotofacil
                    ? 'Ex.:\n01 02 03 05 06 08 10 12 13 15 17 19 20 22 24\nJogo 02: 01, 04, 05, 07, 09, 10, 11, 14, 15, 16, 18, 20, 21, 23, 25'
                    : isQuina
                    ? 'Ex.:\n05 18 32 49 71\nJogo 02: 02 - 14 - 38 - 55 - 79'
                    : 'Ex.:\n04 12 23 38 47 59\nJogo 02: 07 - 15 - 28 - 34 - 46 - 58'
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Nome do bolão (opcional)"
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={manualQuotas}
                  onChange={(e) =>
                    setManualQuotas(Math.max(1, Math.min(100, Number(e.target.value) || 1)))
                  }
                  placeholder="Cotas"
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-5 dark:border-slate-700 dark:bg-slate-900">
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Pré-validação em tempo real
                </div>
                {!manualParsed ? (
                  <p className="text-xs text-slate-400">
                    Cole suas dezenas ao lado para validar automaticamente.
                  </p>
                ) : (
                  <>
                    <div className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {manualParsed.validGames.length}{' '}
                      {manualParsed.validGames.length === 1 ? 'jogo válido' : 'jogos válidos'}
                      {manualParsed.detectedK ? ` (padrão: ${manualParsed.detectedK} dez.)` : ''}
                    </div>
                    {manualParsed.errors.length > 0 && (
                      <div className="max-h-24 space-y-1 overflow-y-auto rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                        {manualParsed.errors.map((err, i) => (
                          <div key={i}>• {err}</div>
                        ))}
                      </div>
                    )}
                    <div className="max-h-28 space-y-1 overflow-y-auto font-mono text-[11px]">
                      {manualParsed.validGames.slice(0, 8).map((g, idx) => (
                        <div
                          key={idx}
                          className="rounded bg-white px-2 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          #{formatPad2(idx + 1)}: {g.map(formatPad2).join(' ')}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={!manualParsed || manualParsed.validGames.length === 0}
                onClick={handleImportManualBolao}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-40"
              >
                <Check className="h-4 w-4" />
                Criar Bolão com estes Jogos
              </button>
            </div>
          </div>
        </div>
      )}

      {genMode === 'stats' && (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Coluna de Configuração */}
        <div className="space-y-5 xl:col-span-7">
          <div className={cardClass}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
                <Dices
                  className={`h-5 w-5 ${
                    isQuina
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : isVirada
                      ? 'text-amber-500'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                />
                Gerar Bolão — {specialMode ? spec.specialName : spec.name}
              </h2>
              <button
                type="button"
                onClick={() => onToggleSpecialMode(!specialMode)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  specialMode
                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-amber-300 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {specialMode
                  ? `Foco: ${spec.specialName}`
                  : `Opcional: ${spec.specialName}`}
              </button>
            </div>

            {specialMode && (
              <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
                <strong className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Modo {spec.specialName} 2026 Ativo
                </strong>
                <p className="mt-1">
                  Bloqueia todas as{' '}
                  <strong>{stats.drawnCombinations.size.toLocaleString('pt-BR')}</strong>{' '}
                  combinações históricas da {spec.name}, reforça o peso das dezenas mais
                  presentes nas <strong>{stats.viradaDrawsCount}</strong> edições da{' '}
                  {spec.specialName} e prioriza o filtro anti-divisão (≥ {minAbove31}{' '}
                  dezenas acima de 31).
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nome do Bolão (opcional)
                </label>
                <input
                  type="text"
                  value={bolaoName}
                  onChange={(e) => setBolaoName(e.target.value)}
                  placeholder={`Ex.: Família Silva — ${specialMode ? spec.specialName : spec.name}`}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:placeholder-slate-500"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Quantidade de Jogos
                  </span>
                  <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                    {gamesCount}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={50}
                  value={gamesCount}
                  onChange={(e) => setGamesCount(Number(e.target.value))}
                  className={`w-full ${isQuina ? 'accent-indigo-600' : 'accent-emerald-600'}`}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_GAMES_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setGamesCount(n)}
                      className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold transition ${
                        gamesCount === n
                          ? isQuina
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {n}x
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Dezenas por Jogo
                  </span>
                  <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                    {clampedK} ({formatBRL(priceRule.price)}/jogo)
                  </span>
                </div>
                <input
                  type="range"
                  min={spec.minNumbersPerGame}
                  max={spec.maxNumbersPerGame}
                  value={clampedK}
                  onChange={(e) => {
                    const nextK = Number(e.target.value);
                    setNumbersPerGame(nextK);
                    if (fixedNumbers.length > nextK) {
                      setFixedNumbers((prev) => prev.slice(0, nextK));
                    }
                  }}
                  className="w-full accent-amber-500"
                />
                <div className="mt-1.5 flex justify-between text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{spec.minNumbersPerGame} dez.</span>
                  <span>
                    {Math.round((spec.minNumbersPerGame + spec.maxNumbersPerGame) / 2)} dez.
                  </span>
                  <span>{spec.maxNumbersPerGame} dez.</span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Dividir em quantas cotas?
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={quotasCount}
                  onChange={(e) =>
                    setQuotasCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Custo Estimado ({spec.name} 2026)
                </span>
                <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-amber-300">
                  {formatBRL(estimatedCost)}
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-300">
                  {formatBRL(estimatedQuota)} por cota ({quotasCount}x)
                </span>
              </div>
            </div>

            {isMaisMilionaria && (
              <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-500/35 dark:bg-sky-500/10">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-sky-900 dark:text-sky-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Clover className="h-4 w-4" /> Quantos Trevos por jogo?
                  </span>
                  <span className="font-mono">{trevosPerGame} trevos (de 1 a 6)</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 3, 4, 5, 6].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTrevosPerGame(t)}
                      className={`rounded-lg border py-1.5 font-mono text-xs font-extrabold transition ${
                        trevosPerGame === t
                          ? 'border-sky-700 bg-sky-600 text-white shadow-sm'
                          : 'border-sky-200 bg-white text-sky-800 hover:bg-sky-100 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300'
                      }`}
                    >
                      {t} T
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Modos de ponderação */}
            <div className="mt-5">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Modo de Ponderação
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {WEIGHT_MODES.map((m) => {
                  const isElite = m.id === 'probabilidade';
                  const active = weightMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setWeightMode(m.id)}
                      className={`rounded-xl border p-3 text-left transition ${isElite ? 'sm:col-span-2' : ''} ${
                        active
                          ? isElite
                            ? 'border-amber-400 bg-amber-50 shadow-sm ring-1 ring-amber-300 dark:border-amber-500/60 dark:bg-amber-500/15'
                            : isQuina
                            ? 'border-indigo-500 bg-indigo-50 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/15'
                            : 'border-emerald-500 bg-emerald-50 shadow-sm dark:border-emerald-400 dark:bg-emerald-500/15'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                          {isElite && <Trophy className="h-3.5 w-3.5 text-amber-500" />}
                          {m.title}
                        </span>
                        {m.badge && (
                          <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-amber-950 dark:bg-amber-500/25 dark:text-amber-200">
                            {m.badge}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {m.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 7 Filtros combinatórios (colapsável para simplicidade) */}
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-emerald-600" />
                  Personalizar Filtros Avançados (opcional)
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    {Object.values(filters).filter(Boolean).length}/7 ligados
                  </span>
                  {showAdvancedFilters ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>
              {showAdvancedFilters && (
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      key: 'blockHistorical',
                      title: 'Bloquear prêmio máx. já sorteado',
                      desc: `${stats.drawnCombinations.size.toLocaleString('pt-BR')} combinações históricas`,
                    },
                    {
                      key: 'sumRange',
                      title: `Soma central (${sumBounds.min}–${sumBounds.max})`,
                      desc:
                        clampedK === spec.drawnBalls
                          ? 'Percentis reais P10–P90'
                          : `μ=${sumBounds.mean} ± 1.28σ hipergeométrico`,
                    },
                    {
                      key: 'evenOddBalance',
                      title: `Pares/Ímpares (${evenOddBounds.minEven}–${evenOddBounds.maxEven} pares)`,
                      desc: 'Equilíbrio 30% a 70%',
                    },
                    {
                      key: 'noThreeConsecutive',
                      title: `Proibir ${maxAllowedConsec + 1}+ consecutivos`,
                      desc: isLotofacil
                        ? `Máx. ${maxAllowedConsec} seguidos na Lotofácil`
                        : 'Ex.: evita sequências como 14, 15, 16',
                    },
                    {
                      key: 'maxPerRow',
                      title: `Limite por linha (máx. ${rowLimit})`,
                      desc: `Evita concentração em linhas de 01 a ${spec.totalBalls}`,
                    },
                    {
                      key: 'antiPrizeSplit',
                      title: `Anti-divisão (≥ ${minAbove31} dez. > ${spec.antiSplitThreshold})`,
                      desc: isLotofacil
                        ? 'Fora da faixa de meses (01–12)'
                        : 'Reduz viés de datas de aniversário',
                    },
                    {
                      key: 'maxOverlap',
                      title: `Sobreposição máx. ${baseOverlap}`,
                      desc: 'Relaxamento progressivo se necessário',
                    },
                  ] as Array<{ key: keyof GeneratorFilters; title: string; desc: string }>
                ).map((item) => {
                  const active = filters[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition ${
                        active
                          ? isQuina
                            ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-500/45 dark:bg-indigo-500/10'
                            : 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/45 dark:bg-emerald-500/10'
                          : 'border-slate-200 bg-slate-50 opacity-70 dark:border-slate-700 dark:bg-slate-900/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleFilter(item.key)}
                        className={`mt-0.5 h-4 w-4 rounded ${
                          isQuina ? 'accent-indigo-600' : 'accent-emerald-600'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-400">
                          {item.desc}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
              )}
            </div>

            {/* Alertas automáticos da Caixa */}
            <div className="mt-4 space-y-2">
              {caixaAlerts.map((alert, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                    alert.level === 'error'
                      ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200'
                      : alert.level === 'warning'
                      ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
                      : 'border-sky-200 bg-sky-50 text-sky-900 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-300'
                  }`}
                >
                  {alert.level === 'info' ? (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <div>
                    <strong className="font-semibold">{alert.title}:</strong> {alert.message}
                  </div>
                </div>
              ))}
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800 dark:border-red-500/50 dark:bg-red-500/15 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleGenerate('probabilidade', DEFAULT_FILTERS)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:from-amber-400 hover:to-amber-500 active:scale-[0.99]"
              >
                <Zap className="h-4 w-4" />
                Gerar Maior Probabilidade
              </button>
              <button
                type="button"
                onClick={() => handleGenerate()}
                className={`flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r px-4 py-3.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] ${accentBtn}`}
              >
                <Sparkles className="h-4 w-4" />
                Gerar ({gamesCount}x {clampedK} dez.)
              </button>
            </div>
          </div>
        </div>

        {/* Coluna Mini-Volante Fixos/Excluídos + Bolões Salvos */}
        <div className="space-y-5 xl:col-span-5">
          <div className={cardClass}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Fixos &amp; Excluídos ({spec.gridRows}×{spec.gridCols} • 01–{spec.totalBalls})
              </h3>
              {(fixedNumbers.length > 0 || excludedNumbers.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setFixedNumbers([]);
                    setExcludedNumbers([]);
                    setError(null);
                  }}
                  className="text-[11px] font-semibold text-slate-600 underline hover:text-slate-900 dark:text-slate-300"
                >
                  Limpar seleção
                </button>
              )}
            </div>

            <div className="mb-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPickerTool('fixed')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                  pickerTool === 'fixed'
                    ? 'border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Fixos ({fixedNumbers.length})
              </button>
              <button
                type="button"
                onClick={() => setPickerTool('excluded')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition ${
                  pickerTool === 'excluded'
                    ? 'border-red-400 bg-red-50 text-red-800 dark:bg-red-500/20 dark:text-red-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                }`}
              >
                <Ban className="h-3.5 w-3.5" />
                Excluídos ({excludedNumbers.length})
              </button>
            </div>

            <div className="grid grid-cols-10 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
              {Array.from({ length: spec.totalBalls }, (_, idx) => {
                const num = idx + 1;
                const isFixed = fixedNumbers.includes(num);
                const isExcluded = excludedNumbers.includes(num);
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => toggleNumber(num)}
                    className={`flex aspect-square items-center justify-center rounded-md border font-mono text-[11px] font-bold transition ${
                      isFixed
                        ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                        : isExcluded
                        ? 'border-red-300 bg-red-100 text-red-700 line-through dark:border-red-500/60 dark:bg-red-500/20 dark:text-red-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {formatPad2(num)}
                  </button>
                );
              })}
            </div>

            <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              Clique em uma dezena para{' '}
              {pickerTool === 'fixed'
                ? 'obrigá-la em todos os jogos'
                : 'excluí-la de todos os jogos'}
              .
            </p>
          </div>

          <div className={cardClass}>
            <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
              Bolões Salvos — {spec.name} ({savedBoloes.length})
            </h3>
            {savedBoloes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhum bolão da {spec.name} salvo ainda. Gere um ao lado para salvar
                automaticamente no navegador.
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {savedBoloes.map((b) => {
                  const isActive = activeBolao?.id === b.id;
                  return (
                    <div
                      key={b.id}
                      onClick={() => onSelectBolao(b.id)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition ${
                        isActive
                          ? 'border-amber-400 bg-amber-50/70 dark:border-amber-500/60 dark:bg-amber-500/10'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {b.name}
                          </span>
                          {b.config.viradaMode && (
                            <span className="shrink-0 rounded-full bg-amber-200/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-950 dark:bg-amber-500/20 dark:text-amber-300">
                              {spec.specialShortName}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {b.games.length}x {b.config.numbersPerGame} dez. • Cob.{' '}
                          {b.coverageCount}/{spec.totalBalls} • {formatBRL(b.totalCost)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteBolao(b.id);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-500/20 dark:hover:text-red-300"
                        title="Excluir bolão"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Resumo do Bolão Ativo + Probabilidades + Mapa de Calor */}
      {activeBolao && (
        <div className="space-y-5 rounded-2xl border border-amber-300/80 bg-white p-5 shadow-md dark:border-amber-500/40 dark:bg-slate-800">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center dark:border-slate-700">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                Bolão Ativo • {activeSpec.name}
              </span>
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                {activeBolao.name}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {activeBolao.games.length} jogos de {activeBolao.config.numbersPerGame} dezenas •
                Total{' '}
                <strong className="text-slate-900 dark:text-amber-300">
                  {formatBRL(activeBolao.totalCost)}
                </strong>{' '}
                • {activeBolao.quotasCount} cotas de{' '}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {formatBRL(activeBolao.costPerQuota)}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenVolante}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600 sm:text-sm"
            >
              Passar a Limpo no Volante
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {activeBolao.relaxationNotes.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <strong className="font-semibold">
                Relaxamento progressivo de sobreposição aplicado ({activeBolao.relaxationNotes.length}{' '}
                {activeBolao.relaxationNotes.length === 1 ? 'jogo' : 'jogos'}):
              </strong>{' '}
              limite suavizado até no máximo {activeBolao.maxOverlapAchieved} dezenas em comum.
            </div>
          )}

          {probAnalysis && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-amber-300">
                    <Target className="h-4 w-4 text-amber-500" />
                    Probabilidades Reais &amp; % de Maior Quantidade de Acertos
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Cálculo hipergeométrico exato ({activeSpec.name}) + backtest nos{' '}
                    {probAnalysis.totalDrawsEvaluated.toLocaleString('pt-BR')} sorteios históricos.
                  </p>
                </div>
                <span className="rounded-full border border-amber-300 bg-amber-100 px-3 py-1 font-mono text-xs font-extrabold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300">
                  Score Médio: {probAnalysis.avgAffinityScorePct.toFixed(1).replace('.', ',')}%
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-amber-300 bg-white p-3.5 shadow-sm dark:border-amber-500/40 dark:bg-slate-800">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <span>
                      {activeIsLotofacil
                        ? 'Prêmio (11+ Acertos)'
                        : activeIsQuina
                        ? 'Prêmio (2+ Duque+)'
                        : 'Prêmio (4+ Acertos)'}
                    </span>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
                      {probAnalysis.chanceMultiplier.toLocaleString('pt-BR')}x
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                    {formatProbabilityPct(probAnalysis.mathOfficialPrizePct)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {probAnalysis.mathOfficialPrizeOdds} •{' '}
                    {activeIsLotofacil
                      ? `15 ac.: ${probAnalysis.mathLoto15Odds ?? '—'}`
                      : activeIsQuina
                      ? `Quina: ${probAnalysis.mathQuinaOdds}`
                      : `Sena: ${probAnalysis.mathSenaOdds}`}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {activeIsLotofacil ? '12+ Acertos' : 'Terno+ (3+ Acertos)'}
                  </div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatProbabilityPct(
                      activeIsLotofacil
                        ? probAnalysis.mathLoto12PlusPct ?? 0
                        : probAnalysis.mathTerno3PlusPct
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {activeIsLotofacil
                      ? probAnalysis.mathLoto12Odds
                      : probAnalysis.mathTernoOdds}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {activeIsLotofacil
                      ? '13+ Acertos'
                      : activeIsQuina
                      ? 'Quadra+ (4+ Acertos)'
                      : 'Duque+ (2+ Acertos)'}
                  </div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">
                    {formatProbabilityPct(
                      activeIsLotofacil
                        ? probAnalysis.mathLoto13PlusPct ?? 0
                        : activeIsQuina
                        ? probAnalysis.mathQuadra4PlusPct
                        : probAnalysis.mathDuque2PlusPct
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {activeIsLotofacil
                      ? probAnalysis.mathLoto13Odds
                      : activeIsQuina
                      ? probAnalysis.mathQuadraOdds
                      : probAnalysis.mathDuqueOdds}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {activeIsLotofacil ? 'Cobertura de Pares' : 'Eficiência de Fechamento'}
                  </div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                    {probAnalysis.quadraCoverageEfficiencyPct.toFixed(1).replace('.', ',')}%
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {activeIsLotofacil
                      ? `${probAnalysis.uniquePairs} duplas cobertas`
                      : `${probAnalysis.uniqueQuads.toLocaleString('pt-BR')} quadras • ${probAnalysis.uniqueTriples.toLocaleString('pt-BR')} ternos`}
                  </div>
                </div>
              </div>

              {/* Backtest Histórico */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-800">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <BarChart2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Backtest Histórico ({probAnalysis.totalDrawsEvaluated.toLocaleString('pt-BR')}{' '}
                    concursos reais)
                  </span>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                      Recorde: {probAnalysis.bestHistoricalHit.hits} acertos
                    </span>
                    <span className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                      {probAnalysis.summaryRecordBadge}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {probAnalysis.historicalTiers.map((tier) => (
                    <div key={tier.minHits}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {tier.label}
                        </span>
                        <span className="font-mono font-bold text-slate-900 dark:text-amber-300">
                          {formatProbabilityPct(tier.pct)} ({tier.drawsCount}x)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                        <div
                          className={`h-full rounded-full ${
                            tier.minHits === 4
                              ? 'bg-gradient-to-r from-amber-400 to-amber-500'
                              : tier.minHits === 3
                              ? 'bg-emerald-500'
                              : 'bg-indigo-500'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(tier.drawsCount > 0 ? 2 : 0, tier.pct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Mapa de Calor */}
            <div className="lg:col-span-5">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Mapa de Calor ({activeSpec.gridRows}×{activeSpec.gridCols})
                </h4>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                  Cobertura: {activeBolao.coverageCount}/{activeSpec.totalBalls}
                </span>
              </div>

              <div
                className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 ${
                  activeSpec.gridCols === 5 ? 'mx-auto max-w-xs grid-cols-5' : 'grid-cols-10'
                }`}
              >
                {activeBolao.heatmap.map((count, idx) => {
                  const num = idx + 1;
                  const intensity = count / maxHeat;
                  const bgStyle =
                    count === 0
                      ? 'bg-white text-slate-300 border-slate-200 dark:bg-slate-800/60 dark:text-slate-600 dark:border-slate-700'
                      : intensity >= 0.8
                      ? 'bg-amber-500 text-white border-amber-600 font-extrabold shadow-sm'
                      : intensity >= 0.5
                      ? activeIsQuina
                        ? 'bg-indigo-600 text-white border-indigo-700 font-bold'
                        : 'bg-emerald-600 text-white border-emerald-700 font-bold'
                      : activeIsQuina
                      ? 'bg-indigo-100 text-indigo-900 border-indigo-200 font-semibold dark:bg-indigo-500/30 dark:text-indigo-200 dark:border-indigo-400/40'
                      : 'bg-emerald-100 text-emerald-900 border-emerald-200 font-semibold dark:bg-emerald-500/30 dark:text-emerald-200 dark:border-emerald-400/40';
                  return (
                    <div
                      key={num}
                      className={`flex flex-col items-center justify-center rounded-md border py-1 font-mono text-[10px] leading-tight ${bgStyle}`}
                      title={`Dezena ${formatPad2(num)}: aparece ${count}x no bolão`}
                    >
                      <span>{formatPad2(num)}</span>
                      <span className="text-[8px] opacity-85">{count}x</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lista de jogos */}
            <div className="lg:col-span-7">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Jogos Gerados ({activeBolao.games.length})
                  </h4>
                  {onUpdateBolao && (
                    <button
                      type="button"
                      onClick={handleRegenerateUnlocked}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                      title="Regera apenas os jogos destravados, preservando os travados"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Regerar Destravados
                    </button>
                  )}
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setSortGamesBy('order')}
                    className={`rounded-md px-2 py-1 font-semibold transition ${
                      sortGamesBy === 'order'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Ordem do Volante
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortGamesBy('probability')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${
                      sortGamesBy === 'probability'
                        ? 'bg-amber-500 text-white shadow-sm'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <Trophy className="h-3 w-3" />
                    Maior % de Prob.
                  </button>
                </div>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {displayedGames.map((game) => {
                  const report = probAnalysis?.perGameReports[game.id];
                  return (
                    <div
                      key={game.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                        game.locked
                          ? 'border-amber-300 bg-amber-50/50 dark:border-amber-500/40 dark:bg-amber-500/10'
                          : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 font-mono text-xs font-extrabold text-slate-500 dark:text-amber-300">
                          #{formatPad2(game.index)}
                        </span>
                        {game.dezenas.map((n) => (
                          <span
                            key={n}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-extrabold ${activeBallClass}`}
                          >
                            {formatPad2(n)}
                          </span>
                        ))}
                        {game.trevos && game.trevos.length > 0 && (
                          <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-extrabold text-sky-900 dark:bg-sky-500/20 dark:text-sky-200">
                            <Clover className="h-2.5 w-2.5" />
                            {game.trevos.join('·')}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        {report && (
                          <>
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                              Prob. {report.affinityScorePct.toFixed(1).replace('.', ',')}%
                            </span>
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
                              {report.primaryTierLabel}:{' '}
                              {report.primaryTierPct.toFixed(2).replace('.', ',')}%
                            </span>
                            {report.highTierCount > 0 && (
                              <span className="rounded bg-sky-100 px-1.5 py-0.5 font-bold text-sky-800 dark:bg-sky-500/20 dark:text-sky-200">
                                {report.highTierLabel}: {report.highTierCount}x
                              </span>
                            )}
                          </>
                        )}
                        <span className="text-slate-500 dark:text-slate-400">
                          Σ{game.sum} • {game.evens}P/{game.odds}I • &gt;
                          {activeSpec.antiSplitThreshold}:{game.above31}
                        </span>
                        {onAnalyzeGame && (
                          <button
                            type="button"
                            onClick={() => onAnalyzeGame(game.dezenas)}
                            className="rounded-md p-1 text-slate-400 transition hover:bg-sky-100 hover:text-sky-700 dark:hover:bg-sky-500/20"
                            title="Analisar este jogo no Raio-X"
                          >
                            <ScanSearch className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {onUpdateBolao && (
                          <div className="ml-1 inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleToggleLockGame(game.id)}
                              className={`rounded-md p-1 transition ${
                                game.locked
                                  ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-500/30 dark:text-amber-200'
                                  : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700'
                              }`}
                              title={game.locked ? 'Destravar jogo' : 'Travar jogo'}
                            >
                              {game.locked ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingGame({
                                  id: game.id,
                                  index: game.index,
                                  targetK: game.dezenas.length,
                                  dezenas: [...game.dezenas],
                                })
                              }
                              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
                              title="Editar dezenas deste jogo"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRegenerateOne(game.id)}
                              className="rounded-md p-1 text-slate-400 transition hover:bg-emerald-100 hover:text-emerald-700 dark:hover:bg-emerald-500/20"
                              title="Trocar / regerar apenas este jogo"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de edição manual de 1 jogo */}
      {editingGame && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setEditingGame(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Editar Jogo #{formatPad2(editingGame.index)} ({editingGame.dezenas.length}/
                {editingGame.targetK} dez.)
              </h3>
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div
              className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 ${
                activeSpec.gridCols === 5 ? 'mx-auto max-w-xs grid-cols-5' : 'grid-cols-10'
              }`}
            >
              {Array.from({ length: activeSpec.totalBalls }, (_, i) => {
                const num = i + 1;
                const selected = editingGame.dezenas.includes(num);
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() =>
                      setEditingGame((prev) => {
                        if (!prev) return null;
                        if (prev.dezenas.includes(num)) {
                          return { ...prev, dezenas: prev.dezenas.filter((n) => n !== num) };
                        }
                        if (prev.dezenas.length >= prev.targetK) return prev;
                        return {
                          ...prev,
                          dezenas: [...prev.dezenas, num].sort((a, b) => a - b),
                        };
                      })
                    }
                    className={`flex aspect-square items-center justify-center rounded-md border font-mono text-[11px] font-bold transition ${
                      selected
                        ? 'border-emerald-700 bg-emerald-600 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {formatPad2(num)}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-bold text-slate-700 dark:border-slate-600 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={editingGame.dezenas.length !== editingGame.targetK}
                onClick={handleSaveEditedGame}
                className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-500 disabled:opacity-40"
              >
                Salvar Jogo ({editingGame.dezenas.length}/{editingGame.targetK})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
