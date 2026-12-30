'use client';

import { formatBRL, getLotterySpec, splitGamesIntoReceipts } from '@/lib/bolaoRules';
import { formatPad2 } from '@/lib/storage';
import type { GeneratedBolao, Participant } from '@/lib/types';

interface PrintMirrorSheetProps {
  bolao: GeneratedBolao | null;
  participants: Participant[];
  checkedGameIds: string[];
}

export function PrintMirrorSheet({
  bolao,
  participants,
  checkedGameIds,
}: PrintMirrorSheetProps) {
  if (!bolao) return null;

  const spec = getLotterySpec(bolao.config.lottery ?? 'megasena');
  const receipts = splitGamesIntoReceipts(bolao.games, spec.maxGamesPerReceipt);
  const checkedSet = new Set(checkedGameIds);
  const totalQuotasAssigned = participants.reduce((acc, p) => acc + p.quotas, 0);
  const totalCollected = participants
    .filter((p) => p.paid)
    .reduce((acc, p) => acc + p.quotas * bolao.costPerQuota, 0);

  return (
    <div className="print-only bg-white p-2 text-zinc-900">
      <div className="mb-5 border-b-2 border-emerald-900 pb-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-emerald-950">
              {bolao.name}
            </h1>
            <p className="mt-0.5 text-xs text-zinc-600">
              Espelho {spec.name} ({spec.gridRows}×{spec.gridCols}) para Preenchimento Manual —
              MegaBolão Analytics • {new Date(bolao.createdAt).toLocaleString('pt-BR')}
            </p>
          </div>
          <div className="text-right text-xs">
            <div className="font-bold text-emerald-950">
              Total: {formatBRL(bolao.totalCost)}
            </div>
            <div className="text-zinc-700">
              {bolao.quotasCount} cotas de {formatBRL(bolao.costPerQuota)}
            </div>
            <div className="text-zinc-600">
              Cobertura: {bolao.coverageCount}/{spec.totalBalls} dezenas
            </div>
          </div>
        </div>
      </div>

      {receipts.map((receiptGames, rIdx) => (
        <section key={rIdx} className="mb-6">
          <div className="mb-2 flex items-center justify-between border-b border-zinc-300 pb-1">
            <h2 className="text-sm font-bold uppercase tracking-wide text-emerald-950">
              {receipts.length > 1
                ? `Recibo / Bolão ${rIdx + 1} (${receiptGames.length} jogos de ${bolao.config.numbersPerGame} dez.)`
                : `Jogos (${receiptGames.length} jogos de ${bolao.config.numbersPerGame} dezenas)`}
            </h2>
            <span className="text-[11px] text-zinc-600">
              Subtotal: {formatBRL((bolao.totalCost / bolao.games.length) * receiptGames.length)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {receiptGames.map((game) => {
              const selected = new Set(game.dezenas);
              return (
                <div
                  key={game.id}
                  className="print-break-inside-avoid rounded-lg border border-zinc-400 p-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-bold text-zinc-900">
                      Jogo {formatPad2(game.index)}:{' '}
                      <span className="font-mono font-semibold text-emerald-950">
                        {game.dezenas.map(formatPad2).join(' ')}
                      </span>
                    </span>
                    <span className="text-[10px] text-zinc-600">
                      {checkedSet.has(game.id) ? '[X] Marcado' : '[ ] Marcar'}
                    </span>
                  </div>

                  <div
                    className={`grid gap-0.5 font-mono text-[9px] ${
                      spec.gridCols === 5 ? 'mx-auto max-w-[160px] grid-cols-5' : 'grid-cols-10'
                    }`}
                  >
                    {Array.from({ length: spec.totalBalls }, (_, idx) => {
                      const num = idx + 1;
                      const isHit = selected.has(num);
                      return (
                        <div
                          key={num}
                          className={`flex h-4 items-center justify-center rounded-[2px] border text-center ${
                            isHit
                              ? 'border-zinc-900 bg-zinc-900 font-bold text-white'
                              : 'border-zinc-300 text-zinc-500'
                          }`}
                        >
                          {formatPad2(num)}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-1 flex justify-between text-[9px] text-zinc-600">
                    <span>Soma: {game.sum}</span>
                    {game.trevos && game.trevos.length > 0 && (
                      <span className="font-bold text-zinc-900">
                        Trevos: {game.trevos.join(' · ')}
                      </span>
                    )}
                    <span>
                      {game.evens}P / {game.odds}I
                    </span>
                    <span>
                      &gt;{spec.antiSplitThreshold}: {game.above31}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {participants.length > 0 && (
        <section className="print-break-inside-avoid mt-6 border-t-2 border-emerald-900 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-emerald-950">
              Tabela de Cotas e Participantes
            </h2>
            <span className="text-xs text-zinc-700">
              Cotas atribuídas: {totalQuotasAssigned} • Arrecadado: {formatBRL(totalCollected)} /{' '}
              {formatBRL(bolao.totalCost)}
            </span>
          </div>

          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-400 bg-zinc-100 text-left">
                <th className="p-1.5 font-bold">Nome</th>
                <th className="p-1.5 font-bold">Cotas</th>
                <th className="p-1.5 font-bold">Valor</th>
                <th className="p-1.5 font-bold">Forma</th>
                <th className="p-1.5 font-bold">Status</th>
                <th className="p-1.5 font-bold">Assinatura / Obs.</th>
              </tr>
            </thead>
            <tbody>
              {participants.map((p) => (
                <tr key={p.id} className="border-b border-zinc-200">
                  <td className="p-1.5 font-medium">{p.name}</td>
                  <td className="p-1.5">{p.quotas}</td>
                  <td className="p-1.5 font-mono">
                    {formatBRL(p.quotas * bolao.costPerQuota)}
                  </td>
                  <td className="p-1.5 capitalize">{p.paymentMethod}</td>
                  <td className="p-1.5 font-semibold">
                    {p.paid ? 'PAGO' : 'Pendente'}
                  </td>
                  <td className="p-1.5 text-zinc-500">{p.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
