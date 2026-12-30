import type {
  BetPriceRule,
  BolaoCheckSummary,
  BudgetStrategy,
  CaixaAlert,
  GameCheckResult,
  GeneratedGame,
  LotterySpec,
  LotteryType,
  PrizeTierBreakdown,
} from './types';

export const SIMPLE_BET_PRICE_2026 = 6.0;
export const MAX_GAMES_PER_BOLAO_RECEIPT = 10;
export const MIN_BOLAO_RECEIPT_PRICE = 18.0;

export const LOTTERY_SPECS: Record<LotteryType, LotterySpec> = {
  megasena: {
    id: 'megasena',
    name: 'Mega-Sena',
    shortName: 'Mega-Sena',
    specialName: 'Mega da Virada',
    specialShortName: 'Virada',
    totalBalls: 60,
    drawnBalls: 6,
    minNumbersPerGame: 6,
    maxNumbersPerGame: 15,
    gridRows: 6,
    gridCols: 10,
    minPrizeHits: 4,
    antiSplitThreshold: 31,
    simpleBetPrice: 6.0,
    minBolaoReceiptPrice: 18.0,
    maxGamesPerReceipt: 10,
    gamesPerSheet: 3,
    expectedAppearancePct: 10.0,
    expectedCycleDraws: 10,
  },
  quina: {
    id: 'quina',
    name: 'Quina',
    shortName: 'Quina',
    specialName: 'Quina de São João',
    specialShortName: 'São João',
    totalBalls: 80,
    drawnBalls: 5,
    minNumbersPerGame: 5,
    maxNumbersPerGame: 15,
    gridRows: 8,
    gridCols: 10,
    minPrizeHits: 2,
    antiSplitThreshold: 31,
    simpleBetPrice: 3.0,
    minBolaoReceiptPrice: 15.0,
    maxGamesPerReceipt: 10,
    gamesPerSheet: 5,
    expectedAppearancePct: 6.25,
    expectedCycleDraws: 16,
  },
  lotofacil: {
    id: 'lotofacil',
    name: 'Lotofácil',
    shortName: 'Lotofácil',
    specialName: 'Lotofácil da Independência',
    specialShortName: 'Independência',
    totalBalls: 25,
    drawnBalls: 15,
    minNumbersPerGame: 15,
    maxNumbersPerGame: 20,
    gridRows: 5,
    gridCols: 5,
    minPrizeHits: 11,
    antiSplitThreshold: 12,
    simpleBetPrice: 3.5,
    minBolaoReceiptPrice: 14.0,
    maxGamesPerReceipt: 10,
    gamesPerSheet: 3,
    expectedAppearancePct: 60.0,
    expectedCycleDraws: 1.67,
  },
  maismilionaria: {
    id: 'maismilionaria',
    name: '+Milionária',
    shortName: '+Milionária',
    specialName: '+Milionária',
    specialShortName: '+Milionária',
    totalBalls: 50,
    drawnBalls: 6,
    minNumbersPerGame: 6,
    maxNumbersPerGame: 12,
    gridRows: 5,
    gridCols: 10,
    minPrizeHits: 2,
    antiSplitThreshold: 31,
    simpleBetPrice: 6.0,
    minBolaoReceiptPrice: 12.0,
    maxGamesPerReceipt: 10,
    gamesPerSheet: 2,
    expectedAppearancePct: 12.0,
    expectedCycleDraws: 8.33,
    trevosTotal: 6,
    trevosDrawn: 2,
    minTrevosPerGame: 2,
    maxTrevosPerGame: 6,
  },
};

export function getLotterySpec(lottery: LotteryType = 'megasena'): LotterySpec {
  return LOTTERY_SPECS[lottery] ?? LOTTERY_SPECS.megasena;
}

/**
 * Coeficiente binomial C(n, r).
 */
export function combinations(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  if (r === 0 || r === n) return 1;
  const k = Math.min(r, n - r);
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - k + i)) / i;
  }
  return Math.round(res);
}

/**
 * Tabela oficial de preços e regras de bolão da Mega-Sena 2026 (6 a 15 dezenas).
 */
