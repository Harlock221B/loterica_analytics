import { checkBolaoResults, getLotterySpec } from './bolaoRules';
import {
  generateSuggestedSequences,
  type SequenceStrategyId,
  type SuggestedSequenceCard,
} from './sequenceAnalyzer';
import type {
  BolaoCheckSummary,
  GameCheckResult,
  GeneratedBolao,
  GeneratedGame,
  HistoricalStats,
  LotteryType,
  MaisMilionariaTotals,
  MegaSenaDraw,
} from './types';

export interface DrawnNumberCoverageItem {
  numero: number;
  gamesCount: number;
  pctOfGames: number;
}

export interface BolaoComparisonEntry {
  bolao: GeneratedBolao;
  summary: BolaoCheckSummary;
  bestHits: number;
  winningCount: number;
}

export interface FlatComparedGame {
  bolaoId: string;
  bolaoName: string;
  result: GameCheckResult;
}

export interface MultiBolaoComparisonReport {
  totalBoloes: number;
  totalGames: number;
  totalWinningGames: number;
  bestHits: number;
  bestGame: FlatComparedGame | null;
  drawnNumberCoverage: DrawnNumberCoverageItem[];
  drawnTrevoCoverage: DrawnNumberCoverageItem[];
  perBolao: BolaoComparisonEntry[];
  allGames: FlatComparedGame[];
  totals: {
    totalSenas: number;
    totalQuinas: number;
    totalQuadras: number;
    totalTernos: number;
    totalDuques: number;
    totalLoto15: number;
    totalLoto14: number;
    totalLoto13: number;
    totalLoto12: number;
    totalLoto11: number;
    maismilionariaTotals: MaisMilionariaTotals;
  };
}

export interface StrategyComparisonStat {
  strategyId: SequenceStrategyId;
  title: string;
  bestHits: number;
  avgHits: number;
  winningCount: number;
}

export interface SystemSuggestionsComparisonReport {
  items: Array<{
    card: SuggestedSequenceCard;
    check: GameCheckResult;
  }>;
  bestHits: number;
  winningCount: number;
  strategyStats: StrategyComparisonStat[];
}

function emptyMaisMilionariaTotals(): MaisMilionariaTotals {
  return { f1: 0, f2: 0, f3: 0, f4: 0, f5: 0, f6: 0, f7: 0, f8: 0, f9: 0, f10: 0 };
}

/**
 * Compara um resultado sorteado contra todos os bolões salvos do usuário na loteria atual.
 */
export function compareResultAcrossBoloes(
  boloes: GeneratedBolao[],
  drawnNumbers: number[],
  lottery: LotteryType,
  drawnTrevos: number[] = []
): MultiBolaoComparisonReport {
  const spec = getLotterySpec(lottery);
  const drawnSorted = Array.from(
    new Set(
      drawnNumbers.filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls)
    )
  ).sort((a, b) => a - b);

  const drawnTrevosSorted =
    lottery === 'maismilionaria'
      ? Array.from(
          new Set(
            drawnTrevos.filter((t) => Number.isInteger(t) && t >= 1 && t <= 6)
          )
        ).sort((a, b) => a - b)
      : [];

  const totals = {
    totalSenas: 0,
    totalQuinas: 0,
    totalQuadras: 0,
    totalTernos: 0,
    totalDuques: 0,
    totalLoto15: 0,
    totalLoto14: 0,
    totalLoto13: 0,
    totalLoto12: 0,
    totalLoto11: 0,
    maismilionariaTotals: emptyMaisMilionariaTotals(),
  };

  const perBolao: BolaoComparisonEntry[] = [];
  const allGames: FlatComparedGame[] = [];
  const numberHitsCount = new Map<number, number>();
  const trevoHitsCount = new Map<number, number>();

  for (const n of drawnSorted) numberHitsCount.set(n, 0);
  for (const t of drawnTrevosSorted) trevoHitsCount.set(t, 0);

  let totalGames = 0;
  let totalWinningGames = 0;
  let bestHits = -1;
  let bestGame: FlatComparedGame | null = null;

  for (const bolao of boloes) {
    const summary = checkBolaoResults(bolao.games, drawnSorted, lottery, drawnTrevosSorted);
    totals.totalSenas += summary.totalSenas;
    totals.totalQuinas += summary.totalQuinas;
    totals.totalQuadras += summary.totalQuadras;
    totals.totalTernos += summary.totalTernos;
    totals.totalDuques += summary.totalDuques;
    totals.totalLoto15 += summary.totalLoto15 ?? 0;
    totals.totalLoto14 += summary.totalLoto14 ?? 0;
    totals.totalLoto13 += summary.totalLoto13 ?? 0;
    totals.totalLoto12 += summary.totalLoto12 ?? 0;
    totals.totalLoto11 += summary.totalLoto11 ?? 0;

    if (summary.maismilionariaTotals) {
      const m = summary.maismilionariaTotals;
      totals.maismilionariaTotals.f1 += m.f1;
      totals.maismilionariaTotals.f2 += m.f2;
      totals.maismilionariaTotals.f3 += m.f3;
      totals.maismilionariaTotals.f4 += m.f4;
      totals.maismilionariaTotals.f5 += m.f5;
      totals.maismilionariaTotals.f6 += m.f6;
      totals.maismilionariaTotals.f7 += m.f7;
      totals.maismilionariaTotals.f8 += m.f8;
      totals.maismilionariaTotals.f9 += m.f9;
      totals.maismilionariaTotals.f10 += m.f10;
    }

    let bolaoBestHits = 0;
    for (const res of summary.results) {
      totalGames += 1;
      if (res.hits > bolaoBestHits) bolaoBestHits = res.hits;

      for (const hitNum of res.matched) {
        numberHitsCount.set(hitNum, (numberHitsCount.get(hitNum) ?? 0) + 1);
      }
      if (lottery === 'maismilionaria' && res.matchedTrevos) {
        for (const hitT of res.matchedTrevos) {
          trevoHitsCount.set(hitT, (trevoHitsCount.get(hitT) ?? 0) + 1);
        }
      }

      const flat: FlatComparedGame = {
        bolaoId: bolao.id,
        bolaoName: bolao.name,
        result: res,
      };
      allGames.push(flat);

      const isBetter =
        res.hits > bestHits ||
        (res.hits === bestHits &&
          (res.trevoHits ?? 0) > (bestGame?.result.trevoHits ?? -1));
      if (isBetter) {
        bestHits = res.hits;
        bestGame = flat;
      }
    }

    totalWinningGames += summary.winningGamesCount;
    perBolao.push({
      bolao,
      summary,
      bestHits: bolaoBestHits,
      winningCount: summary.winningGamesCount,
    });
  }

  perBolao.sort(
    (a, b) =>
      b.winningCount - a.winningCount ||
      b.bestHits - a.bestHits ||
      b.bolao.games.length - a.bolao.games.length
  );

  const safeDenom = Math.max(1, totalGames);
  const drawnNumberCoverage: DrawnNumberCoverageItem[] = drawnSorted.map((numero) => {
    const gamesCount = numberHitsCount.get(numero) ?? 0;
    return {
      numero,
      gamesCount,
      pctOfGames: Number(((gamesCount / safeDenom) * 100).toFixed(1)),
    };
  });

  const drawnTrevoCoverage: DrawnNumberCoverageItem[] = drawnTrevosSorted.map((numero) => {
    const gamesCount = trevoHitsCount.get(numero) ?? 0;
    return {
      numero,
      gamesCount,
      pctOfGames: Number(((gamesCount / safeDenom) * 100).toFixed(1)),
    };
  });

  return {
    totalBoloes: boloes.length,
    totalGames,
    totalWinningGames,
    bestHits: bestHits < 0 ? 0 : bestHits,
    bestGame,
    drawnNumberCoverage,
    drawnTrevoCoverage,
    perBolao,
    allGames,
    totals,
  };
}

