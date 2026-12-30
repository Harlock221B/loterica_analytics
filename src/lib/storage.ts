import { formatBRL, getLotterySpec, splitGamesIntoReceipts } from './bolaoRules';
import { generatePixPayload } from './pix';
import type { GeneratedBolao, Participant, PixConfig } from './types';

export const STORAGE_KEYS = {
  theme: 'megabolao_v3_theme',
  selectedLottery: 'megabolao_v2_selected_lottery',
  specialMode: 'megabolao_v2_special_mode',
  savedBoloes: 'megabolao_v1_saved_boloes',
  activeBolaoId: 'megabolao_v1_active_bolao_id',
  checkedGames: 'megabolao_v1_checked_games', // Record<bolaoId, string[]>
  participants: 'megabolao_v1_participants', // legado (migrado automaticamente)
  participantsByBolao: 'megabolao_v2_participants_by_bolao', // Record<bolaoId, Participant[]>
  pixConfig: 'megabolao_v2_pix_config',
  budgetConfig: 'megabolao_v1_budget',
  hideBeginnerGuide: 'megabolao_v3_hide_guide',
} as const;

export interface BudgetConfig {
  mode: 'per-person' | 'total';
  participantsCount: number;
  amountPerPerson: number;
  totalBudget: number;
}

export const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  mode: 'per-person',
  participantsCount: 6,
  amountPerPerson: 30,
  totalBudget: 180,
};

export function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded ou modo privado estrito
  }
}

export function formatPad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatWhatsAppShareText(
  bolao: GeneratedBolao,
  participants: Participant[],
  pixConfig?: PixConfig
): string {
  const spec = getLotterySpec(bolao.config.lottery ?? 'megasena');
  const lines: string[] = [];
  const receipts = splitGamesIntoReceipts(bolao.games, spec.maxGamesPerReceipt);

  lines.push(`🍀 *${bolao.name}* (${spec.name}) 🍀`);
  lines.push(`📅 Gerado em: ${new Date(bolao.createdAt).toLocaleDateString('pt-BR')}`);
  lines.push(
    `🎯 ${bolao.games.length} ${bolao.games.length === 1 ? 'jogo' : 'jogos'} de ${bolao.config.numbersPerGame} dezenas | Cobertura: ${bolao.coverageCount}/${spec.totalBalls}`
  );
  lines.push(
    `💰 Total: *${formatBRL(bolao.totalCost)}* | ${bolao.quotasCount} cotas de *${formatBRL(bolao.costPerQuota)}*`
  );
  lines.push('');
  lines.push('📋 *JOGOS DO BOLÃO*');

  receipts.forEach((group, rIdx) => {
    if (receipts.length > 1) {
      lines.push(`\n_Recibo / Bolão ${rIdx + 1} (${group.length} jogos):_`);
    }
    group.forEach((game) => {
      const nums = game.dezenas.map(formatPad2).join(' - ');
      const trevosSuffix =
        game.trevos && game.trevos.length > 0
          ? ` | 🍀 Trevos: ${game.trevos.map(formatPad2).join(' - ')}`
          : '';
      lines.push(`*Jogo ${formatPad2(game.index)}:* ${nums}${trevosSuffix}`);
    });
  });

  if (participants.length > 0) {
    const totalQuotasAssigned = participants.reduce((acc, p) => acc + p.quotas, 0);
    const paidCount = participants.filter((p) => p.paid).length;
    lines.push('');
    lines.push(
      `👨‍👩‍👧‍👦 *PARTICIPANTES (${paidCount}/${participants.length} pagos | ${totalQuotasAssigned} cotas)*`
    );
    participants.forEach((p) => {
      const status = p.paid ? '✅ Pago' : '⏳ Pendente';
      const method =
        p.paymentMethod === 'pix'
          ? 'Pix'
          : p.paymentMethod === 'dinheiro'
          ? 'Dinheiro'
          : 'Outro';
      lines.push(
        `• ${p.name} — ${p.quotas} ${p.quotas === 1 ? 'cota' : 'cotas'} (${status}${p.paid ? ` - ${method}` : ''})`
      );
    });
  }

  if (pixConfig && pixConfig.key.trim()) {
    const payload = generatePixPayload({
      key: pixConfig.key,
      merchantName: pixConfig.beneficiary || 'ORGANIZADOR BOLAO',
      merchantCity: pixConfig.city || 'SAO PAULO',
      amount: bolao.costPerQuota,
      txid: bolao.id.replace(/[^a-zA-Z0-9]/g, '').slice(-15) || 'MEGABOLAO',
    });
    lines.push('');
    lines.push('💸 *PAGAMENTO VIA PIX (1 COTA)*');
    lines.push(`• Chave Pix: ${pixConfig.key.trim()}`);
    if (pixConfig.beneficiary.trim()) {
      lines.push(`• Favorecido: ${pixConfig.beneficiary.trim()}`);
    }
    lines.push(`• Valor por cota: *${formatBRL(bolao.costPerQuota)}*`);
    if (payload) {
      lines.push('• Pix Copia e Cola:');
      lines.push(payload);
    }
  }

  lines.push('');
  lines.push('✨ _Organizado com MegaBolão Analytics_');
  return lines.join('\n');
}