export const MEGA_SENA_TABLE_2026: BetPriceRule[] = [
  { dezenas: 6, simpleEquiv: 1, price: 6.0, minBolaoGames: 3, minBolaoPrice: 18.0, minQuotas: 2, maxQuotas: 8, minQuotaPrice: 7.0 },
  { dezenas: 7, simpleEquiv: 7, price: 42.0, minBolaoGames: 1, minBolaoPrice: 42.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 8.0 },
  { dezenas: 8, simpleEquiv: 28, price: 168.0, minBolaoGames: 1, minBolaoPrice: 168.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 8.0 },
  { dezenas: 9, simpleEquiv: 84, price: 504.0, minBolaoGames: 1, minBolaoPrice: 504.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 8.0 },
  { dezenas: 10, simpleEquiv: 210, price: 1260.0, minBolaoGames: 1, minBolaoPrice: 1260.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 12.6 },
  { dezenas: 11, simpleEquiv: 462, price: 2772.0, minBolaoGames: 1, minBolaoPrice: 2772.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 27.72 },
  { dezenas: 12, simpleEquiv: 924, price: 5544.0, minBolaoGames: 1, minBolaoPrice: 5544.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 55.44 },
  { dezenas: 13, simpleEquiv: 1716, price: 10296.0, minBolaoGames: 1, minBolaoPrice: 10296.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 102.96 },
  { dezenas: 14, simpleEquiv: 3003, price: 18018.0, minBolaoGames: 1, minBolaoPrice: 18018.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 180.18 },
  { dezenas: 15, simpleEquiv: 5005, price: 30030.0, minBolaoGames: 1, minBolaoPrice: 30030.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 300.3 },
];

/**
 * Tabela oficial de preços e regras de bolão da Quina 2026 (5 a 15 dezenas).
 */
export const QUINA_TABLE_2026: BetPriceRule[] = [
  { dezenas: 5, simpleEquiv: 1, price: 3.0, minBolaoGames: 5, minBolaoPrice: 15.0, minQuotas: 2, maxQuotas: 7, minQuotaPrice: 4.0 },
  { dezenas: 6, simpleEquiv: 6, price: 18.0, minBolaoGames: 1, minBolaoPrice: 18.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 4.0 },
  { dezenas: 7, simpleEquiv: 21, price: 63.0, minBolaoGames: 1, minBolaoPrice: 63.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 4.0 },
  { dezenas: 8, simpleEquiv: 56, price: 168.0, minBolaoGames: 1, minBolaoPrice: 168.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 4.0 },
  { dezenas: 9, simpleEquiv: 126, price: 378.0, minBolaoGames: 1, minBolaoPrice: 378.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 7.56 },
  { dezenas: 10, simpleEquiv: 252, price: 756.0, minBolaoGames: 1, minBolaoPrice: 756.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 15.12 },
  { dezenas: 11, simpleEquiv: 462, price: 1386.0, minBolaoGames: 1, minBolaoPrice: 1386.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 27.72 },
  { dezenas: 12, simpleEquiv: 792, price: 2376.0, minBolaoGames: 1, minBolaoPrice: 2376.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 47.52 },
  { dezenas: 13, simpleEquiv: 1287, price: 3861.0, minBolaoGames: 1, minBolaoPrice: 3861.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 77.22 },
  { dezenas: 14, simpleEquiv: 2002, price: 6006.0, minBolaoGames: 1, minBolaoPrice: 6006.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 120.12 },
  { dezenas: 15, simpleEquiv: 3003, price: 9009.0, minBolaoGames: 1, minBolaoPrice: 9009.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 180.18 },
];

/**
 * Tabela oficial de preços e regras de bolão da Lotofácil 2026 (15 a 20 dezenas).
 */
export const LOTOFACIL_TABLE_2026: BetPriceRule[] = [
  { dezenas: 15, simpleEquiv: 1, price: 3.5, minBolaoGames: 4, minBolaoPrice: 14.0, minQuotas: 2, maxQuotas: 7, minQuotaPrice: 3.5 },
  { dezenas: 16, simpleEquiv: 16, price: 56.0, minBolaoGames: 1, minBolaoPrice: 56.0, minQuotas: 2, maxQuotas: 30, minQuotaPrice: 3.5 },
  { dezenas: 17, simpleEquiv: 136, price: 476.0, minBolaoGames: 1, minBolaoPrice: 476.0, minQuotas: 2, maxQuotas: 35, minQuotaPrice: 13.6 },
  { dezenas: 18, simpleEquiv: 816, price: 2856.0, minBolaoGames: 1, minBolaoPrice: 2856.0, minQuotas: 2, maxQuotas: 40, minQuotaPrice: 71.4 },
  { dezenas: 19, simpleEquiv: 3876, price: 13566.0, minBolaoGames: 1, minBolaoPrice: 13566.0, minQuotas: 2, maxQuotas: 50, minQuotaPrice: 271.32 },
  { dezenas: 20, simpleEquiv: 15504, price: 54264.0, minBolaoGames: 1, minBolaoPrice: 54264.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 542.64 },
];

