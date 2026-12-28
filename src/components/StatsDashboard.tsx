'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Clock,
  Flame,
  Info,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { getLotterySpec } from '@/lib/bolaoRules';
import { formatPad2 } from '@/lib/storage';
import type { HistoricalStats, LotteryType } from '@/lib/types';

interface StatsDashboardProps {
  lottery: LotteryType;
  allStats: HistoricalStats;
  specialStats: HistoricalStats;
  specialMode: boolean;
  onToggleSpecialMode: (val: boolean) => void;
  isDark?: boolean;
  onQuickHighProb?: () => void;
}

export function StatsDashboard({
  lottery,
  allStats,
  specialStats,
  specialMode,
  onToggleSpecialMode,
  isDark = false,
  onQuickHighProb,
}: StatsDashboardProps) {
  const [mounted, setMounted] = useState(false);
  const [chartMetric, setChartMetric] = useState<'global' | 'recent' | 'delay'>('global');

  useEffect(() => {
    setMounted(true);
  }, []);

  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const isVirada = lottery === 'megasena' && specialMode;
  const stats = specialMode && specialStats.totalDraws > 0 ? specialStats : allStats;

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

  const maxChartValue = useMemo(() => {
    return Math.max(1, ...chartData.map((d) => d.value));
  }, [chartData]);

  const latestDateFormatted = stats.latestDraw?.data
    ? stats.latestDraw.data.split('-').reverse().join('/')
    : 'Data não informada';

  const earliestYear =
    stats.earliestDraw?.data?.slice(0, 4) || (isQuina ? '1994' : '1996');

  // Cores dinâmicas Recharts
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

  const accentBar = isLotofacil
    ? '#9333ea'
    : isQuina
    ? '#4f46e5'
    : isVirada
    ? '#d97706'
    : '#059669';
  const accentBarLight = isLotofacil
    ? '#c084fc'
    : isQuina
    ? '#818cf8'
    : isVirada
    ? '#f59e0b'
    : '#34d399';
  const ballClass = isLotofacil
    ? 'bg-gradient-to-b from-purple-500 to-purple-700 text-white'
    : isQuina
    ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 text-white'
    : isVirada
    ? 'bg-gradient-to-b from-amber-400 to-amber-600 text-white'
    : 'bg-gradient-to-b from-emerald-500 to-emerald-700 text-white';

  const cardClass =
    'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800';

  return (
    <div className="space-y-6">
      {/* Seletor de recorte histórico */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-800">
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
            Painel Estatístico — {spec.name}{' '}
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {specialMode ? `(${spec.specialName})` : '(Todo o Histórico)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {specialMode
              ? `Filtro especial ativo: ${specialStats.totalDraws} edições da ${spec.specialName} (base total: ${allStats.totalDraws.toLocaleString('pt-BR')} concursos).`
              : `Analisando todos os ${allStats.totalDraws.toLocaleString('pt-BR')} concursos da ${spec.name} (${allStats.viradaDrawsCount} especiais da ${spec.specialName} incluídos).`}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onToggleSpecialMode(false)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              !specialMode
                ? isLotofacil
                  ? 'bg-purple-600 text-white shadow-sm'
                  : isQuina
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Todo o Histórico ({allStats.totalDraws.toLocaleString('pt-BR')})
          </button>
          <button
            type="button"
            onClick={() => onToggleSpecialMode(true)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              specialMode
                ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm'
                : 'text-amber-700 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {spec.specialShortName} ({specialStats.totalDraws})
          </button>
        </div>
      </div>

      {/* Banner estratégico quando o modo especial está ativo */}
      {specialMode && (
        <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 via-white to-emerald-50 p-4 shadow-sm dark:border-amber-500/40 dark:from-amber-500/15 dark:via-slate-800 dark:to-emerald-500/10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-amber-800 dark:text-amber-300">
                <Sparkles className="h-4 w-4" />
                Estratégia Especial — {spec.specialName}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                O prêmio principal <strong>não acumula</strong>. Este modo combina as{' '}
                <strong>{specialStats.totalDraws} edições especiais</strong> com a base
                completa de{' '}
                <strong>{allStats.totalDraws.toLocaleString('pt-BR')} concursos</strong>{' '}
                (bloqueio de combinações já sorteadas + reforço anti-divisão acima de 31).
              </p>
            </div>
            {onQuickHighProb && (
              <button
                type="button"
                onClick={onQuickHighProb}
                className="shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600"
              >
                Gerar {spec.specialShortName}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cards de KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {specialMode ? `Edições ${spec.specialShortName}` : 'Concursos Analisados'}
          </div>
          <div className="mt-1.5 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
            {stats.totalDraws.toLocaleString('pt-BR')}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {specialMode
              ? `Base total: ${allStats.totalDraws.toLocaleString('pt-BR')} concursos`
              : `Desde #${stats.earliestDraw?.concurso ?? '—'} (${earliestYear}) • ${spec.totalBalls} dez.`}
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
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {(stats.latestDraw?.dezenas ?? []).map((n) => (
              <span
                key={n}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-extrabold shadow-sm ${ballClass}`}
              >
                {formatPad2(n)}
              </span>
            ))}
          </div>
          <div className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            {latestDateFormatted}
            {stats.latestDraw?.isSpecialDraw ? ` • ${spec.specialName}` : ''}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Faixa Central da Soma (P10–P90)
          </div>
          <div
            className={`mt-1.5 font-mono text-3xl font-extrabold ${
              isQuina
                ? 'text-indigo-600 dark:text-indigo-400'
                : isVirada
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {stats.sumP10}–{stats.sumP90}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Média {stats.sumMean} • Mediana {stats.sumMedian} • σ {stats.sumStdDev}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Especiais ({spec.specialShortName})
          </div>
          <div className="mt-1.5 font-mono text-3xl font-extrabold text-amber-600 dark:text-amber-400">
            {allStats.viradaDrawsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Prêmio principal não acumula
          </div>
        </div>
      </div>

      {/* Top 10 mais sorteados e Top 10 mais atrasados */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cardClass}>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Flame className="h-4 w-4 text-orange-500" />
              Top 10 Dezenas Mais Sorteadas
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {stats.totalDraws.toLocaleString('pt-BR')} concursos
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {stats.topFrequent.map((item, idx) => (
              <div
                key={item.dezena}
                className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center dark:border-slate-700 dark:bg-slate-900/60"
              >
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  #{idx + 1}
                </span>
                <span
                  className={`my-1 flex h-9 w-9 items-center justify-center rounded-full font-mono text-sm font-extrabold shadow-sm ${ballClass}`}
                >
                  {formatPad2(item.dezena)}
                </span>
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {item.globalFreq}x
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Atraso: {item.delay}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className={cardClass}>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Clock className="h-4 w-4 text-amber-500" />
              Top 10 Dezenas Mais Atrasadas
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              concursos sem sair
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {stats.topDelayed.map((item, idx) => (
              <div
                key={item.dezena}
                className="flex flex-col items-center rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-center dark:border-amber-500/25 dark:bg-amber-500/10"
              >
                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  #{idx + 1}
                </span>
                <span className="my-1 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-b from-amber-400 to-amber-600 font-mono text-sm font-extrabold text-white shadow-sm">
                  {formatPad2(item.dezena)}
                </span>
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {item.delay} conc.
                </span>
                <span className="text-[10px] text-slate-600 dark:text-slate-400">
                  Total: {item.globalFreq}x
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Gráfico principal: 01 a 60 ou 01 a 80 */}
      <div className={cardClass}>
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <TrendingUp
                className={`h-4 w-4 ${
                  isQuina
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : isVirada
                    ? 'text-amber-500'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              Distribuição das {spec.totalBalls} Dezenas ({spec.name})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Alterne entre frequência global, últimos {stats.recentWindow} concursos ou atraso atual.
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
                    ? isQuina
                      ? 'bg-indigo-600 text-white'
                      : isVirada
                      ? 'bg-amber-500 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="dezena"
                  tick={{ fill: axisTickColor, fontSize: 10 }}
                  interval={isQuina ? 2 : 1}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.05)' }}
                  contentStyle={tooltipStyle}
                  formatter={(value: number) => [
                    chartMetric === 'delay' ? `${value} concursos` : `${value} vezes`,
                    chartMetric === 'global'
                      ? 'Frequência Global'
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
                        : ratio >= 0.88
                        ? '#d97706'
                        : ratio >= 0.72
                        ? accentBar
                        : accentBarLight;
                    return <Cell key={entry.dezena} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              Carregando gráfico...
            </div>
          )}
        </div>
      </div>

      {/* Histograma de Soma e Pares/Ímpares */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={cardClass}>
          <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
            Distribuição Real da Soma das {spec.drawnBalls} Dezenas
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Faixa P10–P90 destacada em dourado ({stats.sumP10} a {stats.sumP90}).
          </p>
          <div className="h-64 w-full">
            {mounted ? (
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
                    formatter={(val: number, _name, props) => [
                      `${val} concursos (${props.payload.percentage}%)`,
                      'Ocorrências',
                    ]}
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
            ) : null}
          </div>
        </div>

        <div className={cardClass}>
          <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-white">
            Proporção Histórica de Pares e Ímpares
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Distribuição de combinações com 0 a {spec.drawnBalls} números pares nos sorteios reais.
          </p>
          <div className="h-64 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.evenOddDistribution}
                  margin={{ top: 5, right: 8, left: -18, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number, _name, props) => [
                      `${val} concursos (${props.payload.percentage}%)`,
                      'Ocorrências',
                    ]}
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
            ) : null}
          </div>
        </div>
      </div>

      {/* Dezenas & Duplas com maior % de aparição */}
      <div className={cardClass}>
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Target className="h-4 w-4 text-amber-500" />
              Dezenas &amp; Duplas com Maior % de Aparição ({spec.name})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Score empírico composto (global, recente, pressão de ciclo e especiais) — taxa
              teórica esperada:{' '}
              <strong className="text-slate-900 dark:text-white">
                {spec.expectedAppearancePct.toFixed(isQuina ? 2 : 1).replace('.', ',')}%
              </strong>
              .
            </p>
          </div>
          {onQuickHighProb && (
            <button
              type="button"
              onClick={onQuickHighProb}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600"
            >
              <Zap className="h-3.5 w-3.5" />
              Criar Jogos de Maior Probabilidade
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Top 12 Dezenas por Score de Probabilidade (%)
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
                    Taxa {item.appearanceRatePct.toFixed(1).replace('.', ',')}%
                  </span>
                  <span className="text-[9px] text-slate-500 dark:text-slate-400">
                    Ciclo {item.cyclePressurePct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Top 10 Duplas Mais Sorteadas Juntas
            </div>
            <div className="grid grid-cols-2 gap-2">
              {stats.topPairs.slice(0, 10).map((pair) => (
                <div
                  key={`${pair.a}-${pair.b}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900/60"
                >
                  <div className="flex items-center gap-1">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold ${ballClass}`}
                    >
                      {formatPad2(pair.a)}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">+</span>
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold ${ballClass}`}
                    >
                      {formatPad2(pair.b)}
                    </span>
                  </div>
                  <div className="text-right font-mono leading-tight">
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-white">
                      {pair.count}x
                    </div>
                    <div className="text-[9px] text-slate-500 dark:text-slate-400">
                      {pair.ratePct.toFixed(2).replace('.', ',')}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Histórico completo de edições especiais */}
      {specialMode && specialStats.viradaDraws.length > 0 && (
        <div className={cardClass}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-300">
              <Sparkles className="h-4 w-4" />
              Histórico de Todas as Edições — {spec.specialName} (
              {specialStats.viradaDraws.length})
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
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
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        ({draw.data ? draw.data.split('-').reverse().join('/') : '—'})
                      </span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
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
          ). Os pesos e filtros
          do MegaBolão Analytics focam em <em>plausibilidade combinatória</em>,{' '}
          <em>cobertura máxima de dezenas e tuplas</em> no bolão e{' '}
          <em>redução de divisão de prêmio</em>.
        </p>
      </div>
    </div>
  );
}