/**
 * Compara um resultado sorteado contra os palpites prontos gerados pelas 4 estratégias do sistema.
 */
export function compareResultWithSystemSuggestions(
  stats: HistoricalStats,
  allDraws: MegaSenaDraw[],
  drawnNumbers: number[],
  lottery: LotteryType,
  drawnTrevos: number[] = [],
  options?: { k?: number; specialMode?: boolean; seed?: number }
): SystemSuggestionsComparisonReport {
  const spec = getLotterySpec(lottery);
  const k = options?.k ?? spec.minNumbersPerGame;
  const cards = generateSuggestedSequences(stats, allDraws, {
    k,
    specialMode: options?.specialMode ?? false,
    countPerStrategy: 2,
    seed: options?.seed ?? 2026,
  });

  const pseudoGames: GeneratedGame[] = cards.map((card, idx) => ({
    id: card.id,
    index: idx + 1,
    dezenas: card.analysis.dezenas,
    ...(lottery === 'maismilionaria' && card.analysis.trevos
      ? { trevos: card.analysis.trevos }
      : {}),
    sum: card.analysis.metrics.sum,
    evens: card.analysis.metrics.evens,
    odds: card.analysis.metrics.odds,
    above31: card.analysis.metrics.aboveThreshold,
    maxRowCount: card.analysis.metrics.maxRowCount,
    maxConsecutive: card.analysis.metrics.maxConsecutive,
    maxOverlapWithOthers: 0,
    relaxedOverlapUsed: 0,
    usedFallbackRelaxation: false,
    affinityScorePct: card.analysis.affinityScorePct,
  }));

  const summary = checkBolaoResults(pseudoGames, drawnNumbers, lottery, drawnTrevos);

  const items = cards.map((card, idx) => ({
    card,
    check: summary.results[idx],
  }));

  let bestHits = 0;
  for (const item of items) {
    if (item.check.hits > bestHits) bestHits = item.check.hits;
  }

  const byStrategy = new Map<
    SequenceStrategyId,
    { title: string; hitsList: number[]; winningCount: number }
  >();

  for (const item of items) {
    const sid = item.card.strategyId;
    const existing = byStrategy.get(sid) ?? {
      title: item.card.strategyTitle,
      hitsList: [],
      winningCount: 0,
    };
    existing.hitsList.push(item.check.hits);
    if (item.check.tier !== 'none') existing.winningCount += 1;
    byStrategy.set(sid, existing);
  }

  const strategyStats: StrategyComparisonStat[] = Array.from(byStrategy.entries()).map(
    ([strategyId, data]) => {
      const sBest = data.hitsList.length > 0 ? Math.max(...data.hitsList) : 0;
      const sAvg =
        data.hitsList.length > 0
          ? Number(
              (
                data.hitsList.reduce((acc, v) => acc + v, 0) / data.hitsList.length
              ).toFixed(2)
            )
          : 0;
      return {
        strategyId,
        title: data.title,
        bestHits: sBest,
        avgHits: sAvg,
        winningCount: data.winningCount,
      };
    }
  );

  strategyStats.sort(
    (a, b) =>
      b.winningCount - a.winningCount ||
      b.bestHits - a.bestHits ||
      b.avgHits - a.avgHits
  );

  return {
    items,
    bestHits,
    winningCount: summary.winningGamesCount,
    strategyStats,
  };
}