/**
 * Tabela oficial de preços da +Milionária (6 a 12 dezenas com base de 2 trevos).
 */
export const MAISMILIONARIA_TABLE_2026: BetPriceRule[] = [
  { dezenas: 6, simpleEquiv: 1, price: 6.0, minBolaoGames: 2, minBolaoPrice: 12.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 6.0 },
  { dezenas: 7, simpleEquiv: 7, price: 42.0, minBolaoGames: 1, minBolaoPrice: 42.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 6.0 },
  { dezenas: 8, simpleEquiv: 28, price: 168.0, minBolaoGames: 1, minBolaoPrice: 168.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 6.0 },
  { dezenas: 9, simpleEquiv: 84, price: 504.0, minBolaoGames: 1, minBolaoPrice: 504.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 6.0 },
  { dezenas: 10, simpleEquiv: 210, price: 1260.0, minBolaoGames: 1, minBolaoPrice: 1260.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 12.6 },
  { dezenas: 11, simpleEquiv: 462, price: 2772.0, minBolaoGames: 1, minBolaoPrice: 2772.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 27.72 },
  { dezenas: 12, simpleEquiv: 924, price: 5544.0, minBolaoGames: 1, minBolaoPrice: 5544.0, minQuotas: 2, maxQuotas: 100, minQuotaPrice: 55.44 },
];

export function getMaisMilionariaPrice(dezenas: number, trevos = 2): number {
  const safeD = Math.max(6, Math.min(12, Math.floor(dezenas)));
  const safeT = Math.max(2, Math.min(6, Math.floor(trevos)));
  return combinations(safeD, 6) * combinations(safeT, 2) * 6.0;
}

export function getPriceTable(lottery: LotteryType = 'megasena'): BetPriceRule[] {
  if (lottery === 'quina') return QUINA_TABLE_2026;
  if (lottery === 'lotofacil') return LOTOFACIL_TABLE_2026;
  if (lottery === 'maismilionaria') return MAISMILIONARIA_TABLE_2026;
  return MEGA_SENA_TABLE_2026;
}

export function getPriceRule(
  dezenas: number,
  lottery: LotteryType = 'megasena',
  trevos = 2
): BetPriceRule {
  const table = getPriceTable(lottery);
  const found = table.find((r) => r.dezenas === dezenas);
  if (lottery === 'maismilionaria') {
    const safeT = Math.max(2, Math.min(6, Math.floor(trevos)));
    const trevoMult = combinations(safeT, 2);
    const equiv = combinations(dezenas, 6) * trevoMult;
    const price = equiv * 6.0;
    const base = found ?? {
      dezenas,
      simpleEquiv: equiv,
      price,
      minBolaoGames: price < 12 ? 2 : 1,
      minBolaoPrice: Math.max(price, 12),
      minQuotas: 2,
      maxQuotas: 100,
      minQuotaPrice: 6.0,
    };
    return {
      ...base,
      simpleEquiv: equiv,
      price,
      minBolaoGames: price < 12 ? Math.ceil(12 / price) : 1,
      minBolaoPrice: Math.max(price, 12),
      minQuotaPrice: Math.max(6.0, Number((price / base.maxQuotas).toFixed(2))),
    };
  }
  if (found) return found;

  const spec = getLotterySpec(lottery);
  const equiv = combinations(dezenas, spec.drawnBalls);
  const price = equiv * spec.simpleBetPrice;
  const maxQuotas = lottery === 'quina' ? 50 : 100;
  return {
    dezenas,
    simpleEquiv: equiv,
    price,
    minBolaoGames:
      price < spec.minBolaoReceiptPrice
        ? Math.ceil(spec.minBolaoReceiptPrice / price)
        : 1,
    minBolaoPrice: Math.max(price, spec.minBolaoReceiptPrice),
    minQuotas: 2,
    maxQuotas,
    minQuotaPrice: Number((price / maxQuotas).toFixed(2)),
  };
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function splitGamesIntoReceipts<T>(
  games: T[],
  maxPerReceipt = MAX_GAMES_PER_BOLAO_RECEIPT
): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < games.length; i += maxPerReceipt) {
    chunks.push(games.slice(i, i + maxPerReceipt));
  }
  return chunks;
}

