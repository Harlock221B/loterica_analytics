'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clover,
  Grid3X3,
  LayoutGrid,
  Maximize2,
  Receipt,
  RotateCcw,
  Square,
  Sun,
} from 'lucide-react';
import { formatBRL, getLotterySpec, splitGamesIntoReceipts } from '@/lib/bolaoRules';
import { formatPad2 } from '@/lib/storage';
import type { GeneratedBolao, GeneratedGame } from '@/lib/types';

interface VolanteMirrorViewProps {
  bolao: GeneratedBolao | null;
  checkedGameIds: string[];
  onToggleGameChecked: (gameId: string) => void;
  onToggleManyChecked: (gameIds: string[], checked: boolean) => void;
  onGoToGenerator: () => void;
}

function groupInSheets(games: GeneratedGame[], perSheet: number): GeneratedGame[][] {
  const size = Math.max(1, perSheet);
  const sheets: GeneratedGame[][] = [];
  for (let i = 0; i < games.length; i += size) {
    sheets.push(games.slice(i, i + size));
  }
  return sheets;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export function VolanteMirrorView({
  bolao,
  checkedGameIds,
  onToggleGameChecked,
  onToggleManyChecked,
  onGoToGenerator,
}: VolanteMirrorViewProps) {
  const [focusMode, setFocusMode] = useState(false);
  const [focusIdx, setFocusIdx] = useState(0);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSupported, setWakeLockSupported] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    setWakeLockSupported(
      typeof navigator !== 'undefined' && 'wakeLock' in navigator
    );
    return () => {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!bolao) return;
    if (focusIdx >= bolao.games.length) {
      setFocusIdx(Math.max(0, bolao.games.length - 1));
    }
  }, [bolao, focusIdx]);

  useEffect(() => {
    if (!focusMode || !bolao) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        setFocusIdx((prev) => Math.min(bolao.games.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setFocusIdx((prev) => Math.max(0, prev - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        const current = bolao.games[focusIdx];
        if (current) onToggleGameChecked(current.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focusMode, bolao, focusIdx, onToggleGameChecked]);

  const toggleWakeLock = async () => {
    if (!wakeLockSupported) return;
    try {
      if (wakeLockActive && wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        setWakeLockActive(false);
      } else {
        const nav = navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        const sentinel = await nav.wakeLock.request('screen');
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
      }
    } catch {
      setWakeLockActive(false);
    }
  };

  if (!bolao) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <Grid3X3 className="mb-3 h-12 w-12 text-slate-400" />
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Nenhum bolão ativo ainda
        </h3>
        <p className="mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
          Crie ou importe um bolão em <strong>Criar Bolão</strong> para ver cada jogo
          desenhado igual ao papel da lotérica: Mega-Sena (6×10), +Milionária (5×10 + Trevos),
          Quina (8×10) ou Lotofácil (5×5).
        </p>
        <button
          type="button"
          onClick={onGoToGenerator}
          className="mt-5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-500"
        >
          Ir para o Gerador de Bolão
        </button>
      </div>
    );
  }

  const spec = getLotterySpec(bolao.config.lottery ?? 'megasena');
  const isQuina = spec.id === 'quina';
  const isLotofacil = spec.id === 'lotofacil';
  const isMaisMilionaria = spec.id === 'maismilionaria';
  const isVirada = spec.id === 'megasena' && bolao.config.viradaMode;

  const checkedSet = new Set(checkedGameIds);
  const doneCount = bolao.games.filter((g) => checkedSet.has(g.id)).length;
  const totalCount = bolao.games.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const receipts = splitGamesIntoReceipts(bolao.games, spec.maxGamesPerReceipt);

  const headerRibbonClass = isMaisMilionaria
    ? 'bg-sky-600 text-white'
    : isLotofacil
    ? 'bg-purple-600 text-white'
    : isQuina
    ? 'bg-indigo-600 text-white'
    : isVirada
    ? 'bg-gradient-to-r from-amber-500 to-emerald-600 text-white'
    : 'bg-emerald-600 text-white';

  const markedCellClass = isMaisMilionaria
    ? 'border-sky-900 bg-sky-700 font-black text-white shadow-sm ring-1 ring-sky-300'
    : isLotofacil
    ? 'border-purple-900 bg-purple-700 font-black text-white shadow-sm ring-1 ring-purple-300'
    : isQuina
    ? 'border-indigo-900 bg-indigo-700 font-black text-white shadow-sm ring-1 ring-indigo-300'
    : isVirada
    ? 'border-amber-700 bg-amber-500 font-black text-white shadow-sm ring-1 ring-amber-300'
    : 'border-emerald-900 bg-emerald-700 font-black text-white shadow-sm ring-1 ring-emerald-300';

  const currentFocusGame = bolao.games[focusIdx] ?? bolao.games[0];

  const handleCheckAndNext = () => {
    if (!currentFocusGame) return;
    if (!checkedSet.has(currentFocusGame.id)) {
      onToggleGameChecked(currentFocusGame.id);
    }
    // Procura o próximo jogo ainda não marcado
    const nextUncheckedAfter = bolao.games.findIndex(
      (g, i) => i > focusIdx && !checkedSet.has(g.id)
    );
    if (nextUncheckedAfter !== -1) {
      setFocusIdx(nextUncheckedAfter);
    } else if (focusIdx < bolao.games.length - 1) {
      setFocusIdx(focusIdx + 1);
    } else {
      const anyUnchecked = bolao.games.findIndex((g) => !checkedSet.has(g.id));
      if (anyUnchecked !== -1 && anyUnchecked !== focusIdx) {
        setFocusIdx(anyUnchecked);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Progresso e Controles */}
      <div className="rounded-2xl border border-amber-300/80 bg-white p-5 shadow-sm dark:border-amber-500/40 dark:bg-slate-800">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400">
              <ClipboardCheck className="h-4 w-4" />
              Volante {spec.name} ({spec.gridRows} linhas × {spec.gridCols} colunas •{' '}
              {spec.gamesPerSheet} jogos/folha)
            </div>
            <h2 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
              {bolao.name}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Visual de papel com rótulos <strong>L1–L{spec.gridRows}</strong> na lateral
              para não errar a linha • Casela de{' '}
              <strong className="text-slate-900 dark:text-amber-300">
                {bolao.config.numbersPerGame} dezenas
              </strong>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setFocusMode(false)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  !focusMode
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Folhas
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstUnchecked = bolao.games.findIndex((g) => !checkedSet.has(g.id));
                  if (firstUnchecked !== -1) setFocusIdx(firstUnchecked);
                  setFocusMode(true);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  focusMode
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Modo Foco
              </button>
            </div>

            {wakeLockSupported && (
              <button
                type="button"
                onClick={toggleWakeLock}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  wakeLockActive
                    ? 'border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
                title="Impede a tela do celular de apagar enquanto você marca os volantes"
              >
                <Sun className="h-3.5 w-3.5" />
                {wakeLockActive ? 'Tela Acesa' : 'Manter Acesa'}
              </button>
            )}

            <div className="text-right">
              <div className="font-mono text-2xl font-extrabold text-slate-900 dark:text-amber-300">
                {doneCount}/{totalCount}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                marcados ({progressPct}%)
              </div>
            </div>
            {doneCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onToggleManyChecked(
                    bolao.games.map((g) => g.id),
                    false
                  )
                }
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                title="Desmarcar todos os jogos"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* MODO FOCO: 1 jogo grande por tela (ideal para celular na lotérica) */}
      {focusMode && currentFocusGame ? (
        <div className="mx-auto max-w-xl overflow-hidden rounded-3xl border-2 border-slate-300 bg-[#fffdf8] shadow-xl dark:border-slate-600 dark:bg-slate-800">
          <div
            className={`flex items-center justify-between px-5 py-3.5 ${headerRibbonClass}`}
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                Jogo {focusIdx + 1} de {bolao.games.length} • Casela [{currentFocusGame.dezenas.length} dez.]
              </div>
              <div className="font-mono text-xl font-black">
                JOGO {formatPad2(currentFocusGame.index)}
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                checkedSet.has(currentFocusGame.id)
                  ? 'bg-white text-emerald-700'
                  : 'bg-white/25 text-white'
              }`}
            >
              {checkedSet.has(currentFocusGame.id) ? '✓ MARCADO' : 'PENDENTE'}
            </span>
          </div>

          <div className="space-y-5 p-5">
            {/* Dezenas em tamanho gigante */}
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-inner dark:border-slate-700 dark:bg-slate-900">
              {currentFocusGame.dezenas.map((n) => (
                <span
                  key={n}
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-full font-mono text-base font-black shadow-sm sm:h-12 sm:w-12 sm:text-lg ${markedCellClass}`}
                >
                  {formatPad2(n)}
                </span>
              ))}
            </div>

            {isMaisMilionaria && currentFocusGame.trevos && (
              <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-500/40 dark:bg-sky-500/10">
                <div className="mb-2 flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                  <Clover className="h-4 w-4" /> Marque também os Trevos:
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {[1, 2, 3, 4, 5, 6].map((t) => {
                    const hit = currentFocusGame.trevos?.includes(t);
                    return (
                      <div
                        key={t}
                        className={`flex h-11 items-center justify-center rounded-xl border font-mono text-sm font-black transition ${
                          hit
                            ? 'border-amber-600 bg-amber-500 text-white shadow-md'
                            : 'border-sky-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        <Clover className="mr-0.5 h-3 w-3" />
                        {t}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Grade ampliada */}
            <div className="rounded-2xl border border-slate-300 bg-[#f9f6ee] p-3 dark:border-slate-700 dark:bg-slate-950/90">
              <div className={`space-y-1.5 ${isLotofacil ? 'mx-auto max-w-xs' : ''}`}>
                {Array.from({ length: spec.gridRows }, (_, r) => (
                  <div key={r} className="flex items-center gap-1.5">
                    <span className="w-6 shrink-0 font-mono text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                      L{r + 1}
                    </span>
                    <div
                      className={`grid flex-1 gap-1.5 ${
                        spec.gridCols === 5 ? 'grid-cols-5' : 'grid-cols-10'
                      }`}
                    >
                      {Array.from({ length: spec.gridCols }, (_, c) => {
                        const num = r * spec.gridCols + c + 1;
                        const hit = currentFocusGame.dezenas.includes(num);
                        return (
                          <div
                            key={num}
                            className={`flex aspect-square items-center justify-center rounded-md border font-mono text-xs sm:text-sm leading-none transition ${
                              hit
                                ? checkedSet.has(currentFocusGame.id)
                                  ? 'border-emerald-700 bg-emerald-500 font-black text-white shadow'
                                  : markedCellClass
                                : 'border-slate-300/70 bg-white text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600'
                            }`}
                          >
                            {formatPad2(num)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Controles principais */}
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={focusIdx === 0}
                onClick={() => setFocusIdx((prev) => Math.max(0, prev - 1))}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </button>

              <button
                type="button"
                onClick={handleCheckAndNext}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-amber-500 px-5 py-3 text-sm font-extrabold text-white shadow-md transition hover:brightness-105"
              >
                <CheckSquare className="h-4 w-4" />
                {checkedSet.has(currentFocusGame.id) ? 'Próximo Jogo' : 'Marquei e Próximo'}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
              Dica: no computador use as setas <strong>← / →</strong> para navegar e{' '}
              <strong>Espaço</strong> para marcar.
            </p>
          </div>
        </div>
      ) : (
        /* MODO FOLHAS (fiel à quantidade real de jogos por volante físico) */
        receipts.map((receiptGames, rIdx) => {
          const sheets = groupInSheets(receiptGames, spec.gamesPerSheet);
          const receiptSubtotal =
            (bolao.totalCost / bolao.games.length) * receiptGames.length;

          return (
            <div key={rIdx} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-2 dark:border-slate-700">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                    {receipts.length > 1
                      ? `Recibo / Bolão ${rIdx + 1} (${receiptGames.length} jogos)`
                      : `Folhas de Volante (${receiptGames.length} jogos • ${spec.gamesPerSheet}/folha)`}
                  </h3>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-600 dark:text-amber-300">
                  Subtotal: {formatBRL(receiptSubtotal)} • {bolao.config.numbersPerGame} dez./jogo
                </span>
              </div>

              {sheets.map((sheetGames, sIdx) => {
                const allSheetDone = sheetGames.every((g) => checkedSet.has(g.id));
                return (
                  <div
                    key={sIdx}
                    className="overflow-hidden rounded-2xl border-2 border-slate-300 bg-[#fffdf8] shadow-md dark:border-slate-700 dark:bg-slate-800/95"
                  >
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 ${headerRibbonClass}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-white/25 px-2 py-0.5 font-mono text-[11px] font-extrabold">
                          FOLHA {sIdx + 1}
                        </span>
                        <span className="text-xs font-semibold">
                          Jogos {formatPad2(sheetGames[0].index)} a{' '}
                          {formatPad2(sheetGames[sheetGames.length - 1].index)} • Marcar casela{' '}
                          <strong>[{bolao.config.numbersPerGame} dez.]</strong>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onToggleManyChecked(
                            sheetGames.map((g) => g.id),
                            !allSheetDone
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur transition hover:bg-white/30"
                      >
                        {allSheetDone ? (
                          <CheckSquare className="h-3.5 w-3.5" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                        {allSheetDone ? 'Folha marcada' : 'Marcar folha inteira'}
                      </button>
                    </div>

                    <div
                      className={`grid grid-cols-1 gap-4 p-4 ${
                        spec.gamesPerSheet >= 5
                          ? 'md:grid-cols-2 xl:grid-cols-3'
                          : 'lg:grid-cols-3'
                      }`}
                    >
                      {sheetGames.map((game) => {
                        const isDone = checkedSet.has(game.id);
                        const selected = new Set(game.dezenas);

                        return (
                          <div
                            key={game.id}
                            className={`rounded-xl border p-3.5 transition-all ${
                              isDone
                                ? 'border-emerald-300 bg-emerald-50/70 opacity-85 dark:border-emerald-500/40 dark:bg-emerald-950/30'
                                : 'border-slate-200 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-900/80'
                            }`}
                          >
                            <div className="mb-2.5 flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-sm font-black text-slate-900 dark:text-amber-300">
                                    JOGO {formatPad2(game.index)}
                                  </span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {game.dezenas.length} dez.
                                  </span>
                                </div>
                                <div className="mt-0.5 font-mono text-xs font-extrabold tracking-wide text-slate-800 dark:text-white">
                                  {game.dezenas.map(formatPad2).join(' · ')}
                                </div>
                              </div>
                            </div>

                            <div className="rounded-lg border border-slate-300/90 bg-[#f9f6ee] p-2 dark:border-slate-700 dark:bg-slate-950/80">
                              <div className={`space-y-1 ${isLotofacil ? 'mx-auto max-w-[230px]' : ''}`}>
                                {Array.from({ length: spec.gridRows }, (_, r) => (
                                  <div key={r} className="flex items-center gap-1">
                                    <span className="w-5 shrink-0 font-mono text-[9px] font-bold text-slate-400 dark:text-slate-500">
                                      L{r + 1}
                                    </span>
                                    <div
                                      className={`grid flex-1 gap-1 ${
                                        spec.gridCols === 5 ? 'grid-cols-5' : 'grid-cols-10'
                                      }`}
                                    >
                                      {Array.from({ length: spec.gridCols }, (_, c) => {
                                        const num = r * spec.gridCols + c + 1;
                                        const hit = selected.has(num);
                                        return (
                                          <div
                                            key={num}
                                            className={`flex aspect-square items-center justify-center rounded-[4px] border font-mono text-[11px] leading-none transition ${
                                              hit
                                                ? isDone
                                                  ? 'border-emerald-700 bg-emerald-500 font-black text-white shadow-sm'
                                                  : markedCellClass
                                                : 'border-slate-300/70 bg-white text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600'
                                            }`}
                                          >
                                            {formatPad2(num)}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {isMaisMilionaria && game.trevos && (
                              <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50/70 p-2 dark:border-sky-500/35 dark:bg-sky-500/10">
                                <div className="mb-1 flex items-center gap-1 text-[9px] font-extrabold uppercase text-sky-800 dark:text-sky-300">
                                  <Clover className="h-3 w-3" /> Trevos: {game.trevos.join(' · ')}
                                </div>
                                <div className="grid grid-cols-6 gap-1">
                                  {[1, 2, 3, 4, 5, 6].map((t) => {
                                    const hit = game.trevos?.includes(t);
                                    return (
                                      <div
                                        key={t}
                                        className={`flex h-6 items-center justify-center rounded border font-mono text-[10px] font-bold ${
                                          hit
                                            ? isDone
                                              ? 'border-emerald-700 bg-emerald-500 text-white'
                                              : 'border-amber-600 bg-amber-500 text-white shadow-sm'
                                            : 'border-sky-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900'
                                        }`}
                                      >
                                        {t}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            <div className="mt-3 flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                Σ{game.sum} • {game.evens}P/{game.odds}I • &gt;
                                {spec.antiSplitThreshold}:{game.above31}
                              </span>

                              <button
                                type="button"
                                onClick={() => onToggleGameChecked(game.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold transition ${
                                  isDone
                                    ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                                    : 'border-slate-300 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50 dark:border-amber-500/40 dark:bg-slate-800 dark:text-amber-300'
                                }`}
                              >
                                {isDone ? (
                                  <CheckSquare className="h-3.5 w-3.5" />
                                ) : (
                                  <Square className="h-3.5 w-3.5" />
                                )}
                                {isDone ? 'Já marquei!' : 'Já marquei no papel'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })
      )}
    </div>
  );
}
