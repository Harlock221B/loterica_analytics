'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  BarChart3,
  Clock,
  Clover,
  Flame,
  Grid3X3,
  Info,
  Layers,
  Repeat,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { HelpTip } from '@/components/HelpTip';
import { getLotterySpec } from '@/lib/bolaoRules';
import { calculateHistoricalStats } from '@/lib/generator';
import { formatPad2 } from '@/lib/storage';
import type { HistoricalStats, LotteryType, MegaSenaDraw } from '@/lib/types';

type TimeWindow = 'all' | '100' | '50' | '25' | 'special';
type DashboardSubTab = 'overview' | 'trends' | 'patterns' | 'elite';
type HeatLayer = 'global' | 'recent' | 'delay' | 'score';

interface StatsDashboardProps {
  lottery: LotteryType;
  allDraws: MegaSenaDraw[];
  allStats: HistoricalStats;
  specialStats: HistoricalStats;
  specialMode: boolean;
  onToggleSpecialMode: (val: boolean) => void;
  isDark?: boolean;
  onQuickHighProb?: () => void;
  onOpenAnalyzer?: () => void;
}

export function StatsDashboard({
  lottery,
  allDraws,
  allStats,
  specialStats,
  specialMode,
  onToggleSpecialMode,
  isDark = false,
  onQuickHighProb,
  onOpenAnalyzer,
}: StatsDashboardProps) {
  const [mounted, setMounted] = useState(false);
  const [timeWindow, setTimeWindow] = useState<TimeWindow>(specialMode ? 'special' : 'all');
  const [subTab, setSubTab] = useState<DashboardSubTab>('overview');
  const [heatLayer, setHeatLayer] = useState<HeatLayer>('score');
  const [chartMetric, setChartMetric] = useState<'global' | 'recent' | 'delay'>('global');
  const [patternView, setPatternView] = useState<'rows' | 'quads' | 'endings'>('rows');
  const [inspectedNum, setInspectedNum] = useState<number>(1);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (specialMode && timeWindow !== 'special') {
      setTimeWindow('special');
    } else if (!specialMode && timeWindow === 'special') {
      setTimeWindow('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specialMode]);

  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const isMaisMilionaria = lottery === 'maismilionaria';
  const isVirada = lottery === 'megasena' && (specialMode || timeWindow === 'special');

  useEffect(() => {
    const top = allStats.topProbable[0]?.dezena ?? 1;
    setInspectedNum(top);
  }, [lottery, allStats.topProbable]);

  const stats = useMemo<HistoricalStats>(() => {
    if (timeWindow === 'special') {
      return specialStats.totalDraws > 0 ? specialStats : allStats;
    }
    if (timeWindow === 'all') return allStats;
    const sliceLen = Number(timeWindow);
    const sliced = allDraws.slice(-sliceLen);
    if (sliced.length === 0) return allStats;
    return calculateHistoricalStats(sliced, {
      lottery,
      recentWindow: Math.min(25, sliced.length),
    });
  }, [timeWindow, allDraws, allStats, specialStats, lottery]);

  const handleSelectWindow = (w: TimeWindow) => {
    setTimeWindow(w);
    if (w === 'special') {
      onToggleSpecialMode(true);
    } else if (specialMode) {
      onToggleSpecialMode(false);
    }
  };

  const chartData = useMemo(() => {
    return stats.numbers.map((m) => ({
      dezena: formatPad2(m.dezena),
      globalFreq: m.globalFreq,
      recentFreq: m.recentFreq,
      delay: m.delay,
      value:
        chartMetric === 'global'
          ? m.globalFreq
          : chartMetric === 'recent'
          ? m.recentFreq
          : m.delay,
    }));
  }, [stats.numbers, chartMetric]);

  const maxChartValue = useMemo(
    () => Math.max(1, ...chartData.map((d) => d.value)),
    [chartData]
  );

  const expectedChartAvg = useMemo(() => {
    if (chartMetric === 'global') {
      return Number(((stats.totalDraws * spec.drawnBalls) / spec.totalBalls).toFixed(1));
    }
    if (chartMetric === 'recent') {
      return Number(((stats.recentWindow * spec.drawnBalls) / spec.totalBalls).toFixed(1));
    }
    return Number(spec.expectedCycleDraws.toFixed(1));
  }, [chartMetric, stats.totalDraws, stats.recentWindow, spec.drawnBalls, spec.totalBalls, spec.expectedCycleDraws]);

  const momentumChartData = useMemo(() => {
    const rising = stats.momentumRanking.slice(0, 8);
    const falling = stats.momentumRanking.slice(-8).reverse();
    return [...rising, ...falling]
      .sort((a, b) => b.deltaPct - a.deltaPct)
      .map((m) => ({
        dezena: formatPad2(m.dezena),
        deltaPct: m.deltaPct,
        recentRatePct: m.recentRatePct,
        globalRatePct: m.globalRatePct,
      }));
  }, [stats.momentumRanking]);

  const inspectedMetric =
    stats.numbers[Math.max(0, Math.min(spec.totalBalls - 1, inspectedNum - 1))] ??
    stats.numbers[0];
  const inspectedPartners = stats.topPartnersByNumber[inspectedMetric?.dezena ?? 1] ?? [];

  const heatValues = useMemo(() => {
    return stats.numbers.map((m) =>
      heatLayer === 'global'
        ? m.globalFreq
        : heatLayer === 'recent'
        ? m.recentFreq
        : heatLayer === 'delay'
        ? m.delay
        : m.probabilityScorePct
    );
  }, [stats.numbers, heatLayer]);
  const heatMin = Math.min(...heatValues, 0);
  const heatMax = Math.max(...heatValues, 1);

  const latestDateFormatted = stats.latestDraw?.data
    ? stats.latestDraw.data.split('-').reverse().join('/')
    : 'Data não informada';

  const earliestYear =
    stats.earliestDraw?.data?.slice(0, 4) || (isQuina ? '1994' : '1996');

  // Recharts v3 styles
  const gridStroke = isDark ? '#334155' : '#e2e8f0';
  const axisTickColor = isDark ? '#cbd5e1' : '#475569';
  const tooltipStyle = isDark
    ? {
        backgroundColor: '#1e293b',
        borderColor: '#475569',
        borderRadius: '12px',
        color: '#f8fafc',
        fontSize: '12px',
        boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
      }
    : {
        backgroundColor: '#ffffff',
        borderColor: '#cbd5e1',
        borderRadius: '12px',
        color: '#0f172a',
        fontSize: '12px',
        boxShadow: '0 8px 20px rgba(15,23,42,0.08)',
      };

  const accentBar = isMaisMilionaria
    ? '#0284c7'
    : isLotofacil
    ? '#9333ea'
    : isQuina
    ? '#4f46e5'
    : isVirada
    ? '#d97706'
    : '#059669';
  const accentBarLight = isMaisMilionaria
    ? '#38bdf8'
    : isLotofacil
    ? '#c084fc'
    : isQuina
    ? '#818cf8'
    : isVirada
    ? '#f59e0b'
    : '#34d399';
  const ballClass = isMaisMilionaria
    ? 'bg-gradient-to-b from-sky-500 to-sky-700 text-white'
    : isLotofacil
    ? 'bg-gradient-to-b from-purple-500 to-purple-700 text-white'
    : isQuina
    ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 text-white'
    : isVirada
    ? 'bg-gradient-to-b from-amber-400 to-amber-600 text-white'
    : 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white';

  const cardClass =
    'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800';

  const subTabs: Array<{ id: DashboardSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Visão Geral & Volante', icon: <Grid3X3 className="h-3.5 w-3.5" /> },
    { id: 'trends', label: 'Frequências & Ciclo', icon: <TrendingUp className="h-3.5 w-3.5" /> },
    { id: 'patterns', label: 'Padrões & Repetidas', icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { id: 'elite', label: `Duplas & ${spec.specialShortName}`, icon: <Sparkles className="h-3.5 w-3.5" /> },
  ];

  const timeWindowOptions: Array<{ id: TimeWindow; label: string }> = [
    { id: 'all', label: `Tudo (${allStats.totalDraws.toLocaleString('pt-BR')})` },
    { id: '100', label: 'Últ. 100' },
    { id: '50', label: 'Últ. 50' },
    { id: '25', label: 'Últ. 25' },
    { id: 'special', label: `${spec.specialShortName} (${specialStats.totalDraws})` },
  ];

  const missingSet = useMemo(
    () => new Set(stats.currentCycle.missingNumbers),
    [stats.currentCycle.missingNumbers]
  );

  return (
    <div className="space-y-5">
      {/* Cabeçalho com Janela Temporal e Sub-abas */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Activity
                className={`h-5 w-5 ${
                  isLotofacil
                    ? 'text-purple-600 dark:text-purple-400'
                    : isQuina
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : isVirada
                    ? 'text-amber-500 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              Análise Estatística — {spec.name}{' '}
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                {timeWindow === 'special'
                  ? `(${spec.specialName})`
                  : timeWindow === 'all'
                  ? '(Histórico Completo)'
                  : `(Últimos ${stats.totalDraws} concursos)`}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clique em qualquer dezena no volante térmico para inspecionar estatísticas e
              parceiras mais frequentes.
            </p>
          </div>

          {/* Seletor de janela temporal */}
          <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
            {timeWindowOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectWindow(opt.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  timeWindow === opt.id
                    ? opt.id === 'special'
                      ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm'
                      : isLotofacil
                      ? 'bg-purple-600 text-white shadow-sm'
                      : isQuina
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-emerald-600 text-white shadow-sm'
                    : opt.id === 'special'
                    ? 'text-amber-700 hover:text-amber-900 dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {opt.id === 'special' && <Sparkles className="h-3 w-3" />}
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-abas do Dashboard */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-700/70">
          {subTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                subTab === t.id
                  ? 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Strip de 4 KPIs (sempre visível) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {timeWindow === 'special' ? `Edições ${spec.specialShortName}` : 'Concursos no Recorte'}
          </div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
            {stats.totalDraws.toLocaleString('pt-BR')}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Desde #{stats.earliestDraw?.concurso ?? '—'} ({earliestYear}) • {spec.totalBalls} dez.
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-sm ${
            isLotofacil
              ? 'border-purple-200 bg-purple-50/70 dark:border-purple-500/35 dark:bg-purple-500/10'
              : isQuina
              ? 'border-indigo-200 bg-indigo-50/70 dark:border-indigo-500/35 dark:bg-indigo-500/10'
              : isVirada
              ? 'border-amber-200 bg-amber-50/80 dark:border-amber-500/35 dark:bg-amber-500/10'
              : 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/35 dark:bg-emerald-500/10'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            <span>Último Concurso</span>
            <span className="font-mono">#{stats.latestDraw?.concurso ?? '—'}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {(stats.latestDraw?.dezenas ?? []).map((n) => (
              <span
                key={n}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-[11px] font-extrabold shadow-sm ${ballClass}`}
              >
                {formatPad2(n)}
              </span>
            ))}
            {isMaisMilionaria &&
              (stats.latestDraw?.trevos ?? []).map((t) => (
                <span
                  key={`t-${t}`}
                  className="inline-flex h-7 items-center gap-0.5 rounded-full bg-amber-500 px-2 font-mono text-[10px] font-extrabold text-white shadow-sm"
                  title={`Trevo ${t}`}
                >
                  <Clover className="h-2.5 w-2.5" />
                  {t}
                </span>
              ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <span>{latestDateFormatted}</span>
            {stats.latestDrawRepeats !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-800 dark:bg-slate-900/60 dark:text-amber-300">
                <Repeat className="h-2.5 w-2.5" />
                {stats.latestDrawRepeats} repetidas
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Soma Mais Comum
            <HelpTip text="É a faixa de soma onde ficam 80% dos sorteios reais. Jogos muito baixos ou muito altos raramente saem." />
          </div>
          <div
            className={`mt-1 font-mono text-3xl font-extrabold ${
              isLotofacil
                ? 'text-purple-600 dark:text-purple-400'
                : isQuina
                ? 'text-indigo-600 dark:text-indigo-400'
                : isVirada
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {stats.sumP10}–{stats.sumP90}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Média {stats.sumMean} • σ {stats.sumStdDev} • Rep. média{' '}
            {stats.avgRepeatsFromPrev.toFixed(1).replace('.', ',')}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            <span className="inline-flex items-center">
              Números Faltando (Ciclo #{stats.currentCycle.cycleNumber})
              <HelpTip text="Mostra quais números ainda não foram sorteados neste ciclo até todos saírem pelo menos uma vez." />
            </span>
            <span className="font-mono text-[10px]">
              {stats.currentCycle.drawsInCycle} conc.
            </span>
          </div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.currentCycle.missingNumbers.length === 0
              ? 'Fechado!'
              : `Faltam ${stats.currentCycle.missingNumbers.length}`}
          </div>
          <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
            {stats.currentCycle.missingNumbers.length > 0
              ? `Pendentes: ${stats.currentCycle.missingNumbers
                  .slice(0, 6)
                  .map(formatPad2)
                  .join(', ')}${stats.currentCycle.missingNumbers.length > 6 ? '...' : ''}`
              : `Média histórica: ${stats.currentCycle.avgCycleLength} conc./ciclo`}
          </div>
        </div>
      </div>

      {/* SUB-ABA 1: VISÃO GERAL & VOLANTE TÉRMICO */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {isMaisMilionaria && stats.trevoStats && (
            <div className={cardClass}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Clover className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  Trevos da Sorte (01 a 06) — +Milionária
                  <HelpTip text="Na +Milionária, além dos 6 números principais, você escolhe 2 trevos (de 1 a 6). Acertar trevos multiplica suas chances de ganhar!" />
                </h3>
                <span className="text-[11px] text-slate-500">
                  Média esperada por trevo: 33,3%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
                {stats.trevoStats.map((t) => (
                  <div
                    key={t.trevo}
                    className="flex flex-col items-center rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-center dark:border-sky-500/30 dark:bg-sky-500/10"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-b from-sky-500 to-sky-700 font-mono text-sm font-black text-white shadow-sm">
                      <Clover className="mr-0.5 h-3 w-3" />
                      {t.trevo}
                    </span>
                    <span className="mt-1.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                      {t.globalFreq}x ({t.appearanceRatePct.toFixed(1).replace('.', ',')}%)
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Atraso: {t.delay} conc.
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Volante Térmico Interativo + Inspetor */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className={`${cardClass} lg:col-span-7`}>
              <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Grid3X3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    Mapa Térmico do Volante ({spec.gridRows}×{spec.gridCols})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Clique em uma dezena para inspecionar seu histórico e parceiras.
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900">
                  {(
                    [
                      ['score', 'Score Elite'],
                      ['global', 'Frequência'],
                      ['recent', `Últ. ${stats.recentWindow}`],
                      ['delay', 'Atraso'],
                    ] as const
                  ).map(([layer, label]) => (
                    <button
                      key={layer}
                      type="button"
                      onClick={() => setHeatLayer(layer)}
                      className={`rounded-md px-2 py-1 font-bold transition ${
                        heatLayer === layer
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className={`grid gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900 ${
                  spec.gridCols === 5 ? 'mx-auto max-w-sm grid-cols-5' : 'grid-cols-10'
                }`}
              >
                {stats.numbers.map((m, idx) => {
                  const val = heatValues[idx];
                  const ratio =
                    heatMax > heatMin ? (val - heatMin) / (heatMax - heatMin) : 0.5;
                  const isSelected = inspectedMetric?.dezena === m.dezena;
                  const isMissingInCycle = missingSet.has(m.dezena);

                  const bg =
                    heatLayer === 'delay'
                      ? ratio >= 0.78
                        ? 'bg-amber-500 text-white border-amber-600'
                        : ratio >= 0.5
                        ? 'bg-amber-200 text-amber-950 border-amber-300 dark:bg-amber-500/35 dark:text-amber-100 dark:border-amber-500/40'
                        : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      : ratio >= 0.8
                      ? 'bg-amber-500 text-white border-amber-600'
                      : ratio >= 0.55
                      ? isLotofacil
                        ? 'bg-purple-600 text-white border-purple-700'
                        : isQuina
                        ? 'bg-indigo-600 text-white border-indigo-700'
                        : 'bg-emerald-600 text-white border-emerald-700'
                      : ratio >= 0.3
                      ? isLotofacil
                        ? 'bg-purple-100 text-purple-900 border-purple-200 dark:bg-purple-500/25 dark:text-purple-100 dark:border-purple-500/30'
                        : isQuina
                        ? 'bg-indigo-100 text-indigo-900 border-indigo-200 dark:bg-indigo-500/25 dark:text-indigo-100 dark:border-indigo-500/30'
                        : 'bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-500/25 dark:text-emerald-100 dark:border-emerald-500/30'
                      : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700';

                  return (
                    <button
                      key={m.dezena}
                      type="button"
                      onClick={() => setInspectedNum(m.dezena)}
                      className={`relative flex aspect-square flex-col items-center justify-center rounded-md border font-mono leading-tight transition ${bg} ${
                        isSelected ? 'z-10 scale-105 ring-2 ring-slate-900 dark:ring-white' : ''
                      }`}
                      title={`Dezena ${formatPad2(m.dezena)} — Clique para detalhar`}
                    >
                      <span className="text-[11px] font-extrabold">{formatPad2(m.dezena)}</span>
                      <span className="text-[8px] opacity-85">
                        {heatLayer === 'score'
                          ? `${m.probabilityScorePct.toFixed(0)}`
                          : heatLayer === 'delay'
                          ? `${m.delay}c`
                          : `${val}x`}
                      </span>
                      {isMissingInCycle && (
                        <span
                          className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500 ring-1 ring-white"
                          title="Ainda não saiu no ciclo atual"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                <span>Ponto vermelho = ainda falta sair no ciclo #{stats.currentCycle.cycleNumber}</span>
                <span>Cores mais fortes = maior índice selecionado</span>
              </div>
            </div>

            {/* Painel Inspetor de Dezena */}
            <div className={`${cardClass} flex flex-col justify-between lg:col-span-5`}>
              {inspectedMetric && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-14 w-14 items-center justify-center rounded-full font-mono text-2xl font-black shadow-md ${ballClass}`}
                      >
                        {formatPad2(inspectedMetric.dezena)}
                      </span>
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Inspetor da Dezena
                        </div>
                        <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                          Bola {formatPad2(inspectedMetric.dezena)}
                        </div>
                        <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          Score Elite: {inspectedMetric.probabilityScorePct.toFixed(1).replace('.', ',')}%
                        </div>
                      </div>
                    </div>
                    {missingSet.has(inspectedMetric.dezena) && (
                      <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[10px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-rose-200">
                        Falta no ciclo
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <div className="text-[10px] text-slate-500">Frequência</div>
                      <div className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                        {inspectedMetric.globalFreq}x ({inspectedMetric.appearanceRatePct.toFixed(1).replace('.', ',')}%)
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <div className="text-[10px] text-slate-500">Últimos {stats.recentWindow}</div>
                      <div className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                        {inspectedMetric.recentFreq}x ({inspectedMetric.recentRatePct.toFixed(1).replace('.', ',')}%)
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <div className="text-[10px] text-slate-500">Atraso Atual</div>
                      <div className="font-mono text-base font-extrabold text-amber-600 dark:text-amber-400">
                        {inspectedMetric.delay} conc.
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <div className="text-[10px] text-slate-500">Pressão de Ciclo</div>
                      <div className="font-mono text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                        {inspectedMetric.cyclePressurePct}%
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Top 5 Parceiras que Mais Saem Juntas
                    </div>
                    <div className="space-y-1.5">
                      {inspectedPartners.length === 0 ? (
                        <p className="text-xs text-slate-400">Sem dados suficientes neste recorte.</p>
                      ) : (
                        inspectedPartners.map((p) => (
                          <button
                            key={p.b}
                            type="button"
                            onClick={() => setInspectedNum(p.b)}
                            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs transition hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900/70"
                          >
                            <span className="flex items-center gap-2 font-mono font-bold text-slate-800 dark:text-slate-100">
                              <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] ${ballClass}`}>
                                {formatPad2(p.b)}
                              </span>
                              Bola {formatPad2(p.b)}
                            </span>
                            <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              <strong>{p.count}x</strong> ({p.ratePct.toFixed(1).replace('.', ',')}%)
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {(onQuickHighProb || onOpenAnalyzer) && (
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  {onQuickHighProb && (
                    <button
                      type="button"
                      onClick={onQuickHighProb}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      Gerar Jogos Elite
                    </button>
                  )}
                  {onOpenAnalyzer && (
                    <button
                      type="button"
                      onClick={onOpenAnalyzer}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <Target className="h-3.5 w-3.5 text-emerald-600" />
                      Sequências &amp; Raio-X
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Top 10 Quentes & Top 10 Atrasadas */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className={cardClass}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Flame className="h-4 w-4 text-orange-500" />
                  Top 10 Mais Sorteadas
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {stats.totalDraws.toLocaleString('pt-BR')} concursos
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {stats.topFrequent.map((item, idx) => (
                  <button
                    key={item.dezena}
                    type="button"
                    onClick={() => setInspectedNum(item.dezena)}
                    className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-2 text-center transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900/60"
                  >
                    <span className="text-[10px] font-bold text-slate-500">#{idx + 1}</span>
                    <span
                      className={`my-1 flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-extrabold shadow-sm ${ballClass}`}
                    >
                      {formatPad2(item.dezena)}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {item.globalFreq}x
                    </span>
                    <span className="text-[10px] text-slate-500">Atraso {item.delay}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={cardClass}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Clock className="h-4 w-4 text-amber-500" />
                  Top 10 Mais Atrasadas
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  concursos sem sair
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {stats.topDelayed.map((item, idx) => (
                  <button
                    key={item.dezena}
                    type="button"
                    onClick={() => setInspectedNum(item.dezena)}
                    className="flex flex-col items-center rounded-xl border border-amber-200 bg-amber-50/70 p-2 text-center transition hover:border-amber-400 dark:border-amber-500/25 dark:bg-amber-500/10"
                  >
                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      #{idx + 1}
                    </span>
                    <span className="my-1 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-b from-amber-400 to-amber-600 font-mono text-xs font-extrabold text-white shadow-sm">
                      {formatPad2(item.dezena)}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {item.delay} conc.
                    </span>
                    <span className="text-[10px] text-slate-600 dark:text-slate-400">
                      {item.globalFreq}x
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 2: FREQUÊNCIAS, MOMENTUM & CICLO */}
      {subTab === 'trends' && (
        <div className="space-y-5">
          <div className={cardClass}>
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Distribuição das {spec.totalBalls} Dezenas com Média Teórica
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Linha tracejada = média esperada ({expectedChartAvg}{' '}
                  {chartMetric === 'delay' ? 'conc.' : 'saídas'}).
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
                {(
                  [
                    ['global', 'Global'],
                    ['recent', `Últimos ${stats.recentWindow}`],
                    ['delay', 'Atraso'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setChartMetric(key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      chartMetric === key
                        ? isLotofacil
                          ? 'bg-purple-600 text-white'
                          : isQuina
                          ? 'bg-indigo-600 text-white'
                          : 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-72 w-full">
              {mounted && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="dezena"
                      tick={{ fill: axisTickColor, fontSize: 10 }}
                      interval={isQuina ? 2 : isLotofacil ? 0 : 1}
                      axisLine={{ stroke: gridStroke }}
                      tickLine={false}
                    />
                    <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <ReferenceLine
                      y={expectedChartAvg}
                      stroke="#ef4444"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value) => [
                        chartMetric === 'delay'
                          ? `${Number(value ?? 0)} concursos`
                          : `${Number(value ?? 0)} vezes`,
                        chartMetric === 'global'
                          ? 'Frequência'
                          : chartMetric === 'recent'
                          ? `Últimos ${stats.recentWindow}`
                          : 'Atraso Atual',
                      ]}
                      labelFormatter={(label) => `Dezena ${label}`}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {chartData.map((entry) => {
                        const ratio = entry.value / maxChartValue;
                        const fill =
                          chartMetric === 'delay'
                            ? ratio >= 0.72
                              ? '#d97706'
                              : '#f59e0b99'
                            : entry.value >= expectedChartAvg
                            ? accentBar
                            : accentBarLight;
                        return <Cell key={entry.dezena} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Momento Recente (Delta %) */}
            <div className={`${cardClass} lg:col-span-7`}>
              <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <TrendingDown className="h-4 w-4 text-sky-600" />
                Momento Recente — Em Alta vs. Em Queda (Últimos {stats.recentWindow})
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Diferença em pontos percentuais entre a taxa recente e a taxa média global.
              </p>
              <div className="h-64 w-full">
                {mounted && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={momentumChartData}
                      margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="dezena"
                        tick={{ fill: axisTickColor, fontSize: 10 }}
                        axisLine={{ stroke: gridStroke }}
                        tickLine={false}
                      />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <ReferenceLine y={0} stroke={isDark ? '#64748b' : '#94a3b8'} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value) => {
                          const v = Number(value ?? 0);
                          return [`${v > 0 ? '+' : ''}${v.toFixed(2).replace('.', ',')} p.p.`, 'Delta'];
                        }}
                        labelFormatter={(label) => `Dezena ${label}`}
                      />
                      <Bar dataKey="deltaPct" radius={[4, 4, 4, 4]}>
                        {momentumChartData.map((entry) => (
                          <Cell
                            key={entry.dezena}
                            fill={entry.deltaPct >= 0 ? '#10b981' : '#f43f5e'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Rastreador de Ciclo */}
            <div className={`${cardClass} lg:col-span-5`}>
              <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Repeat className="h-4 w-4 text-rose-500" />
                Rastreador de Ciclo das Dezenas
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Ciclo #{stats.currentCycle.cycleNumber} •{' '}
                {stats.currentCycle.totalCompletedCycles} ciclos fechados (média{' '}
                <strong>{stats.currentCycle.avgCycleLength} conc.</strong>).
              </p>

              <div className="mb-3 grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                  <div className="text-[10px] text-slate-500">Saíram neste ciclo</div>
                  <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {spec.totalBalls - stats.currentCycle.missingNumbers.length}/{spec.totalBalls}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                  <div className="text-[10px] text-slate-500">Concursos decorridos</div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {stats.currentCycle.drawsInCycle} conc.
                  </div>
                </div>
              </div>

              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Faltam sair para fechar o ciclo ({stats.currentCycle.missingNumbers.length}):
              </div>
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                {stats.currentCycle.missingNumbers.length === 0 ? (
                  <span className="text-xs font-semibold text-emerald-600">
                    Ciclo fechado no último concurso!
                  </span>
                ) : (
                  stats.currentCycle.missingNumbers.map((n) => (
                    <span
                      key={n}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-rose-500 font-mono text-xs font-extrabold text-white shadow-sm"
                    >
                      {formatPad2(n)}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 3: PADRÕES COMBINATÓRIOS & REPETIDAS */}
      {subTab === 'patterns' && (
        <div className="space-y-5">
          {/* Médias Estruturais */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Primos / Sorteio', value: stats.structuralAverages.avgPrimes, sub: 'ex.: 2, 3, 5, 7, 11...' },
              { label: 'Moldura (Borda)', value: stats.structuralAverages.avgFrame, sub: 'linhas/colunas ext.' },
              { label: 'Miolo (Centro)', value: stats.structuralAverages.avgCore, sub: 'parte interna' },
              { label: 'Fibonacci / Sorteio', value: stats.structuralAverages.avgFibonacci, sub: '1,2,3,5,8,13,21...' },
              { label: `Acima de ${spec.antiSplitThreshold}`, value: stats.structuralAverages.avgAboveThreshold, sub: 'corte anti-divisão' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {item.label}
                </div>
                <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                  {item.value.toFixed(2).replace('.', ',')}
                </div>
                <div className="text-[10px] text-slate-400">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Histograma da Soma */}
            <div className={cardClass}>
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
                Histograma da Soma ({spec.drawnBalls} dezenas)
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Faixa P10–P90 em dourado ({stats.sumP10}–{stats.sumP90}).
              </p>
              <div className="h-64 w-full">
                {mounted && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.sumHistogram} margin={{ top: 5, right: 8, left: -18, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="range"
                        tick={{ fill: axisTickColor, fontSize: 10 }}
                        angle={-25}
                        textAnchor="end"
                        height={42}
                        axisLine={{ stroke: gridStroke }}
                        tickLine={false}
                      />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val, _name, props) => {
                          const pct = (props?.payload as { percentage?: number } | undefined)?.percentage ?? 0;
                          return [`${Number(val ?? 0)} concursos (${pct}%)`, 'Ocorrências'];
                        }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {stats.sumHistogram.map((bucket) => {
                          const inCore =
                            bucket.max >= stats.sumP10 && bucket.min <= stats.sumP90;
                          return (
                            <Cell
                              key={bucket.range}
                              fill={inCore ? '#f59e0b' : isDark ? '#475569' : '#cbd5e1'}
                            />
                          );
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Pares vs Ímpares */}
            <div className={cardClass}>
              <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
                Proporção de Pares e Ímpares
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Frequência histórica por equilíbrio par/ímpar.
              </p>
              <div className="h-64 w-full">
                {mounted && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.evenOddDistribution}
                      margin={{ top: 5, right: 8, left: -18, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val, _name, props) => {
                          const pct = (props?.payload as { percentage?: number } | undefined)?.percentage ?? 0;
                          return [`${Number(val ?? 0)} concursos (${pct}%)`, 'Ocorrências'];
                        }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {stats.evenOddDistribution.map((b) => (
                          <Cell
                            key={b.label}
                            fill={
                              b.evens >= Math.floor(spec.drawnBalls * 0.3) &&
                              b.evens <= Math.ceil(spec.drawnBalls * 0.7)
                                ? accentBar
                                : isDark
                                ? '#475569'
                                : '#cbd5e1'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Repetidas do Concurso Anterior */}
            <div className={cardClass}>
              <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Repeat className="h-4 w-4 text-emerald-600" />
                Repetidas do Concurso Anterior
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Média de <strong>{stats.avgRepeatsFromPrev.toFixed(2).replace('.', ',')}</strong>{' '}
                dezenas repetidas entre concursos consecutivos
                {isLotofacil ? ' (faixa mais forte: 8 a 10 repetidas).' : '.'}
              </p>
              <div className="h-64 w-full">
                {mounted && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.repeatDistribution}
                      margin={{ top: 5, right: 8, left: -18, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="repeats"
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        tickFormatter={(v) => `${v} rep.`}
                        axisLine={{ stroke: gridStroke }}
                        tickLine={false}
                      />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val, _name, props) => {
                          const pct = (props?.payload as { percentage?: number } | undefined)?.percentage ?? 0;
                          return [`${Number(val ?? 0)} concursos (${pct}%)`, 'Ocorrências'];
                        }}
                        labelFormatter={(l) => `${l} dezenas repetidas`}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} fill={accentBar} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Linhas / Quadrantes / Finais */}
            <div className={cardClass}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Layers className="h-4 w-4 text-indigo-600" />
                    Distribuição Espacial do Volante
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Porcentagem de saídas por região do cartão.
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900">
                  {(
                    [
                      ['rows', 'Linhas'],
                      ['quads', 'Quadrantes'],
                      ['endings', 'Finais 0–9'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setPatternView(k)}
                      className={`rounded-md px-2 py-1 font-bold transition ${
                        patternView === k
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-64 w-full">
                {mounted && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={(patternView === 'rows'
                        ? stats.rowDistribution
                        : patternView === 'quads'
                        ? stats.quadrantDistribution
                        : stats.endingDistribution
                      ).map((item) => ({
                        label: item.label,
                        count: item.count,
                        pct: item.pct,
                      }))}
                      margin={{ top: 5, right: 8, left: -18, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 10 }} axisLine={{ stroke: gridStroke }} tickLine={false} />
                      <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val, _name, props) => {
                          const pct = (props?.payload as { pct?: number } | undefined)?.pct ?? 0;
                          return [`${Number(val ?? 0)} saídas (${pct}%)`, 'Volume'];
                        }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="#6366f1" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-ABA 4: DUPLAS, ELITE & ESPECIAIS */}
      {subTab === 'elite' && (
        <div className="space-y-5">
          <div className={cardClass}>
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Target className="h-4 w-4 text-amber-500" />
                  Dezenas &amp; Duplas com Maior Score Composto ({spec.name})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Taxa teórica esperada:{' '}
                  <strong>{spec.expectedAppearancePct.toFixed(isQuina ? 2 : 1).replace('.', ',')}%</strong>.
                </p>
              </div>
              {onQuickHighProb && (
                <button
                  type="button"
                  onClick={onQuickHighProb}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Criar Jogos Elite
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Top 12 Dezenas por Score (%)
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
                  {stats.topProbable.slice(0, 12).map((item) => (
                    <div
                      key={item.dezena}
                      className="flex flex-col items-center rounded-xl border border-amber-200 bg-amber-50/60 p-2 text-center dark:border-amber-500/30 dark:bg-slate-900/70"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-b from-amber-400 to-amber-600 font-mono text-xs font-black text-white shadow-sm">
                        {formatPad2(item.dezena)}
                      </span>
                      <span className="mt-1 font-mono text-xs font-extrabold text-amber-700 dark:text-amber-300">
                        {item.probabilityScorePct.toFixed(1).replace('.', ',')}%
                      </span>
                      <span className="text-[9px] text-slate-600 dark:text-slate-400">
                        Ciclo {item.cyclePressurePct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Top 12 Duplas Mais Sorteadas Juntas
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {stats.topPairs.slice(0, 12).map((pair) => (
                    <div
                      key={`${pair.a}-${pair.b}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900/60"
                    >
                      <div className="flex items-center gap-1">
                        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold ${ballClass}`}>
                          {formatPad2(pair.a)}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">+</span>
                        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold ${ballClass}`}>
                          {formatPad2(pair.b)}
                        </span>
                      </div>
                      <div className="text-right font-mono leading-tight">
                        <div className="text-[11px] font-extrabold text-slate-900 dark:text-white">
                          {pair.count}x
                        </div>
                        <div className="text-[9px] text-slate-500">
                          {pair.ratePct.toFixed(2).replace('.', ',')}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {specialStats.viradaDraws.length > 0 && (
            <div className={cardClass}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-300">
                  <Sparkles className="h-4 w-4" />
                  Arquivo Completo — {spec.specialName} ({specialStats.viradaDraws.length} edições)
                </h3>
                <span className="text-[11px] text-slate-500">
                  Dourado = acima de {spec.antiSplitThreshold}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {[...specialStats.viradaDraws].reverse().map((draw) => {
                  const sum = draw.dezenas.reduce((acc, n) => acc + n, 0);
                  const evens = draw.dezenas.filter((n) => n % 2 === 0).length;
                  const odds = draw.dezenas.length - evens;
                  return (
                    <div
                      key={draw.concurso}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60"
                    >
                      <div className="mb-2 flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          #{draw.concurso}{' '}
                          <span className="font-normal text-slate-500">
                            ({draw.data ? draw.data.split('-').reverse().join('/') : '—'})
                          </span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          Σ{sum} • {evens}P/{odds}I
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {draw.dezenas.map((n) => (
                          <span
                            key={n}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-extrabold shadow-sm ${
                              n > spec.antiSplitThreshold
                                ? 'bg-gradient-to-b from-amber-400 to-amber-600 text-white'
                                : isLotofacil
                                ? 'bg-purple-100 text-purple-900 ring-1 ring-purple-300 dark:bg-purple-500/25 dark:text-purple-200'
                                : isQuina
                                ? 'bg-indigo-100 text-indigo-900 ring-1 ring-indigo-300 dark:bg-indigo-500/25 dark:text-indigo-200'
                                : 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-500/25 dark:text-emerald-200'
                            }`}
                          >
                            {formatPad2(n)}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Nota transparente */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <p>
          <strong className="font-semibold text-slate-800 dark:text-white">
            Nota transparente:
          </strong>{' '}
          Todos os sorteios da {spec.name} são eventos estatisticamente independentes — cada
          combinação simples de {spec.drawnBalls} dezenas possui a mesma probabilidade
          matemática (
          {isLotofacil
            ? '1 em 3.268.760'
            : isQuina
            ? '1 em 24.040.016'
            : '1 em 50.063.860'}
          ). Os pesos e filtros focam em <em>plausibilidade combinatória</em>,{' '}
          <em>cobertura máxima de dezenas e tuplas</em> e <em>redução de divisão de prêmio</em>.
        </p>
      </div>
    </div>
  );
}