/**
 * Gera alertas automáticos das regras oficiais do Bolão da Caixa Econômica Federal.
 */
export function validateCaixaBolao(
  gamesCount: number,
  numbersPerGame: number,
  quotasCount: number,
  lottery: LotteryType = 'megasena'
): CaixaAlert[] {
  const alerts: CaixaAlert[] = [];
  const spec = getLotterySpec(lottery);
  const rule = getPriceRule(numbersPerGame, lottery);
  const totalPrice = rule.price * gamesCount;

  if (gamesCount > spec.maxGamesPerReceipt) {
    const receiptsCount = Math.ceil(gamesCount / spec.maxGamesPerReceipt);
    const breakdown: string[] = [];
    let remaining = gamesCount;
    for (let i = 1; i <= receiptsCount; i++) {
      const size = Math.min(spec.maxGamesPerReceipt, remaining);
      breakdown.push(`Bolão ${i} (${size} ${size === 1 ? 'jogo' : 'jogos'})`);
      remaining -= size;
    }

    alerts.push({
      level: 'warning',
      title: `Limite de ${spec.maxGamesPerReceipt} jogos por recibo oficial`,
      message: `A Caixa aceita no máximo ${spec.maxGamesPerReceipt} jogos por recibo de Bolão. Sugerimos dividir na lotérica em ${receiptsCount} recibos: ${breakdown.join(', ')}.`,
    });

    const lastReceiptSize = gamesCount % spec.maxGamesPerReceipt;
    if (
      lastReceiptSize > 0 &&
      numbersPerGame === spec.minNumbersPerGame &&
      lastReceiptSize < rule.minBolaoGames
    ) {
      alerts.push({
        level: 'warning',
        title: `Último recibo com menos de ${rule.minBolaoGames} jogos de ${spec.minNumbersPerGame} dezenas`,
        message: `O último recibo teria ${lastReceiptSize} ${lastReceiptSize === 1 ? 'jogo' : 'jogos'} (${formatBRL(lastReceiptSize * rule.price)}), abaixo do mínimo de ${formatBRL(spec.minBolaoReceiptPrice)} para bolão oficial. Você pode registrá-lo como aposta avulsa ou ajustar a quantidade de jogos.`,
      });
    }
  }

  if (totalPrice < spec.minBolaoReceiptPrice || gamesCount < rule.minBolaoGames) {
    alerts.push({
      level: 'warning',
      title: 'Abaixo do mínimo do Bolão Oficial',
      message: `Para ${numbersPerGame} dezenas na ${spec.name}, o bolão oficial exige pelo menos ${rule.minBolaoGames} jogos (${formatBRL(rule.minBolaoPrice)}).`,
    });
  }

  if (quotasCount > rule.maxQuotas) {
    alerts.push({
      level: 'error',
      title: `Máximo de cotas excedido (${rule.maxQuotas})`,
      message: `Apostas de ${numbersPerGame} dezenas na ${spec.name} permitem de ${rule.minQuotas} até ${rule.maxQuotas} cotas no recibo oficial da Caixa.`,
    });
  } else if (quotasCount < rule.minQuotas && quotasCount >= 1) {
    alerts.push({
      level: 'info',
      title: 'Aposta individual (1 pessoa)',
      message: `O Bolão Oficial exige de ${rule.minQuotas} a ${rule.maxQuotas} cotas. Com 1 cota, registre como volante simples/múltiplo comum.`,
    });
  } else {
    const quotaPrice = totalPrice / quotasCount;
    if (quotaPrice + 0.001 < rule.minQuotaPrice) {
      alerts.push({
        level: 'warning',
        title: 'Valor por cota abaixo do mínimo oficial',
        message: `Com ${quotasCount} cotas, cada cota fica em ${formatBRL(quotaPrice)}, abaixo do mínimo de ${formatBRL(rule.minQuotaPrice)} para ${numbersPerGame} dezenas na ${spec.name}.`,
      });
    }
  }

  alerts.push({
    level: 'info',
    title: 'Regra de padronização por recibo',
    message:
      'Lembre-se: todos os jogos dentro de um mesmo recibo de Bolão oficial precisam ter exatamente a mesma quantidade de dezenas.',
  });

  return alerts;
}

