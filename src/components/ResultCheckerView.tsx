'use client';

import { useEffect, useMemo, useState } from 'react';
import { Award, Download, RotateCcw, SearchCheck, Sparkles, Trophy } from 'lucide-react';
import { checkBolaoResults, getLotterySpec } from '@/lib/bolaoRules';
import { formatPad2 } from '@/lib/storage';
import type { GeneratedBolao, LotteryType, MegaSenaDraw } from '@/lib/types';

interface ResultCheckerViewProps {
  lottery: LotteryType;
  activeBolao: GeneratedBolao | null;
  latestDraw: MegaSenaDraw | null;
  specialDraws: MegaSenaDraw[];
  onRefreshApi: () => Promise<void>;
  refreshing: boolean;
}

export function ResultCheckerView({
  lottery,
  activeBolao,
  latestDraw,
  specialDraws,
  onRefreshApi,
  refreshing,
}: ResultCheckerViewProps) {
  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>(
    latestDraw?.dezenas ?? []
  );
  const [manualInput, setManualInput] = useState('');
  const [sourceLabel, setSourceLabel] = useState<string>(
    latestDraw
      ? `Último concurso carregado (#${latestDraw.concurso})`
      : `Selecione ${spec.drawnBalls} dezenas`
  );

  useEffect(() => {
    setSelectedNumbers(latestDraw?.dezenas ?? []);
    setManualInput('');
    setSourceLabel(
      latestDraw
        ? `Último concurso ${spec.name} (#${latestDraw.concurso})`
        : `Selecione ${spec.drawnBalls} dezenas`
    );
  }, [lottery, latestDraw, spec.name, spec.drawnBalls]);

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

  const handleLoadLatest = async () => {
    await onRefreshApi();
    if (latestDraw) {
      setSelectedNumbers([...latestDraw.dezenas].sort((a, b) => a - b));
      setSourceLabel(
        `Concurso #${latestDraw.concurso}${latestDraw.data ? ` (${latestDraw.data.split('-').reverse().join('/')})` : ''}`
      );
    }
  };

  const summary = useMemo(() => {
    if (!activeBolao || selectedNumbers.length === 0) return null;
    return checkBolaoResults(activeBolao.games, selectedNumbers, lottery);
  }, [activeBolao, selectedNumbers, lottery]);

  const drawnSet = useMemo(() => new Set(selectedNumbers), [selectedNumbers]);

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
              Conferidor de Resultado — {spec.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Digite as {spec.drawnBalls} dezenas sorteadas (01 a {spec.totalBalls}), clique no
              mini-volante ou puxe o último concurso da API.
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
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white"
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
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-full font-mono text-sm font-black shadow ${ballSelectedClass}`}
                    >
                      {formatPad2(n)}
                    </span>
                  ))
                )}
              </div>
            </div>

            {specialDraws.length > 0 && (
              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  <Sparkles className="h-3 w-3" /> Simular com {spec.specialName} anterior:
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
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">Escolher edição para testar seus jogos...</option>
                  {[...specialDraws].reverse().map((d) => (
                    <option key={d.concurso} value={d.concurso}>
                      #{d.concurso}
                      {d.data ? ` (${d.data.split('-').reverse().join('/')})` : ''} —{' '}
                      {d.dezenas.map(formatPad2).join(' ')}
                    </option>
                  ))}
                </select>
              </div>
            )}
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
