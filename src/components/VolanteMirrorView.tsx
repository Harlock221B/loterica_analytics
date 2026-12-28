'use client';

import {
  CheckSquare,
  ClipboardCheck,
  Grid3X3,
  Receipt,
  RotateCcw,
  Square,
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

function groupInThrees(games: GeneratedGame[]): GeneratedGame[][] {
  const sheets: GeneratedGame[][] = [];
  for (let i = 0; i < games.length; i += 3) {
    sheets.push(games.slice(i, i + 3));
  }
  return sheets;
}

export function VolanteMirrorView({
  bolao,
  checkedGameIds,
  onToggleGameChecked,
  onToggleManyChecked,
  onGoToGenerator,
}: VolanteMirrorViewProps) {
  if (!bolao) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <Grid3X3 className="mb-3 h-12 w-12 text-slate-400" />
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Nenhum bolão ativo ainda
        </h3>
        <p className="mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
          Gere um bolão na aba <strong>Gerador</strong> para visualizar cada jogo em uma
          folha clara fiel ao volante físico da Caixa (6×10 na Mega-Sena ou 8×10 na Quina).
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
  const isVirada = spec.id === 'megasena' && bolao.config.viradaMode;

  const checkedSet = new Set(checkedGameIds);
  const doneCount = bolao.games.filter((g) => checkedSet.has(g.id)).length;
  const totalCount = bolao.games.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const receipts = splitGamesIntoReceipts(bolao.games, spec.maxGamesPerReceipt);

  const headerRibbonClass = isLotofacil
    ? 'bg-purple-600 text-white'
    : isQuina
    ? 'bg-indigo-600 text-white'
    : isVirada
    ? 'bg-gradient-to-r from-amber-500 to-emerald-600 text-white'
    : 'bg-emerald-600 text-white';

  const markedCellClass = isLotofacil
    ? 'border-purple-900 bg-purple-700 font-black text-white shadow-sm ring-1 ring-purple-300'
    : isQuina
    ? 'border-indigo-900 bg-indigo-700 font-black text-white shadow-sm ring-1 ring-indigo-300'
    : isVirada
    ? 'border-amber-700 bg-amber-500 font-black text-white shadow-sm ring-1 ring-amber-300'
    : 'border-emerald-900 bg-emerald-700 font-black text-white shadow-sm ring-1 ring-emerald-300';

  return (
    <div className="space-y-6">
      {/* Progresso */}
      <div className="rounded-2xl border border-amber-300/80 bg-white p-5 shadow-sm dark:border-amber-500/40 dark:bg-slate-800">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400">
              <ClipboardCheck className="h-4 w-4" />
              Volante {spec.name} ({spec.gridRows} linhas × {spec.gridCols} colunas • 01 a{' '}
              {spec.totalBalls})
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

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="font-mono text-2xl font-extrabold text-slate-900 dark:text-amber-300">
                {doneCount}/{totalCount}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                jogos marcados ({progressPct}%)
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

      {/* Recibos e Folhas (3 em 3 jogos) */}
      {receipts.map((receiptGames, rIdx) => {
        const sheets = groupInThrees(receiptGames);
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
                    : `Folhas de Volante (${receiptGames.length} jogos)`}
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
                  {/* Cabeçalho estilo volante físico */}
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

                  {/* 3 jogos lado a lado */}
                  <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-3">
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

                          {/* Grade fiel ao papel com indicador de linha L1..Ln */}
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
      })}
    </div>
  );
}