/**
 * Sugere 3 estratégias prontas de orçamento familiar baseadas na tabela 2026 da loteria selecionada.
 */
export function simulateBudgetStrategies(
  rawTotalBudget: number,
  rawParticipants: number,
  lottery: LotteryType = 'megasena'
): BudgetStrategy[] {
  const spec = getLotterySpec(lottery);
  const table = getPriceTable(lottery);
  const minK = spec.minNumbersPerGame;
  const totalBudget = Math.max(0, rawTotalBudget);
  const participants = Math.max(1, Math.floor(rawParticipants));

  // 1) Máxima cobertura: máximo de jogos simples (6 dez. Mega ou 5 dez. Quina)
  const simplePrice = getPriceRule(minK, lottery).price;
  const maxSimpleGames = Math.floor(totalBudget / simplePrice);
  const coverageGames = Math.min(50, maxSimpleGames);
  const coverageCost = coverageGames * simplePrice;
  const coverageReceipts = Math.ceil(coverageGames / spec.maxGamesPerReceipt);

  const strategyCoverage: BudgetStrategy = {
    id: 'max-coverage',
    title: 'Máxima Cobertura',
    subtitle: `Vários jogos independentes de ${minK} dezenas`,
    description: `Espalha o orçamento no maior número possível de bilhetes de ${minK} dezenas na ${spec.name}, maximizando a cobertura de números (perto de ${spec.totalBalls}/${spec.totalBalls}).`,
    items:
      coverageGames > 0
        ? [
            {
              dezenas: minK,
              gamesCount: coverageGames,
              unitPrice: simplePrice,
              subtotal: coverageCost,
              simpleEquivTotal: coverageGames,
            },
          ]
        : [],
    totalCost: coverageCost,
    remainingBudget: Number((totalBudget - coverageCost).toFixed(2)),
    totalSimpleEquiv: coverageGames,
    totalGames: coverageGames,
    primaryNumbersPerGame: minK,
    primaryGamesCount: Math.max(1, coverageGames),
    costPerParticipant: coverageCost / participants,
    highlights: [
      `${coverageGames} jogos de ${minK} dezenas`,
      maxSimpleGames > 50
        ? 'Limitado a 50 jogos para o gerador'
        : `${coverageReceipts} ${coverageReceipts === 1 ? 'recibo' : 'recibos'} na lotérica`,
      'Maior diversidade de combinações distintas',
    ],
  };

  // 2) Equilibrada / Multiplicadora: 1–2 jogos de minK+1 ou minK+2 + restante em jogos simples
  const rulePlus1 = getPriceRule(minK + 1, lottery);
  const rulePlus2 = getPriceRule(minK + 2, lottery);
  const balancedItems: BudgetStrategy['items'] = [];
  let remBalanced = totalBudget;

  if (totalBudget >= rulePlus2.price + 2 * simplePrice) {
    const qty = totalBudget >= rulePlus2.price * 2 + 2 * simplePrice ? 2 : 1;
    balancedItems.push({
      dezenas: minK + 2,
      gamesCount: qty,
      unitPrice: rulePlus2.price,
      subtotal: qty * rulePlus2.price,
      simpleEquivTotal: qty * rulePlus2.simpleEquiv,
    });
    remBalanced -= qty * rulePlus2.price;
  } else if (totalBudget >= rulePlus1.price) {
    const qty = totalBudget >= rulePlus1.price * 2 + simplePrice ? 2 : 1;
    balancedItems.push({
      dezenas: minK + 1,
      gamesCount: qty,
      unitPrice: rulePlus1.price,
      subtotal: qty * rulePlus1.price,
      simpleEquivTotal: qty * rulePlus1.simpleEquiv,
    });
    remBalanced -= qty * rulePlus1.price;
  }

  const extraSimple = Math.min(50, Math.floor(remBalanced / simplePrice));
  if (extraSimple > 0) {
    balancedItems.push({
      dezenas: minK,
      gamesCount: extraSimple,
      unitPrice: simplePrice,
      subtotal: extraSimple * simplePrice,
      simpleEquivTotal: extraSimple,
    });
    remBalanced -= extraSimple * simplePrice;
  }

  const balancedTotal = balancedItems.reduce((acc, item) => acc + item.subtotal, 0);
  const balancedEquiv = balancedItems.reduce((acc, item) => acc + item.simpleEquivTotal, 0);
  const balancedGames = balancedItems.reduce((acc, item) => acc + item.gamesCount, 0);
  const primaryBalanced = balancedItems[0] ?? { dezenas: minK, gamesCount: 1 };

  const strategyBalanced: BudgetStrategy = {
    id: 'balanced-multiplier',
    title: 'Equilibrada / Multiplicadora',
    subtitle: 'Combina aposta múltipla com jogos simples',
    description: `Mistura 1 ou 2 apostas de ${minK + 1} ou ${minK + 2} dezenas (que multiplicam prêmios em cascata caso acertem) com jogos de ${minK} dezenas para manter alta cobertura.`,
    items: balancedItems,
    totalCost: balancedTotal,
    remainingBudget: Number((totalBudget - balancedTotal).toFixed(2)),
    totalSimpleEquiv: balancedEquiv,
    totalGames: balancedGames,
    primaryNumbersPerGame: primaryBalanced.dezenas,
    primaryGamesCount: primaryBalanced.gamesCount,
    costPerParticipant: balancedTotal / participants,
    highlights: [
      `${balancedEquiv} combinações simples equivalentes`,
      balancedItems.length > 1
        ? 'Lembrete: fazer recibos separados para quantidades diferentes'
        : 'Tudo em um único recibo',
      `Potencial multiplicado (${minK + 1} dez. paga ${rulePlus1.simpleEquiv}x apostas eq.)`,
    ],
  };

  // 3) Aposta concentrada: maior jogo único possível dentro do orçamento
  let bestRule = table[0];
  for (const rule of table) {
    if (rule.price <= totalBudget) {
      bestRule = rule;
    }
  }
  const canAffordOne = totalBudget >= bestRule.price;
  const concentratedQty = canAffordOne ? 1 : 0;
  const concentratedCost = concentratedQty * bestRule.price;

  const strategyConcentrated: BudgetStrategy = {
    id: 'concentrated',
    title: 'Aposta Concentrada',
    subtitle: 'Maior volante único dentro do orçamento',
    description:
      'Concentra o orçamento em um único jogo com o máximo possível de dezenas marcadas, simplificando o preenchimento e multiplicando prêmios em cascata.',
    items:
      concentratedQty > 0
        ? [
            {
              dezenas: bestRule.dezenas,
              gamesCount: 1,
              unitPrice: bestRule.price,
              subtotal: concentratedCost,
              simpleEquivTotal: bestRule.simpleEquiv,
            },
          ]
        : [],
    totalCost: concentratedCost,
    remainingBudget: Number((totalBudget - concentratedCost).toFixed(2)),
    totalSimpleEquiv: concentratedQty > 0 ? bestRule.simpleEquiv : 0,
    totalGames: concentratedQty,
    primaryNumbersPerGame: bestRule.dezenas,
    primaryGamesCount: 1,
    costPerParticipant: concentratedCost / participants,
    highlights: [
      canAffordOne
        ? `1 volante de ${bestRule.dezenas} dezenas (${bestRule.simpleEquiv} apostas eq.)`
        : `Orçamento abaixo de ${formatBRL(simplePrice)}`,
      'Apenas 1 jogo para passar a limpo no papel',
      bestRule.dezenas > minK
        ? 'Multiplica prêmios em cascata nas faixas inferiores'
        : `Aposte mais para desbloquear ${minK + 1}+ dezenas`,
    ],
  };

  return [strategyCoverage, strategyBalanced, strategyConcentrated];
}

