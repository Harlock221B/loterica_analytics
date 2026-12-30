'use client';

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Info,
  Layers,
  Plus,
  QrCode,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  formatBRL,
  getLotterySpec,
  getPriceTable,
  simulateBudgetStrategies,
  validateCaixaBolao,
} from '@/lib/bolaoRules';
import { generatePixPayload } from '@/lib/pix';
import type { BudgetConfig } from '@/lib/storage';
import type {
  BudgetStrategy,
  GeneratedBolao,
  LotteryType,
  Participant,
  PixConfig,
} from '@/lib/types';

interface BudgetAndParticipantsViewProps {
  lottery: LotteryType;
  budgetConfig: BudgetConfig;
  onChangeBudgetConfig: (next: BudgetConfig) => void;
  participants: Participant[];
  onChangeParticipants: (next: Participant[]) => void;
  allBoloes: GeneratedBolao[];
  participantsByBolao: Record<string, Participant[]>;
  pixConfig: PixConfig;
  onChangePixConfig: (next: PixConfig) => void;
  activeBolao: GeneratedBolao | null;
  onApplyStrategyToGenerator: (gamesCount: number, numbersPerGame: number) => void;
  onGenerateMixedStrategy?: (strategy: BudgetStrategy) => void;
}

export function BudgetAndParticipantsView({
  lottery,
  budgetConfig,
  onChangeBudgetConfig,
  participants,
  onChangeParticipants,
  allBoloes,
  participantsByBolao,
  pixConfig,
  onChangePixConfig,
  activeBolao,
  onApplyStrategyToGenerator,
  onGenerateMixedStrategy,
}: BudgetAndParticipantsViewProps) {
  const spec = getLotterySpec(lottery);
  const isQuina = lottery === 'quina';
  const isLotofacil = lottery === 'lotofacil';
  const priceTable = useMemo(() => getPriceTable(lottery), [lottery]);
  const [newName, setNewName] = useState('');
  const [newQuotas, setNewQuotas] = useState(1);
  const [newMethod, setNewMethod] = useState<'pix' | 'dinheiro' | 'outro'>('pix');
  const [copiedPix, setCopiedPix] = useState<string | null>(null);
  const [pixModalTarget, setPixModalTarget] = useState<{
    label: string;
    amount: number;
    payload: string;
  } | null>(null);
  const [pixQrDataUrl, setPixQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!pixModalTarget) {
      setPixQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(pixModalTarget.payload, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setPixQrDataUrl(url);
      })
      .catch(() => {
        if (active) setPixQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [pixModalTarget]);

  const otherBoloesWithParticipants = useMemo(
    () =>
      allBoloes.filter(
        (b) => b.id !== activeBolao?.id && (participantsByBolao[b.id]?.length ?? 0) > 0
      ),
    [allBoloes, activeBolao?.id, participantsByBolao]
  );

  const handleCopyParticipantsFrom = (sourceBolaoId: string) => {
    const sourceList = participantsByBolao[sourceBolaoId] ?? [];
    if (sourceList.length === 0) return;
    const cloned: Participant[] = sourceList.map((p, idx) => ({
      ...p,
      id: `p-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      paid: false,
      paidAt: undefined,
    }));
    onChangeParticipants([...participants, ...cloned]);
  };

  const handleOpenPixModal = (label: string, amount: number) => {
    if (!pixConfig.key.trim()) return;
    const payload = generatePixPayload({
      key: pixConfig.key,
      merchantName: pixConfig.beneficiary || 'ORGANIZADOR BOLAO',
      merchantCity: pixConfig.city || 'SAO PAULO',
      amount,
      txid: (activeBolao?.id ?? 'MEGABOLAO').replace(/[^a-zA-Z0-9]/g, '').slice(-15),
    });
    if (!payload) return;
    setPixModalTarget({ label, amount, payload });
  };

  const copyPixCode = async (payload: string, id: string) => {
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = payload;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedPix(id);
    setTimeout(() => setCopiedPix(null), 2200);
  };

  const effectiveTotalBudget =
    budgetConfig.mode === 'per-person'
      ? Math.max(0, budgetConfig.participantsCount * budgetConfig.amountPerPerson)
      : Math.max(0, budgetConfig.totalBudget);

  const strategies = useMemo(
    () =>
      simulateBudgetStrategies(
        effectiveTotalBudget,
        Math.max(1, budgetConfig.participantsCount),
        lottery
      ),
    [effectiveTotalBudget, budgetConfig.participantsCount, lottery]
  );

  const activeAlerts = useMemo(() => {
    if (!activeBolao) return [];
    const bolaoLottery = activeBolao.config.lottery ?? lottery;
    return validateCaixaBolao(
      activeBolao.games.length,
      activeBolao.config.numbersPerGame,
      activeBolao.quotasCount,
      bolaoLottery
    );
  }, [activeBolao, lottery]);

  const targetMeta = activeBolao ? activeBolao.totalCost : effectiveTotalBudget;
  const costPerQuota = activeBolao
    ? activeBolao.costPerQuota
    : budgetConfig.mode === 'per-person'
    ? budgetConfig.amountPerPerson
    : effectiveTotalBudget / Math.max(1, budgetConfig.participantsCount);

  const totalQuotasAssigned = participants.reduce((acc, p) => acc + p.quotas, 0);
  const totalCollected = participants
    .filter((p) => p.paid)
    .reduce((acc, p) => acc + p.quotas * costPerQuota, 0);
  const progressPct =
    targetMeta > 0 ? Math.min(100, (totalCollected / targetMeta) * 100) : 0;

  const handleAddParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const next: Participant = {
      id: `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: trimmed,
      quotas: Math.max(1, newQuotas),
      paid: false,
      paymentMethod: newMethod,
    };
    onChangeParticipants([...participants, next]);
    setNewName('');
    setNewQuotas(1);
  };

  const handleTogglePaid = (id: string) => {
    onChangeParticipants(
      participants.map((p) =>
        p.id === id
          ? {
              ...p,
              paid: !p.paid,
              paidAt: !p.paid ? new Date().toISOString() : undefined,
            }
          : p
      )
    );
  };

  const handleRemoveParticipant = (id: string) => {
    onChangeParticipants(participants.filter((p) => p.id !== id));
  };

  const handleUpdateMethod = (id: string, method: 'pix' | 'dinheiro' | 'outro') => {
    onChangeParticipants(
      participants.map((p) => (p.id === id ? { ...p, paymentMethod: method } : p))
    );
  };

  const cardClass =
    'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800';
  const inputClass =
    'rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:placeholder-slate-500';

  return (
    <div className="space-y-6">
      {/* Simulador de Orçamento */}
      <div className={cardClass}>
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Calculator className="h-5 w-5 text-amber-500" />
              Simulador de Orçamento — {spec.name} (Tabela 2026)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aposta simples:{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatBRL(spec.simpleBetPrice)}
              </strong>{' '}
              ({spec.minNumbersPerGame} dezenas) • Compare 3 estratégias prontas.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() =>
                onChangeBudgetConfig({ ...budgetConfig, mode: 'per-person' })
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                budgetConfig.mode === 'per-person'
                  ? isLotofacil
                    ? 'bg-purple-600 text-white shadow-sm'
                    : isQuina
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Por Pessoa
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeBudgetConfig({ ...budgetConfig, mode: 'total' })
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                budgetConfig.mode === 'total'
                  ? isLotofacil
                    ? 'bg-purple-600 text-white shadow-sm'
                    : isQuina
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Orçamento Total
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Número de Participantes
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={budgetConfig.participantsCount}
              onChange={(e) =>
                onChangeBudgetConfig({
                  ...budgetConfig,
                  participantsCount: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className={`${inputClass} w-full font-mono`}
            />
          </div>

          {budgetConfig.mode === 'per-person' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Valor por Pessoa (R$)
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={budgetConfig.amountPerPerson}
                onChange={(e) =>
                  onChangeBudgetConfig({
                    ...budgetConfig,
                    amountPerPerson: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className={`${inputClass} w-full font-mono`}
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Orçamento Total (R$)
              </label>
              <input
                type="number"
                min={spec.simpleBetPrice}
                step={spec.simpleBetPrice}
                value={budgetConfig.totalBudget}
                onChange={(e) =>
                  onChangeBudgetConfig({
                    ...budgetConfig,
                    totalBudget: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className={`${inputClass} w-full font-mono`}
              />
            </div>
          )}

          <div className="flex flex-col justify-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 dark:border-amber-500/40 dark:bg-amber-500/10">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Total Disponível
            </span>
            <span className="font-mono text-2xl font-extrabold text-slate-900 dark:text-amber-300">
              {formatBRL(effectiveTotalBudget)}
            </span>
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              {formatBRL(
                effectiveTotalBudget / Math.max(1, budgetConfig.participantsCount)
              )}{' '}
              por participante
            </span>
          </div>
        </div>

        {/* 3 Estratégias */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {strategies.map((strat, idx) => (
            <div
              key={strat.id}
              className={`flex flex-col justify-between rounded-2xl border p-4 ${
                idx === 1
                  ? 'border-amber-400 bg-amber-50/50 shadow-sm dark:border-amber-500/50 dark:bg-amber-500/10'
                  : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Estratégia {idx + 1}
                  </span>
                  {idx === 1 && (
                    <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-950 dark:bg-amber-500/25 dark:text-amber-200">
                      Equilíbrio
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {strat.title}
                </h3>
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {strat.subtitle}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {strat.description}
                </p>

                <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-800">
                  {strat.items.length === 0 ? (
                    <div className="text-slate-400">
                      Aumente o orçamento para pelo menos {formatBRL(spec.simpleBetPrice)}.
                    </div>
                  ) : (
                    strat.items.map((item) => (
                      <div
                        key={item.dezenas}
                        className="flex items-center justify-between font-mono"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          {item.gamesCount}x {item.dezenas} dez.
                        </span>
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          {formatBRL(item.subtotal)}
                        </span>
                      </div>
                    ))
                  )}
                  <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-mono text-[11px] dark:border-slate-700">
                    <span className="text-slate-500 dark:text-slate-400">
                      Total ({strat.totalSimpleEquiv} eq.)
                    </span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {formatBRL(strat.totalCost)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>Sobra de caixa</span>
                    <span className="font-mono">{formatBRL(strat.remainingBudget)}</span>
                  </div>
                </div>

                <ul className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {strat.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-1.5">
                      <span
                        className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                          isQuina ? 'bg-indigo-500' : 'bg-emerald-500'
                        }`}
                      />
                      {h}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {strat.items.length > 1 && onGenerateMixedStrategy && (
                  <button
                    type="button"
                    disabled={strat.totalGames === 0}
                    onClick={() => onGenerateMixedStrategy(strat)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-40"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Gerar os {strat.items.length} Recibos Automaticamente
                  </button>
                )}
                <button
                  type="button"
                  disabled={strat.totalGames === 0}
                  onClick={() =>
                    onApplyStrategyToGenerator(
                      strat.primaryGamesCount,
                      strat.primaryNumbersPerGame
                    )
                  }
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition disabled:opacity-40 ${
                    isLotofacil
                      ? 'border-purple-300 bg-purple-50 text-purple-800 hover:bg-purple-100 dark:border-purple-500/40 dark:bg-purple-500/15 dark:text-purple-200'
                      : isQuina
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200'
                  }`}
                >
                  Carregar no Gerador
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Alertas da Caixa */}
      {activeBolao && activeAlerts.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-amber-300">
            Regras da Caixa para o Bolão Ativo ({activeBolao.name})
          </h3>
          {activeAlerts.map((alert, i) => (
            <div
              key={i}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                alert.level === 'error'
                  ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200'
                  : alert.level === 'warning'
                  ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
                  : 'border-sky-200 bg-sky-50 text-sky-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {alert.level === 'info' ? (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <span>
                <strong>{alert.title}:</strong> {alert.message}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Cobrança Pix do Organizador */}
      <div className={cardClass}>
        <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <QrCode className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Cobrança Pix do Organizador
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Preencha sua chave Pix para gerar <strong>Pix Copia e Cola</strong> + QR Code no
              valor exato da cota (e incluir automaticamente no texto do WhatsApp).
            </p>
          </div>
          {pixConfig.key.trim() && costPerQuota > 0 && (
            <button
              type="button"
              onClick={() => handleOpenPixModal('1 Cota do Bolão', costPerQuota)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
            >
              <QrCode className="h-4 w-4" />
              Gerar QR de 1 Cota ({formatBRL(costPerQuota)})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Chave Pix (CPF, e-mail, celular ou aleatória)
            </label>
            <input
              type="text"
              value={pixConfig.key}
              onChange={(e) => onChangePixConfig({ ...pixConfig, key: e.target.value })}
              placeholder="Ex.: voce@email.com ou +5511999999999"
              className={`${inputClass} w-full`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nome do Recebedor
            </label>
            <input
              type="text"
              value={pixConfig.beneficiary}
              onChange={(e) =>
                onChangePixConfig({ ...pixConfig, beneficiary: e.target.value })
              }
              placeholder="Ex.: Maria Silva"
              className={`${inputClass} w-full`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Cidade
            </label>
            <input
              type="text"
              value={pixConfig.city}
              onChange={(e) => onChangePixConfig({ ...pixConfig, city: e.target.value })}
              placeholder="Ex.: Sao Paulo"
              className={`${inputClass} w-full`}
            />
          </div>
        </div>
      </div>

      {/* Participantes por bolão */}
      <div className={cardClass}>
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Users className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Participantes deste Bolão
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeBolao
                ? `Lista exclusiva de "${activeBolao.name}" — Cota de ${formatBRL(costPerQuota)}`
                : `Lista padrão (sem bolão ativo) — Cota de ${formatBRL(costPerQuota)}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {otherBoloesWithParticipants.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    handleCopyParticipantsFrom(e.target.value);
                    e.target.value = '';
                  }
                }}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="">Copiar lista de outro bolão...</option>
                {otherBoloesWithParticipants.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({participantsByBolao[b.id]?.length ?? 0} pessoas)
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
              <Wallet className="h-4 w-4 text-amber-500" />
              <div>
                <div className="font-mono font-extrabold text-slate-900 dark:text-amber-300">
                  {formatBRL(totalCollected)} / {formatBRL(targetMeta)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {participants.filter((p) => p.paid).length}/{participants.length} pagos •{' '}
                  {totalQuotasAssigned} cotas
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-5">
          <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
            <span>Progresso de arrecadação</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {progressPct.toFixed(0)}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <form
          onSubmit={handleAddParticipant}
          className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nome do familiar ou amigo..."
            className={`${inputClass} sm:col-span-5`}
          />
          <input
            type="number"
            min={1}
            max={50}
            value={newQuotas}
            onChange={(e) => setNewQuotas(Math.max(1, Number(e.target.value) || 1))}
            className={`${inputClass} font-mono sm:col-span-2`}
            title="Quantidade de cotas"
          />
          <select
            value={newMethod}
            onChange={(e) =>
              setNewMethod(e.target.value as 'pix' | 'dinheiro' | 'outro')
            }
            className={`${inputClass} sm:col-span-3`}
          >
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="outro">Outro</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 sm:col-span-2"
          >
            <Plus className="h-4 w-4" />
            Adicionar
          </button>
        </form>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3.5 py-2.5">Pago</th>
                <th className="px-3.5 py-2.5">Participante</th>
                <th className="px-3.5 py-2.5">Cotas</th>
                <th className="px-3.5 py-2.5">Valor</th>
                <th className="px-3.5 py-2.5">Forma</th>
                <th className="px-3.5 py-2.5 text-right">Remover</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-700 dark:bg-slate-800">
              {participants.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-xs text-slate-400"
                  >
                    Nenhum participante cadastrado ainda. Adicione os nomes da família acima.
                  </td>
                </tr>
              ) : (
                participants.map((p) => (
                  <tr
                    key={p.id}
                    className={
                      p.paid ? 'bg-emerald-50/50 dark:bg-emerald-500/10' : ''
                    }
                  >
                    <td className="px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePaid(p.id)}
                        className="inline-flex items-center gap-1.5 font-semibold"
                      >
                        {p.paid ? (
                          <>
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-emerald-700 dark:text-emerald-300">
                              Pago
                            </span>
                          </>
                        ) : (
                          <>
                            <Circle className="h-5 w-5 text-amber-500" />
                            <span className="text-amber-700 dark:text-amber-300">
                              Pendente
                            </span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white">
                      {p.name}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700 dark:text-slate-200">
                      {p.quotas}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-bold text-amber-700 dark:text-amber-300">
                      {formatBRL(p.quotas * costPerQuota)}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <select
                        value={p.paymentMethod}
                        onChange={(e) =>
                          handleUpdateMethod(
                            p.id,
                            e.target.value as 'pix' | 'dinheiro' | 'outro'
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="pix">Pix</option>
                        <option value="dinheiro">Dinheiro</option>
                        <option value="outro">Outro</option>
                      </select>
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {!p.paid && pixConfig.key.trim() && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPixModal(
                                `${p.name} (${p.quotas} ${p.quotas === 1 ? 'cota' : 'cotas'})`,
                                p.quotas * costPerQuota
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                            title="Gerar QR Code Pix para este participante"
                          >
                            <QrCode className="h-3 w-3" />
                            Pix
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveParticipant(p.id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-500/20 dark:hover:text-red-300"
                          title="Remover participante"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tabela Oficial 2026 */}
      <div className={cardClass}>
        <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
          Tabela Oficial {spec.name} 2026 ({spec.minNumbersPerGame} a {spec.maxNumbersPerGame} Dezenas)
        </h3>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3.5 py-2.5">Dezenas</th>
                <th className="px-3.5 py-2.5">Apostas Simples Eq.</th>
                <th className="px-3.5 py-2.5">Valor da Aposta</th>
                <th className="px-3.5 py-2.5">Mín. p/ Bolão</th>
                <th className="px-3.5 py-2.5">Cotas Permitidas</th>
                <th className="px-3.5 py-2.5">Cota Mínima</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white font-mono dark:divide-slate-700 dark:bg-slate-800">
              {priceTable.map((row) => (
                <tr
                  key={row.dezenas}
                  className="hover:bg-slate-50 dark:hover:bg-slate-700/40"
                >
                  <td className="px-3.5 py-2 font-sans font-bold text-slate-900 dark:text-white">
                    {row.dezenas} dezenas
                  </td>
                  <td className="px-3.5 py-2 text-slate-700 dark:text-slate-300">
                    {row.simpleEquiv.toLocaleString('pt-BR')}
                  </td>
                  <td className="px-3.5 py-2 font-bold text-amber-700 dark:text-amber-300">
                    {formatBRL(row.price)}
                  </td>
                  <td className="px-3.5 py-2 text-slate-600 dark:text-slate-300">
                    {row.minBolaoGames} {row.minBolaoGames === 1 ? 'jogo' : 'jogos'} (
                    {formatBRL(row.minBolaoPrice)})
                  </td>
                  <td className="px-3.5 py-2 text-slate-700 dark:text-slate-300">
                    {row.minQuotas} a {row.maxQuotas}
                  </td>
                  <td className="px-3.5 py-2 text-slate-700 dark:text-slate-300">
                    {formatBRL(row.minQuotaPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
          {lottery === 'maismilionaria'
            ? '* Tabela base com 2 trevos. Ao escolher mais trevos (3=3x, 4=6x, 5=10x, 6=15x), o valor é multiplicado automaticamente.'
            : '* Bolões organizados por casas lotéricas podem cobrar tarifa adicional de serviço de até 35% sobre o valor da cota.'}
        </p>
      </div>

      {/* Modal QR Code Pix */}
      {pixModalTarget && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={() => setPixModalTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-2xl dark:border-slate-700 dark:bg-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <QrCode className="h-5 w-5 text-emerald-600" />
                Cobrança Pix
              </h3>
              <button
                type="button"
                onClick={() => setPixModalTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {pixModalTarget.label}
            </p>
            <div className="my-1 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatBRL(pixModalTarget.amount)}
            </div>
            {pixQrDataUrl && (
              <div className="mx-auto my-3 inline-flex rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pixQrDataUrl} alt="QR Code Pix" className="h-44 w-44" />
              </div>
            )}
            <textarea
              readOnly
              rows={3}
              value={pixModalTarget.payload}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            />
            <button
              type="button"
              onClick={() => copyPixCode(pixModalTarget.payload, 'modal')}
              className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold text-white transition ${
                copiedPix === 'modal'
                  ? 'bg-emerald-600'
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {copiedPix === 'modal' ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedPix === 'modal' ? 'Pix Copia e Cola copiado!' : 'Copiar Pix Copia e Cola'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
