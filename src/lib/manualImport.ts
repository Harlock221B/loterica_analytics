import { getLotterySpec, getPriceRule } from './bolaoRules';
import { computeGameAffinityScore } from './probability';
import type {
  GeneratedBolao,
  GeneratedGame,
  HistoricalStats,
  LotteryType,
  WeightMode,
} from './types';

export interface ParsedManualGamesResult {
  validGames: number[][];
  validTrevos?: number[][];
  errors: string[];
  detectedK: number | null;
}

function countMaxConsecutiveLocal(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  let maxRun = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) {
      current += 1;
      if (current > maxRun) maxRun = current;
    } else {
      current = 1;
    }
  }
  return maxRun;
}

function countMaxRowLocal(numbers: number[], gridRows: number, gridCols: number): number {
  const counts = new Array<number>(Math.max(1, gridRows)).fill(0);
  for (const n of numbers) {
    const r = Math.floor((n - 1) / gridCols);
    if (r >= 0 && r < counts.length) counts[r] += 1;
  }
  return Math.max(0, ...counts);
}

function countOverlapLocal(a: number[], b: number[]): number {
  let i = 0;
  let j = 0;
  let count = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      count += 1;
      i += 1;
      j += 1;
    } else if (a[i] < b[j]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return count;
}

/**
 * Faz o parse resiliente de jogos colados manualmente (WhatsApp, bloco de notas, etc.).
 * Ignora prefixos como "Jogo 01:", "#1:", "1) " e aceita separadores variados.
 */
export function parseManualGamesText(
  rawText: string,
  lottery: LotteryType
): ParsedManualGamesResult {
  const spec = getLotterySpec(lottery);
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const validGames: number[][] = [];
  const validTrevos: number[][] = [];
  const errors: string[] = [];

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    // Separa trevos opcionais na +Milionária (ex.: "04 12 23 35 42 49 + T: 1 5" ou "| 1 5")
    let mainPart = line;
    let parsedLineTrevos: number[] = [];
    if (lottery === 'maismilionaria') {
      const tSplit = line.split(/(?:\+\s*(?:t(?:revos?)?\s*[:\-]?)?|\|\s*(?:t(?:revos?)?\s*[:\-]?)?)/i);
      if (tSplit.length >= 2) {
        mainPart = tSplit[0];
        const tNums = tSplit
          .slice(1)
          .join(' ')
          .split(/[\s,;.\-·/]+/)
          .map((t) => Number.parseInt(t.trim(), 10))
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= 6);
        parsedLineTrevos = Array.from(new Set(tNums)).slice(0, 6).sort((a, b) => a - b);
      }
      if (parsedLineTrevos.length < 2) {
        parsedLineTrevos = [1, 2];
      }
    }

    // Remove prefixos comuns como "Jogo 01:", "*Jogo 02:*", "#3 -", "1)"
    const stripped = mainPart
      .replace(/^\*?\s*(?:jogo|aposta|bilhete|j)\s*#?\d+\s*[:\-)*.]+\s*/i, '')
      .replace(/^\*?\s*#\d+\s*[:\-).]*\s*/, '')
      .replace(/^\*?\s*\d+\s*[:)]\s*/, '')
      .replace(/\*/g, '')
      .trim();

    if (!stripped) return;

    const tokens = stripped
      .split(/[\s,;.\-·|/]+/)
      .map((t) => t.trim())
      .filter((t) => /^\d+$/.test(t));

    if (tokens.length === 0) {
      errors.push(`Linha ${lineNum}: nenhum número encontrado ("${line.slice(0, 32)}").`);
      return;
    }

    const nums = tokens.map((t) => Number.parseInt(t, 10));
    const outOfBounds = nums.filter((n) => n < 1 || n > spec.totalBalls);
    if (outOfBounds.length > 0) {
      errors.push(
        `Linha ${lineNum}: dezenas fora de 01–${spec.totalBalls} (${outOfBounds.join(', ')}).`
      );
      return;
    }

    const unique = Array.from(new Set(nums)).sort((a, b) => a - b);
    if (unique.length !== nums.length) {
      errors.push(
        `Linha ${lineNum}: havia dezenas duplicadas (removidas automaticamente).`
      );
    }

    if (
      unique.length < spec.minNumbersPerGame ||
      unique.length > spec.maxNumbersPerGame
    ) {
      errors.push(
        `Linha ${lineNum}: ${unique.length} dezenas inválidas na ${spec.name} (aceito de ${spec.minNumbersPerGame} a ${spec.maxNumbersPerGame}).`
      );
      return;
    }

    validGames.push(unique);
    if (lottery === 'maismilionaria') {
      validTrevos.push(parsedLineTrevos);
    }
  });

  // Detecta tamanho mais comum
  let detectedK: number | null = null;
  if (validGames.length > 0) {
    const freq = new Map<number, number>();
    for (const g of validGames) {
      freq.set(g.length, (freq.get(g.length) ?? 0) + 1);
    }
    let bestCount = 0;
    for (const [k, c] of freq.entries()) {
      if (c > bestCount) {
        bestCount = c;
        detectedK = k;
      }
    }
  }

  return {
    validGames,
    ...(lottery === 'maismilionaria' ? { validTrevos } : {}),
    errors,
    detectedK,
  };
}

export interface BuildBolaoFromListsInput {
  id?: string;
  lottery: LotteryType;
  name: string;
  gamesDezenas: number[][];
  gamesTrevos?: number[][];
  trevosPerGame?: number;
  quotasCount?: number;
  viradaMode?: boolean;
  stats?: HistoricalStats;
  sourceLabel?: string;
  weightMode?: WeightMode;
  createdAt?: string;
}

