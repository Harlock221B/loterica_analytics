'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Clover,
  Copy,
  DollarSign,
  Download,
  RotateCcw,
  Search,
  SearchCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { checkBolaoResults, formatBRL, getLotterySpec } from '@/lib/bolaoRules';
import { formatPad2 } from '@/lib/storage';
import type {
  GeneratedBolao,
  HistoricalApiResponse,
  LotteryType,
  MegaSenaDraw,
  Participant,
} from '@/lib/types';

interface ResultCheckerViewProps {
  lottery: LotteryType;
  activeBolao: GeneratedBolao | null;
  allDraws: MegaSenaDraw[];
  latestDraw: MegaSenaDraw | null;
  specialDraws: MegaSenaDraw[];
  participants: Participant[];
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

export function ResultCheckerView({
  lottery,
  activeBolao,
  allDraws,
  latestDraw,
  specialDraws,
  participants,
  onRefreshApi,
  refreshing,
}: ResultCheckerViewProps) {
  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const isMaisMilionaria = lottery === 'maismilionaria';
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
      : `Selecione ${spec.drawnBalls} dezenas`
  );
  const [prizeValues, setPrizeValues] = useState<Record<string, number>>(
    DEFAULT_PRIZE_VALUES[lottery]
  );
  const [copiedRateio, setCopiedRateio] = useState(false);

  useEffect(() => {
    setSelectedNumbers(latestDraw?.dezenas ?? []);
    if (isMaisMilionaria) {
      setSelectedTrevos(latestDraw?.trevos ?? [1, 2]);
    }
    setManualInput('');
    setConcursoSearch('');
    setSearchError(null);
    setPrizeValues(DEFAULT_PRIZE_VALUES[lottery]);
    setSourceLabel(
      latestDraw
        ? `Último concurso ${spec.name} (#${latestDraw.concurso})`
        : `Selecione ${spec.drawnBalls} dezenas`
    );
  }, [lottery, isMaisMilionaria, latestDraw, spec.name, spec.drawnBalls]);