/**
 * Calcula quantos prêmios de cada faixa uma aposta múltipla de `k` dezenas
 * recebe ao acertar `hits` dezenas sorteadas (e `trevoHits` trevos na +Milionária).
 */
export function calculatePrizeMultipliers(
  k: number,
  hits: number,
  lottery: LotteryType = 'megasena',
  trevosK = 2,
  trevoHits = 0
): PrizeTierBreakdown {
  if (lottery === 'maismilionaria') {
    const numMisses = Math.max(0, k - hits);
    const numComb = (h: number) =>
      hits >= h && numMisses >= 6 - h
        ? combinations(hits, h) * combinations(numMisses, 6 - h)
        : 0;
    const tMisses = Math.max(0, trevosK - trevoHits);
    const trvComb = (tr: number) =>
      trevoHits >= tr && tMisses >= 2 - tr
        ? combinations(trevoHits, tr) * combinations(tMisses, 2 - tr)
        : 0;

    const t2 = trvComb(2);
    const t1 = trvComb(1);
    const t0 = trvComb(0);
    const t1or0 = t1 + t0;

    return {
      senas: 0,
      quinas: 0,
      quadras: 0,
      ternos: 0,
      duques: 0,
      maismilionaria: {
        f1: numComb(6) * t2,
        f2: numComb(6) * t1or0,
        f3: numComb(5) * t2,
        f4: numComb(5) * t1or0,
        f5: numComb(4) * t2,
        f6: numComb(4) * t1or0,
        f7: numComb(3) * t2,
        f8: numComb(3) * t1,
        f9: numComb(2) * t2,
        f10: numComb(2) * t1,
      },
    };
  }

  if (lottery === 'lotofacil') {
    const misses = Math.max(0, k - hits);
    const countFor = (j: number) =>
      hits >= j && misses >= 15 - j
        ? combinations(hits, j) * combinations(misses, 15 - j)
        : 0;
    return {
      senas: 0,
      quinas: 0,
      quadras: 0,
      ternos: 0,
      duques: 0,
      lotofacil: {
        acertos15: countFor(15),
        acertos14: countFor(14),
        acertos13: countFor(13),
        acertos12: countFor(12),
        acertos11: countFor(11),
      },
    };
  }

  if (lottery === 'quina') {
    if (hits < 2) return { senas: 0, quinas: 0, quadras: 0, ternos: 0, duques: 0 };
    const misses = Math.max(0, k - hits);
    return {
      senas: 0,
      quinas: hits === 5 ? 1 : 0,
      quadras: hits >= 4 ? combinations(hits, 4) * combinations(misses, 1) : 0,
      ternos: hits >= 3 ? combinations(hits, 3) * combinations(misses, 2) : 0,
      duques: hits >= 2 ? combinations(hits, 2) * combinations(misses, 3) : 0,
    };
  }

  if (hits < 4) return { senas: 0, quinas: 0, quadras: 0, ternos: 0, duques: 0 };
  const misses = Math.max(0, k - hits);
  return {
    senas: hits === 6 ? 1 : 0,
    quinas: hits >= 5 ? combinations(hits, 5) * combinations(misses, 1) : 0,
    quadras: hits >= 4 ? combinations(hits, 4) * combinations(misses, 2) : 0,
    ternos: 0,
    duques: 0,
  };
}