/**
 * Constrói um `GeneratedBolao` completo (métricas, heatmap, cobertura, custo e afinidade)
 * a partir de uma lista bruta de jogos — usado por importação manual, fechamentos e links compartilhados.
 */
export function buildBolaoFromGameLists(
  input: BuildBolaoFromListsInput
): GeneratedBolao {
  const spec = getLotterySpec(input.lottery);
  const gamesCleaned = input.gamesDezenas
    .map((g) =>
      Array.from(new Set(g))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls)
        .sort((a, b) => a - b)
    )
    .filter((g) => g.length >= spec.minNumbersPerGame && g.length <= spec.maxNumbersPerGame);

  if (gamesCleaned.length === 0) {
    throw new Error(`Nenhum jogo válido encontrado para a ${spec.name}.`);
  }

  // Usa o tamanho do primeiro jogo como referência de preço do bolão (e soma real se houver tamanhos mistos)
  const kCounts = new Map<number, number>();
  for (const g of gamesCleaned) {
    kCounts.set(g.length, (kCounts.get(g.length) ?? 0) + 1);
  }
  const primaryK = Array.from(kCounts.entries()).sort((a, b) => b[1] - a[1])[0][0];
  const hasMixedSizes = kCounts.size > 1;

  const heatmap = new Array<number>(spec.totalBalls).fill(0);
  let totalCost = 0;

  const games: GeneratedGame[] = gamesCleaned.map((dezenas, idx) => {
    let sum = 0;
    let evens = 0;
    let aboveThreshold = 0;
    for (const n of dezenas) {
      sum += n;
      if (n % 2 === 0) evens += 1;
      if (n > spec.antiSplitThreshold) aboveThreshold += 1;
      heatmap[n - 1] += 1;
    }
    const gameTrevos =
      input.lottery === 'maismilionaria'
        ? Array.from(
            new Set(
              (input.gamesTrevos?.[idx] ?? [1, 2]).filter((t) => t >= 1 && t <= 6)
            )
          ).sort((a, b) => a - b)
        : undefined;
    totalCost += getPriceRule(
      dezenas.length,
      input.lottery,
      gameTrevos ? Math.max(2, gameTrevos.length) : input.trevosPerGame ?? 2
    ).price;

    const affinityScorePct = input.stats
      ? computeGameAffinityScore(dezenas, input.stats, Boolean(input.viradaMode))
      : undefined;

    return {
      id: `game-${idx + 1}-${dezenas.join('-')}`,
      index: idx + 1,
      dezenas,
      ...(gameTrevos ? { trevos: gameTrevos.length >= 2 ? gameTrevos : [1, 2] } : {}),
      sum,
      evens,
      odds: dezenas.length - evens,
      above31: aboveThreshold,
      maxRowCount: countMaxRowLocal(dezenas, spec.gridRows, spec.gridCols),
      maxConsecutive: countMaxConsecutiveLocal(dezenas),
      maxOverlapWithOthers: 0,
      relaxedOverlapUsed: Math.max(1, dezenas.length - 1),
      usedFallbackRelaxation: false,
      affinityScorePct,
    };
  });

  let maxOverlapAchieved = 0;
  for (let i = 0; i < games.length; i++) {
    for (let j = i + 1; j < games.length; j++) {
      const ov = countOverlapLocal(games[i].dezenas, games[j].dezenas);
      if (ov > games[i].maxOverlapWithOthers) games[i].maxOverlapWithOthers = ov;
      if (ov > games[j].maxOverlapWithOthers) games[j].maxOverlapWithOthers = ov;
      if (ov > maxOverlapAchieved) maxOverlapAchieved = ov;
    }
  }

  const coverageCount = heatmap.filter((c) => c > 0).length;
  const priceRule = getPriceRule(primaryK, input.lottery);
  const quotasCount = Math.max(
    1,
    Math.min(100, input.quotasCount ?? Math.min(priceRule.maxQuotas, 6))
  );
  const costPerQuota = totalCost / quotasCount;

  const relaxationNotes: string[] = [];
  if (hasMixedSizes) {
    relaxationNotes.push(
      'Este bolão contém jogos com quantidades diferentes de dezenas. Na lotérica, registre em recibos separados por quantidade.'
    );
  }

  return {
    id: input.id ?? `bolao-${input.lottery}-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name: input.name.trim() || `Bolão ${spec.name} (${games.length}x ${primaryK} dez.)`,
    createdAt: input.createdAt ?? new Date().toISOString(),
    config: {
      lottery: input.lottery,
      name: input.name.trim() || undefined,
      gamesCount: games.length,
      numbersPerGame: primaryK,
      ...(input.lottery === 'maismilionaria'
        ? { trevosPerGame: input.trevosPerGame ?? games[0]?.trevos?.length ?? 2 }
        : {}),
      weightMode: input.weightMode ?? 'equilibrado',
      viradaMode: Boolean(input.viradaMode),
      fixedNumbers: [],
      excludedNumbers: [],
      filters: {
        blockHistorical: false,
        sumRange: false,
        evenOddBalance: false,
        noThreeConsecutive: false,
        maxPerRow: false,
        antiPrizeSplit: false,
        maxOverlap: false,
      },
      quotasCount,
    },
    games,
    coverageCount,
    heatmap,
    totalCost,
    quotasCount,
    costPerQuota,
    maxOverlapAllowedBase: Math.max(1, primaryK - 1),
    maxOverlapAchieved,
    relaxationNotes,
    statsSourceLabel: input.sourceLabel ?? 'Importação manual / compartilhada',
  };
}