  const toggleTrevo = (t: number) => {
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

  const applyManualText = () => {
    const parsed = manualInput
      .split(/[\s,;.\-]+/)
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls);
    const unique = Array.from(new Set(parsed))
      .slice(0, spec.drawnBalls)
      .sort((a, b) => a - b);
    setSelectedNumbers(unique);
    setSourceLabel('Digitado manualmente');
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

  const summary = useMemo(() => {
    if (!activeBolao || selectedNumbers.length === 0) return null;
    return checkBolaoResults(
      activeBolao.games,
      selectedNumbers,
      lottery,
      isMaisMilionaria ? selectedTrevos : []
    );
  }, [activeBolao, selectedNumbers, selectedTrevos, isMaisMilionaria, lottery]);

  const recentDraws = useMemo(() => [...allDraws].slice(-20).reverse(), [allDraws]);
  const drawnSet = useMemo(() => new Set(selectedNumbers), [selectedNumbers]);

  // Cálculo do Rateio de Prêmios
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

  const netProfit = activeBolao ? totalPrizeGross - activeBolao.totalCost : 0;
  const prizePerQuota =
    activeBolao && activeBolao.quotasCount > 0
      ? totalPrizeGross / activeBolao.quotasCount
      : 0;

  const handleCopyRateio = async () => {
    if (!activeBolao || !summary) return;
    const lines = [
      `🎉 *RESULTADO DO BOLÃO: ${activeBolao.name}*`,
      `📋 ${sourceLabel}`,
      `🎱 Dezenas: ${selectedNumbers.map(formatPad2).join(' - ')}`,
      `🏆 Jogos premiados: ${summary.winningGamesCount}/${activeBolao.games.length}`,
      `💰 Prêmio total: *${formatBRL(totalPrizeGross)}*`,
      `📊 Saldo líquido: ${netProfit >= 0 ? '+' : ''}${formatBRL(netProfit)}`,
      `🎟️ Valor por cota (${activeBolao.quotasCount} cotas): *${formatBRL(prizePerQuota)}*`,
    ];
    if (participants.length > 0 && totalPrizeGross > 0) {
      lines.push('');
      lines.push('👨‍👩‍👧‍👦 *RATEIO POR PARTICIPANTE*');
      participants.forEach((p) => {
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

  const ballSelectedClass = isLotofacil
    ? 'bg-gradient-to-b from-purple-500 to-purple-700 text-white'
    : isQuina
    ? 'bg-gradient-to-b from-indigo-500 to-indigo-700 text-white'
    : 'bg-gradient-to-b from-amber-400 to-amber-600 text-white';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <SearchCheck
                className={`h-5 w-5 ${
                  isLotofacil
                    ? 'text-purple-600 dark:text-purple-400'
                    : isQuina
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
              Conferidor de Resultado &amp; Rateio — {spec.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Busque qualquer concurso histórico, digite as {spec.drawnBalls} dezenas ou
              puxe o último resultado oficial da API.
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
            {/* Busca por número do concurso */}
            <form onSubmit={handleSearchConcurso} className="flex gap-2">
              <input
                type="number"
                min={1}
                value={concursoSearch}
                onChange={(e) => setConcursoSearch(e.target.value)}
                placeholder="Buscar concurso por nº (ex.: 2950)"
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

            {/* Entrada manual de dezenas */}
            <div className="flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={
                  isLotofacil
                    ? 'Ex.: 01 02 03 04 05 06 07 12 15 16 17 19 21 22 23'
                    : isQuina
                    ? 'Ex.: 11 27 42 51 68'
                    : 'Ex.: 09 13 21 32 33 59'
                }
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={applyManualText}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
              >
                Aplicar
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {sourceLabel}
                </span>
                {selectedNumbers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNumbers([]);
                      setSourceLabel(`Selecione ${spec.drawnBalls} dezenas`);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400"
                  >
                    <RotateCcw className="h-3 w-3" /> Limpar
                  </button>
                )}
              </div>
              <div className="flex min-h-[2.5rem] flex-wrap items-center gap-2">
                {selectedNumbers.length === 0 ? (
                  <span className="text-xs text-slate-400">
                    Nenhuma dezena selecionada ainda.
                  </span>
                ) : (
                  selectedNumbers.map((n) => (
                    <span
                      key={n}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full font-mono text-xs font-black shadow ${ballSelectedClass}`}
                    >
                      {formatPad2(n)}
                    </span>
                  ))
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
                        ? isLotofacil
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

      {!activeBolao ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
          Gere ou selecione um bolão da {spec.name} para conferir seus jogos automaticamente.
        </div>
      ) : summary ? (
        <div className="space-y-4">
          {isLotofacil ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-800 dark:text-amber-300">
                  <Trophy className="h-4 w-4" /> 15 Acertos
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalLoto15 ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-purple-300 bg-purple-50 p-4 shadow-sm dark:border-purple-500/40 dark:bg-purple-500/15">
                <div className="text-xs font-bold uppercase text-purple-800 dark:text-purple-300">
                  14 Acertos
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalLoto14 ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15">
                <div className="text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
                  13 Acertos
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalLoto13 ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-sky-300 bg-sky-50 p-4 shadow-sm dark:border-sky-500/40 dark:bg-sky-500/15">
                <div className="text-xs font-bold uppercase text-sky-800 dark:text-sky-300">
                  12 Acertos
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalLoto12 ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  11 Acertos
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalLoto11 ?? 0}
                </div>
              </div>
            </div>
          ) : isQuina ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-800 dark:text-amber-300">
                  <Trophy className="h-4 w-4" /> Quinas (5)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalQuinas}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
                  <Award className="h-4 w-4" /> Quadras (4)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalQuadras}
                </div>
              </div>
              <div className="rounded-2xl border border-sky-300 bg-sky-50 p-4 shadow-sm dark:border-sky-500/40 dark:bg-sky-500/15">
                <div className="text-xs font-bold uppercase text-sky-800 dark:text-sky-300">
                  Ternos (3)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalTernos}
                </div>
              </div>
              <div className="rounded-2xl border border-indigo-300 bg-indigo-50 p-4 shadow-sm dark:border-indigo-500/40 dark:bg-indigo-500/15">
                <div className="text-xs font-bold uppercase text-indigo-800 dark:text-indigo-300">
                  Duques (2)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalDuques}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  Premiados (2+)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.winningGamesCount}/{activeBolao.games.length}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-500/40 dark:bg-amber-500/15">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-800 dark:text-amber-300">
                  <Trophy className="h-4 w-4" /> Senas (6)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalSenas}
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-800 dark:text-emerald-300">
                  <Award className="h-4 w-4" /> Quinas (5)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalQuinas}
                </div>
              </div>
              <div className="rounded-2xl border border-sky-300 bg-sky-50 p-4 shadow-sm dark:border-sky-500/40 dark:bg-sky-500/15">
                <div className="text-xs font-bold uppercase text-sky-800 dark:text-sky-300">
                  Quadras (4)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.totalQuadras}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  Jogos Premiados
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">
                  {summary.winningGamesCount}/{activeBolao.games.length}
                </div>
              </div>
            </div>
          )}

          {/* Calculadora de Rateio de Prêmios por Cota */}
          {summary.winningGamesCount > 0 && (
            <div className="rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-5 shadow-sm dark:border-emerald-500/40 dark:from-emerald-950/30 dark:via-slate-800 dark:to-amber-950/20">
              <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-emerald-900 dark:text-emerald-300">
                    <DollarSign className="h-5 w-5" />
                    Calculadora de Rateio por Cota
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Informe o valor pago por faixa (prêmios em cascata de apostas múltiplas já
                    multiplicados automaticamente).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRateio}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
                >
                  {copiedRateio ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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
                    Valor por Cota ({activeBolao.quotasCount})
                  </div>
                  <div className="font-mono text-2xl font-extrabold text-amber-700 dark:text-amber-300">
                    {formatBRL(prizePerQuota)}
                  </div>
                </div>
              </div>

              {participants.length > 0 && totalPrizeGross > 0 && (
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
                      {participants.map((p) => (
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

          {/* Detalhamento jogo a jogo */}
          <div className="space-y-2.5">
            {summary.results.map((res) => {
              const badge =
                res.tier === 'sena' ||
                res.tier === 'loto15' ||
                (isQuina && res.tier === 'quina')
                  ? 'bg-amber-500 text-white'
                  : res.tier === 'loto14'
                  ? 'bg-purple-600 text-white'
                  : res.tier === 'quina' ||
                    res.tier === 'loto13' ||
                    (isQuina && res.tier === 'quadra')
                  ? 'bg-emerald-600 text-white'
                  : res.tier === 'quadra' || res.tier === 'terno' || res.tier === 'loto12'
                  ? 'bg-sky-600 text-white'
                  : res.tier === 'duque' || res.tier === 'loto11'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-400';

              const tierLabel =
                res.tier === 'sena'
                  ? 'SENA!'
                  : res.tier === 'quina'
                  ? 'QUINA!'
                  : res.tier === 'quadra'
                  ? 'QUADRA!'
                  : res.tier === 'terno'
                  ? 'TERNO!'
                  : res.tier === 'duque'
                  ? 'DUQUE!'
                  : res.tier === 'loto15'
                  ? '15 ACERTOS!'
                  : res.tier === 'loto14'
                  ? '14 ACERTOS!'
                  : res.tier === 'loto13'
                  ? '13 ACERTOS!'
                  : res.tier === 'loto12'
                  ? '12 ACERTOS!'
                  : res.tier === 'loto11'
                  ? '11 ACERTOS!'
                  : res.tier.startsWith('mm')
                  ? `FAIXA ${res.tier.slice(2)} (${res.hits}+${res.trevoHits ?? 0}T)!`
                  : 'Sem prêmio';

              return (
                <div
                  key={res.gameId}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 shadow-sm sm:flex-row sm:items-center ${
                    res.tier === 'sena' ||
                    res.tier === 'loto15' ||
                    (isQuina && res.tier === 'quina')
                      ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/15'
                      : res.tier === 'loto14'
                      ? 'border-purple-400 bg-purple-50 dark:bg-purple-500/15'
                      : res.tier === 'quina' ||
                        res.tier === 'loto13' ||
                        (isQuina && res.tier === 'quadra')
                      ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/15'
                      : res.tier === 'quadra' || res.tier === 'terno' || res.tier === 'loto12'
                      ? 'border-sky-300 bg-sky-50 dark:bg-sky-500/10'
                      : res.tier === 'duque' || res.tier === 'loto11'
                      ? 'border-indigo-300 bg-indigo-50 dark:bg-indigo-500/10'
                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1.5 font-mono text-xs font-extrabold text-slate-500 dark:text-amber-300">
                      Jogo {formatPad2(res.gameIndex)}
                    </span>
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
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                      {res.hits} {res.hits === 1 ? 'acerto' : 'acertos'}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 font-bold uppercase ${badge}`}>
                      {tierLabel}
                    </span>
                    {res.tier !== 'none' && res.dezenas.length > spec.drawnBalls && (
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
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