export function checkBolaoResults(
  games: GeneratedGame[],
  drawnNumbers: number[],
  lottery: LotteryType = 'megasena',
  drawnTrevos: number[] = []
): BolaoCheckSummary {
  const spec = getLotterySpec(lottery);
  const drawnSorted = Array.from(new Set(drawnNumbers))
    .filter((n) => n >= 1 && n <= spec.totalBalls)
    .sort((a, b) => a - b);
  const drawnSet = new Set(drawnSorted);
  const drawnTrevosSorted = Array.from(new Set(drawnTrevos))
    .filter((t) => t >= 1 && t <= 6)
    .sort((a, b) => a - b);
  const drawnTrevosSet = new Set(drawnTrevosSorted);

  let totalSenas = 0;
  let totalQuinas = 0;
  let totalQuadras = 0;
  let totalTernos = 0;
  let totalDuques = 0;
  let totalLoto15 = 0;
  let totalLoto14 = 0;
  let totalLoto13 = 0;
  let totalLoto12 = 0;
  let totalLoto11 = 0;
  const mmTotals = { f1: 0, f2: 0, f3: 0, f4: 0, f5: 0, f6: 0, f7: 0, f8: 0, f9: 0, f10: 0 };
  let winningGamesCount = 0;

  const results: GameCheckResult[] = games.map((game) => {
    const matched = game.dezenas.filter((n) => drawnSet.has(n));
    const hits = matched.length;
    const gameTrevos = game.trevos ?? [];
    const matchedTrevos =
      lottery === 'maismilionaria'
        ? gameTrevos.filter((t) => drawnTrevosSet.has(t))
        : [];
    const trevoHits = matchedTrevos.length;
    const multipliers = calculatePrizeMultipliers(
      game.dezenas.length,
      hits,
      lottery,
      gameTrevos.length || 2,
      trevoHits
    );

    totalSenas += multipliers.senas;
    totalQuinas += multipliers.quinas;
    totalQuadras += multipliers.quadras;
    totalTernos += multipliers.ternos;
    totalDuques += multipliers.duques;
    if (multipliers.lotofacil) {
      totalLoto15 += multipliers.lotofacil.acertos15;
      totalLoto14 += multipliers.lotofacil.acertos14;
      totalLoto13 += multipliers.lotofacil.acertos13;
      totalLoto12 += multipliers.lotofacil.acertos12;
      totalLoto11 += multipliers.lotofacil.acertos11;
    }
    if (multipliers.maismilionaria) {
      mmTotals.f1 += multipliers.maismilionaria.f1;
      mmTotals.f2 += multipliers.maismilionaria.f2;
      mmTotals.f3 += multipliers.maismilionaria.f3;
      mmTotals.f4 += multipliers.maismilionaria.f4;
      mmTotals.f5 += multipliers.maismilionaria.f5;
      mmTotals.f6 += multipliers.maismilionaria.f6;
      mmTotals.f7 += multipliers.maismilionaria.f7;
      mmTotals.f8 += multipliers.maismilionaria.f8;
      mmTotals.f9 += multipliers.maismilionaria.f9;
      mmTotals.f10 += multipliers.maismilionaria.f10;
    }

    let tier: GameCheckResult['tier'] = 'none';
    if (lottery === 'maismilionaria') {
      if (hits === 6 && trevoHits === 2) tier = 'mm1';
      else if (hits === 6) tier = 'mm2';
      else if (hits === 5 && trevoHits === 2) tier = 'mm3';
      else if (hits === 5) tier = 'mm4';
      else if (hits === 4 && trevoHits === 2) tier = 'mm5';
      else if (hits === 4) tier = 'mm6';
      else if (hits === 3 && trevoHits === 2) tier = 'mm7';
      else if (hits === 3 && trevoHits === 1) tier = 'mm8';
      else if (hits === 2 && trevoHits === 2) tier = 'mm9';
      else if (hits === 2 && trevoHits === 1) tier = 'mm10';
    } else if (lottery === 'lotofacil') {
      if (hits === 15) tier = 'loto15';
      else if (hits === 14) tier = 'loto14';
      else if (hits === 13) tier = 'loto13';
      else if (hits === 12) tier = 'loto12';
      else if (hits === 11) tier = 'loto11';
    } else if (lottery === 'quina') {
      if (hits === 5) tier = 'quina';
      else if (hits === 4) tier = 'quadra';
      else if (hits === 3) tier = 'terno';
      else if (hits === 2) tier = 'duque';
    } else {
      if (hits === 6) tier = 'sena';
      else if (hits === 5) tier = 'quina';
      else if (hits === 4) tier = 'quadra';
    }

    if (tier !== 'none') winningGamesCount += 1;

    return {
      gameId: game.id,
      gameIndex: game.index,
      dezenas: game.dezenas,
      ...(lottery === 'maismilionaria'
        ? { trevos: gameTrevos, matchedTrevos, trevoHits }
        : {}),
      matched,
      hits,
      tier,
      multipliers,
    };
  });

  return {
    drawnNumbers: drawnSorted,
    ...(lottery === 'maismilionaria' ? { drawnTrevos: drawnTrevosSorted } : {}),
    results,
    totalSenas,
    totalQuinas,
    totalQuadras,
    totalTernos,
    totalDuques,
    totalLoto15,
    totalLoto14,
    totalLoto13,
    totalLoto12,
    totalLoto11,
    ...(lottery === 'maismilionaria' ? { maismilionariaTotals: mmTotals } : {}),
    winningGamesCount,
  };
}
