import { combinations, getLotterySpec, getPriceRule } from './bolaoRules';
import {
  combinationKey,
  combinationToMask,
  computeWeights,
  countMaxConsecutive,
  countMaxRow,
  getEvenOddBounds,
  getMaxAllowedConsecutive,
  getMaxPerRow,
  getMinAbove31,
  getSumBounds,
  weightedSampleWithoutReplacement,
} from './generator';
import {
  calculateSingleGameHitProbabilities,
  formatOddsOneIn,
  numbersToBitTriple,
  popcount32,
} from './probability';
import type {
  HistoricalStats,
  LotteryType,
  MegaSenaDraw,
  PairAffinityMetric,
} from './types';

export type SequenceStrategyId = 'elite' | 'cycle' | 'momentum' | 'antisplit';

export interface SequenceCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  actual: string;
  ideal: string;
  tip: string;
}

export interface AnalyzedNumberDetail {
  dezena: number;
  appearanceRatePct: number;
  recentRatePct: number;
  deltaMomentumPct: number;
  delay: number;
  cyclePressurePct: number;
  missingInCycle: boolean;
  repeatedFromLatest: boolean;
  probabilityScorePct: number;
  avgSynergyWithChosen: number;
  tags: string[];
}

export interface TierOddsRow {
  hits: number;
  label: string;
  exactPct: number;
  cumulativePct: number;
  oddsLabel: string;
  historicalCount: number;
  historicalPct: number;
  isOfficialPrize: boolean;
}

export interface SequenceAnalysisReport {
  lottery: LotteryType;
  dezenas: number[];
  trevos?: number[];
  k: number;
  betPrice: number;
  simpleEquiv: number;
  affinityScorePct: number;
  ratingLabel: 'Excelente' | 'Forte' | 'Equilibrado' | 'Arriscado' | 'Fora do Padrão';
  subScores: { numbersPct: number; pairsPct: number; patternPct: number };
  officialPrizePct: number;
  officialPrizeOdds: string;
  mainPrizePct: number;
  mainPrizeOdds: string;
  tierRows: TierOddsRow[];
  alreadyDrawnExact: boolean;
  exactMatchConcurso: number | null;
  bestHistoricalDraw: {
    hits: number;
    concurso: number;
    data: string;
    matched: number[];
  } | null;
  recent100PrizeHits: number;
  totalDrawsEvaluated: number;
  checks: SequenceCheckItem[];
  passedChecks: number;
  totalChecks: number;
  perNumber: AnalyzedNumberDetail[];
  strongestPairs: PairAffinityMetric[];
  metrics: {
    sum: number;
    evens: number;
    odds: number;
    maxConsecutive: number;
    maxRowCount: number;
    quadrantsOccupied: number;
    primesCount: number;
    frameCount: number;
    coreCount: number;
    fibonacciCount: number;
    aboveThreshold: number;
    repeatsFromLatest: number;
  };
}

export interface SequenceOptimizationSuggestion {
  improved: boolean;
  originalScore: number;
  optimizedScore: number;
  swappedOut: number[];
  swappedIn: number[];
  optimizedDezenas: number[];
  reason: string;
  optimizedAnalysis: SequenceAnalysisReport;
}

export interface SuggestedSequenceCard {
  id: string;
  strategyId: SequenceStrategyId;
  strategyTitle: string;
  strategySubtitle: string;
  rationale: string;
  analysis: SequenceAnalysisReport;
}

const PRIMES_SET = new Set<number>([
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79,
]);
const FIBONACCI_SET = new Set<number>([1, 2, 3, 5, 8, 13, 21, 34, 55]);

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getTierLabel(lottery: LotteryType, hits: number): string {
  if (lottery === 'lotofacil') return `${hits} acertos`;
  if (lottery === 'quina') {
    if (hits === 5) return 'Quina (5)';
    if (hits === 4) return 'Quadra (4)';
    if (hits === 3) return 'Terno (3)';
    if (hits === 2) return 'Duque (2)';
    return `${hits} acertos`;
  }
  if (hits === 6) return 'Sena (6)';
  if (hits === 5) return 'Quina (5)';
  if (hits === 4) return 'Quadra (4)';
  if (hits === 3) return 'Terno (3)';
  if (hits === 2) return 'Duque (2)';
  return `${hits} acertos`;
}

function getRatingLabel(
  score: number
): SequenceAnalysisReport['ratingLabel'] {
  if (score >= 86) return 'Excelente';
  if (score >= 76) return 'Forte';
  if (score >= 65) return 'Equilibrado';
  if (score >= 55) return 'Arriscado';
  return 'Fora do Padrão';
}

function computeDetailedSubScores(
  dezenas: number[],
  stats: HistoricalStats,
  specialMode: boolean
) {
  const k = dezenas.length;
  const spec = getLotterySpec(stats.lottery ?? 'megasena');
  const N = spec.totalBalls;

  let sumNumScore = 0;
  for (let i = 0; i < k; i++) {
    const metric = stats.numbers[dezenas[i] - 1];
    if (metric) {
      let base = metric.probabilityScorePct / 100;
      if (specialMode && stats.viradaDrawsCount > 0 && metric.viradaFreq > 0) {
        base = Math.min(0.999, base + 0.03 * Math.min(1, metric.viradaFreq / 4));
      }
      sumNumScore += base;
    } else {
      sumNumScore += 0.5;
    }
  }
  const numberFactor = k > 0 ? Math.max(0, Math.min(1, sumNumScore / k)) : 0;

  let pairFactor = 0.5;
  if (stats.totalDraws > 0 && stats.maxPairFreq > 0 && k >= 2) {
    let pairSum = 0;
    let pairCount = 0;
    for (let i = 0; i < k; i++) {
      const a = dezenas[i] - 1;
      for (let j = i + 1; j < k; j++) {
        const b = dezenas[j] - 1;
        const freq = stats.pairMatrix[a]?.[b] ?? 0;
        pairSum += freq / stats.maxPairFreq;
        pairCount += 1;
      }
    }
    pairFactor = pairCount > 0 ? Math.min(1, (pairSum / pairCount) * 1.15) : 0.5;
  }

  const expectedSum = k * ((N + 1) / 2);
  const populationVar = (N * N - 1) / 12;
  const sumSigma = Math.sqrt(k * populationVar * ((N - k) / Math.max(1, N - 1)));
  let sum = 0;
  let evens = 0;
  const quadrants = [0, 0, 0, 0];
  const endings = new Set<number>();
  const halfRows = spec.gridRows / 2;
  const halfCols = spec.gridCols / 2;

  for (let i = 0; i < k; i++) {
    const n = dezenas[i];
    sum += n;
    if (n % 2 === 0) evens += 1;
    const row = Math.floor((n - 1) / spec.gridCols);
    const col = (n - 1) % spec.gridCols;
    endings.add(n % 10);
    quadrants[(row < halfRows ? 0 : 2) + (col < halfCols ? 0 : 1)] += 1;
  }

  const zSum = sumSigma > 0 ? (sum - expectedSum) / sumSigma : 0;
  const sumGauss = Math.exp(-0.5 * zSum * zSum);
  const evenDiff = Math.abs(evens - k / 2);
  const evenGauss = Math.exp(-(evenDiff * evenDiff) / Math.max(1.2, k * 0.45));
  const occupiedQuadrants = quadrants.filter((c) => c > 0).length;
  const targetQuadrants = k <= 5 ? 3.2 : k <= 6 ? 3.5 : 4;
  const quadScore = Math.min(1, occupiedQuadrants / targetQuadrants);
  const expectedEndings = Math.min(10, k * 0.85);
  const endingScore = Math.min(1, endings.size / Math.max(1, expectedEndings));
  const patternFactor =
    0.38 * sumGauss + 0.27 * evenGauss + 0.2 * quadScore + 0.15 * endingScore;

  const raw = 0.42 * numberFactor + 0.23 * pairFactor + 0.35 * patternFactor;
  const affinityScorePct = Number(Math.max(45.0, Math.min(99.2, 42 + raw * 62)).toFixed(1));

  return {
    affinityScorePct,
    subScores: {
      numbersPct: Number((numberFactor * 100).toFixed(1)),
      pairsPct: Number((pairFactor * 100).toFixed(1)),
      patternPct: Number((patternFactor * 100).toFixed(1)),
    },
  };
}

/**
 * Realiza um Raio-X completo de uma sequência escolhida pelo usuário.
 */
export function analyzeChosenSequence(
  rawDezenas: number[],
  stats: HistoricalStats,
  allDraws: MegaSenaDraw[],
  specialMode = false,
  rawTrevos?: number[]
): SequenceAnalysisReport {
  const lottery: LotteryType = stats.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);

  const dezenas = Array.from(
    new Set(
      rawDezenas.filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls)
    )
  ).sort((a, b) => a - b);

  const k = dezenas.length;
  if (k < spec.minNumbersPerGame || k > spec.maxNumbersPerGame) {
    throw new Error(
      `Na ${spec.name}, escolha entre ${spec.minNumbersPerGame} e ${spec.maxNumbersPerGame} dezenas para analisar.`
    );
  }

  const trevos: number[] | undefined =
    lottery === 'maismilionaria'
      ? (() => {
          const cleaned = Array.from(
            new Set((rawTrevos ?? []).filter((t) => Number.isInteger(t) && t >= 1 && t <= 6))
          ).sort((a, b) => a - b);
          if (cleaned.length >= 2) return cleaned;
          const topT = [...(stats.trevoStats ?? [])]
            .sort((a, b) => b.globalFreq - a.globalFreq || a.trevo - b.trevo)
            .slice(0, 2)
            .map((m) => m.trevo)
            .sort((a, b) => a - b);
          return topT.length === 2 ? topT : [1, 2];
        })()
      : undefined;

  const trevosK = trevos?.length ?? 2;
  const priceRule = getPriceRule(k, lottery, trevosK);
  const singleProb = calculateSingleGameHitProbabilities(k, lottery, trevosK);
  const { affinityScorePct, subScores } = computeDetailedSubScores(
    dezenas,
    stats,
    specialMode
  );

  // Backtest rápido usando bitmasks 90-bit
  const [g0, g1, g2] = numbersToBitTriple(dezenas);
  const chosenMask = combinationToMask(dezenas, spec.totalBalls);
  const chosenKey = combinationKey(dezenas);

  const exactHistCounts = new Array<number>(spec.drawnBalls + 1).fill(0);
  let bestHits = -1;
  let bestDraw: MegaSenaDraw | null = null;
  let alreadyDrawnExact = false;
  let exactMatchConcurso: number | null = null;
  let recent100PrizeHits = 0;

  const drawsToScan = allDraws.length > 0 ? allDraws : [];
  const totalDrawsEvaluated = drawsToScan.length;
  const recentStart = Math.max(0, totalDrawsEvaluated - 100);

  for (let i = 0; i < totalDrawsEvaluated; i++) {
    const draw = drawsToScan[i];
    const [d0, d1, d2] = numbersToBitTriple(draw.dezenas);
    const hits = popcount32(d0 & g0) + popcount32(d1 & g1) + popcount32(d2 & g2);
    if (hits >= 0 && hits <= spec.drawnBalls) {
      exactHistCounts[hits] += 1;
    }

    if (hits >= spec.minPrizeHits && i >= recentStart) {
      recent100PrizeHits += 1;
    }

    if (hits > bestHits || (hits === bestHits && i === totalDrawsEvaluated - 1)) {
      bestHits = hits;
      bestDraw = draw;
    }

    if (hits === spec.drawnBalls) {
      alreadyDrawnExact = true;
      exactMatchConcurso = draw.concurso;
    }
  }

  // fallback para stats.drawnCombinations caso allDraws esteja vazio
  if (!alreadyDrawnExact && k === spec.drawnBalls && stats.drawnCombinations.has(chosenKey)) {
    alreadyDrawnExact = true;
  } else if (!alreadyDrawnExact && k > spec.drawnBalls && stats.drawnMasks.length > 0) {
    for (let i = 0; i < stats.drawnMasks.length; i++) {
      const dm = stats.drawnMasks[i];
      if ((chosenMask & dm) === dm) {
        alreadyDrawnExact = true;
        break;
      }
    }
  }

  const chosenSet = new Set(dezenas);
  const bestHistoricalDraw = bestDraw
    ? {
        hits: bestHits,
        concurso: bestDraw.concurso,
        data: bestDraw.data,
        matched: bestDraw.dezenas.filter((n) => chosenSet.has(n)),
      }
    : null;

  // Tabela de faixas
  let tierRows: TierOddsRow[];
  if (lottery === 'maismilionaria') {
    const pT2 = combinations(trevosK, 2) / 15;
    const pT1 = (combinations(trevosK, 1) * combinations(6 - trevosK, 1)) / 15;
    const pT0 = combinations(6 - trevosK, 2) / 15;
    const pT1or0 = pT1 + pT0;
    const chosenTSet = new Set(trevos ?? [1, 2]);
    const mmHist = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < totalDrawsEvaluated; i++) {
      const draw = drawsToScan[i];
      const [d0, d1, d2] = numbersToBitTriple(draw.dezenas);
      const nh = popcount32(d0 & g0) + popcount32(d1 & g1) + popcount32(d2 & g2);
      const th = (draw.trevos ?? []).filter((t) => chosenTSet.has(t)).length;
      if (nh === 6 && th === 2) mmHist[0] += 1;
      else if (nh === 6) mmHist[1] += 1;
      else if (nh === 5 && th === 2) mmHist[2] += 1;
      else if (nh === 5) mmHist[3] += 1;
      else if (nh === 4 && th === 2) mmHist[4] += 1;
      else if (nh === 4) mmHist[5] += 1;
      else if (nh === 3 && th === 2) mmHist[6] += 1;
      else if (nh === 3 && th === 1) mmHist[7] += 1;
      else if (nh === 2 && th === 2) mmHist[8] += 1;
      else if (nh === 2 && th === 1) mmHist[9] += 1;
    }
    const defs = [
      { hits: 10, label: '6 nº + 2 trevos', exact: (singleProb.exact[6] ?? 0) * pT2, hCount: mmHist[0] },
      { hits: 9, label: '6 nº + 1 ou 0 trevo', exact: (singleProb.exact[6] ?? 0) * pT1or0, hCount: mmHist[1] },
      { hits: 8, label: '5 nº + 2 trevos', exact: (singleProb.exact[5] ?? 0) * pT2, hCount: mmHist[2] },
      { hits: 7, label: '5 nº + 1 ou 0 trevo', exact: (singleProb.exact[5] ?? 0) * pT1or0, hCount: mmHist[3] },
      { hits: 6, label: '4 nº + 2 trevos', exact: (singleProb.exact[4] ?? 0) * pT2, hCount: mmHist[4] },
      { hits: 5, label: '4 nº + 1 ou 0 trevo', exact: (singleProb.exact[4] ?? 0) * pT1or0, hCount: mmHist[5] },
      { hits: 4, label: '3 nº + 2 trevos', exact: (singleProb.exact[3] ?? 0) * pT2, hCount: mmHist[6] },
      { hits: 3, label: '3 nº + 1 trevo', exact: (singleProb.exact[3] ?? 0) * pT1, hCount: mmHist[7] },
      { hits: 2, label: '2 nº + 2 trevos', exact: (singleProb.exact[2] ?? 0) * pT2, hCount: mmHist[8] },
      { hits: 1, label: '2 nº + 1 trevo', exact: (singleProb.exact[2] ?? 0) * pT1, hCount: mmHist[9] },
    ];
    let runningCum = 0;
    tierRows = defs.map((def) => {
      runningCum += def.exact;
      return {
        hits: def.hits,
        label: def.label,
        exactPct: def.exact * 100,
        cumulativePct: runningCum * 100,
        oddsLabel: formatOddsOneIn(def.exact),
        historicalCount: def.hCount,
        historicalPct:
          totalDrawsEvaluated > 0
            ? Number(((def.hCount / totalDrawsEvaluated) * 100).toFixed(2))
            : 0,
        isOfficialPrize: true,
      };
    });
  } else {
    const tierHitsList =
      lottery === 'lotofacil' ? [15, 14, 13, 12, 11] : lottery === 'quina' ? [5, 4, 3, 2] : [6, 5, 4, 3, 2];

    tierRows = tierHitsList.map((hits) => {
      const exactProb = singleProb.exact[hits] ?? 0;
      let cumProb = 0;
      let histCount = 0;
      for (let h = hits; h <= spec.drawnBalls; h++) {
        cumProb += singleProb.exact[h] ?? 0;
        histCount += exactHistCounts[h] ?? 0;
      }
      return {
        hits,
        label: getTierLabel(lottery, hits),
        exactPct: exactProb * 100,
        cumulativePct: cumProb * 100,
        oddsLabel: formatOddsOneIn(cumProb),
        historicalCount: histCount,
        historicalPct:
          totalDrawsEvaluated > 0 ? Number(((histCount / totalDrawsEvaluated) * 100).toFixed(2)) : 0,
        isOfficialPrize: hits >= spec.minPrizeHits,
      };
    });
  }

  const mainPrizeProb =
    lottery === 'maismilionaria' ? singleProb.sena6 : singleProb.exact[spec.drawnBalls] ?? 0;
  const officialPrizeProb = singleProb.officialPrizePlus;

  // Métricas estruturais
  let sum = 0;
  let evens = 0;
  let primesCount = 0;
  let frameCount = 0;
  let coreCount = 0;
  let fibonacciCount = 0;
  let aboveThreshold = 0;
  const quadrants = [0, 0, 0, 0];
  const halfRows = spec.gridRows / 2;
  const halfCols = spec.gridCols / 2;
  const latestSet = new Set(stats.latestDraw?.dezenas ?? []);
  let repeatsFromLatest = 0;

  for (const n of dezenas) {
    sum += n;
    if (n % 2 === 0) evens += 1;
    if (PRIMES_SET.has(n)) primesCount += 1;
    if (FIBONACCI_SET.has(n)) fibonacciCount += 1;
    if (n > spec.antiSplitThreshold) aboveThreshold += 1;
    if (latestSet.has(n)) repeatsFromLatest += 1;

    const row = Math.floor((n - 1) / spec.gridCols);
    const col = (n - 1) % spec.gridCols;
    const isFrame =
      row === 0 || row === spec.gridRows - 1 || col === 0 || col === spec.gridCols - 1;
    if (isFrame) frameCount += 1;
    else coreCount += 1;
    quadrants[(row < halfRows ? 0 : 2) + (col < halfCols ? 0 : 1)] += 1;
  }

  const odds = k - evens;
  const maxConsecutive = countMaxConsecutive(dezenas);
  const maxRowCount = countMaxRow(dezenas, spec.gridRows, spec.gridCols);
  const quadrantsOccupied = quadrants.filter((q) => q > 0).length;

  // Duplas internas mais fortes
  const internalPairs: PairAffinityMetric[] = [];
  for (let i = 0; i < k; i++) {
    const a = dezenas[i];
    for (let j = i + 1; j < k; j++) {
      const b = dezenas[j];
      const count = stats.pairMatrix[a - 1]?.[b - 1] ?? 0;
      internalPairs.push({
        a,
        b,
        count,
        ratePct:
          stats.totalDraws > 0 ? Number(((count / stats.totalDraws) * 100).toFixed(2)) : 0,
      });
    }
  }
  const strongestPairs = internalPairs
    .sort((p1, p2) => p2.count - p1.count || p1.a - p2.a || p1.b - p2.b)
    .slice(0, 5);

  // Detalhes individuais por dezena
  const missingSet = new Set(stats.currentCycle?.missingNumbers ?? []);
  const momentumMap = new Map<number, number>();
  for (const m of stats.momentumRanking ?? []) {
    momentumMap.set(m.dezena, m.deltaPct);
  }
  const topFreqSet = new Set(stats.topFrequent.slice(0, 12).map((m) => m.dezena));
  const topDelaySet = new Set(stats.topDelayed.slice(0, 12).map((m) => m.dezena));

  const perNumber: AnalyzedNumberDetail[] = dezenas.map((n) => {
    const metric = stats.numbers[n - 1];
    const deltaMomentumPct = momentumMap.get(n) ?? 0;
    const missingInCycle = missingSet.has(n);
    const repeatedFromLatest = latestSet.has(n);

    let synSum = 0;
    let synCnt = 0;
    if (stats.maxPairFreq > 0 && k >= 2) {
      for (const other of dezenas) {
        if (other === n) continue;
        synSum += (stats.pairMatrix[n - 1]?.[other - 1] ?? 0) / stats.maxPairFreq;
        synCnt += 1;
      }
    }
    const avgSynergyWithChosen =
      synCnt > 0 ? Number(((synSum / synCnt) * 100).toFixed(1)) : 50;

    const tags: string[] = [];
    if (missingInCycle) tags.push('Falta no Ciclo');
    if (repeatedFromLatest) tags.push('Repetida');
    if (deltaMomentumPct >= 1.2) tags.push('Em Alta');
    if (topFreqSet.has(n)) tags.push('Quente');
    if (topDelaySet.has(n)) tags.push('Atrasada');

    return {
      dezena: n,
      appearanceRatePct: metric?.appearanceRatePct ?? spec.expectedAppearancePct,
      recentRatePct: metric?.recentRatePct ?? spec.expectedAppearancePct,
      deltaMomentumPct,
      delay: metric?.delay ?? 0,
      cyclePressurePct: metric?.cyclePressurePct ?? 50,
      missingInCycle,
      repeatedFromLatest,
      probabilityScorePct: metric?.probabilityScorePct ?? 60,
      avgSynergyWithChosen,
      tags,
    };
  });

  // 8 verificações combinatórias
  const sumBounds = getSumBounds(k, stats, lottery);
  const eoBounds = getEvenOddBounds(k, lottery);
  const maxAllowedConsec = getMaxAllowedConsecutive(k, lottery);
  const rowLimit = getMaxPerRow(k, lottery);
  const minAbove = getMinAbove31(k, lottery);
  const minQuads = k <= 5 ? 3 : k <= 6 ? 3 : 4;
  const expectedReps = stats.avgRepeatsFromPrev * (k / spec.drawnBalls);
  const repMin = Math.max(0, Math.floor(expectedReps - (lottery === 'lotofacil' ? 2 : 1)));
  const repMax = Math.ceil(expectedReps + (lottery === 'lotofacil' ? 2 : 1.5));

  const checks: SequenceCheckItem[] = [
    {
      id: 'historical',
      label: 'Combinação inédita',
      status: alreadyDrawnExact ? 'fail' : 'pass',
      actual: alreadyDrawnExact
        ? exactMatchConcurso
          ? `Já saiu (#${exactMatchConcurso})`
          : 'Contém sorteio passado'
        : 'Inédita',
      ideal: 'Nunca sorteada',
      tip: alreadyDrawnExact
        ? 'Evite repetir uma combinação já premiada no passado.'
        : 'Esta combinação nunca saiu integralmente na história.',
    },
    {
      id: 'sum',
      label: 'Soma central (P10–P90)',
      status:
        sum >= sumBounds.min && sum <= sumBounds.max
          ? 'pass'
          : sum >= sumBounds.min - 18 && sum <= sumBounds.max + 18
          ? 'warn'
          : 'fail',
      actual: `${sum}`,
      ideal: `${sumBounds.min}–${sumBounds.max}`,
      tip: 'Cerca de 80% dos sorteios reais ficam dentro dessa faixa central.',
    },
    {
      id: 'evenodd',
      label: 'Equilíbrio pares / ímpares',
      status:
        evens >= eoBounds.minEven && evens <= eoBounds.maxEven
          ? 'pass'
          : evens >= eoBounds.minEven - 1 && evens <= eoBounds.maxEven + 1
          ? 'warn'
          : 'fail',
      actual: `${evens}P / ${odds}I`,
      ideal: `${eoBounds.minEven}–${eoBounds.maxEven} pares`,
      tip: 'Distribuições muito extremas (só pares ou só ímpares) são raras.',
    },
    {
      id: 'consecutive',
      label: 'Anti-sequência longa',
      status:
        maxConsecutive <= maxAllowedConsec
          ? 'pass'
          : maxConsecutive === maxAllowedConsec + 1
          ? 'warn'
          : 'fail',
      actual: `${maxConsecutive} seguidas`,
      ideal: `Máx. ${maxAllowedConsec}`,
      tip: 'Sequências longas consecutivas aparecem menos e atraem apostas populares.',
    },
    {
      id: 'row',
      label: 'Distribuição por linha',
      status:
        maxRowCount <= rowLimit
          ? 'pass'
          : maxRowCount === rowLimit + 1
          ? 'warn'
          : 'fail',
      actual: `Máx. ${maxRowCount} / linha`,
      ideal: `Máx. ${rowLimit}`,
      tip: 'Espalhar entre linhas evita concentrar o palpite em uma única década.',
    },
    {
      id: 'antisplit',
      label: `Anti-divisão (> ${spec.antiSplitThreshold})`,
      status:
        aboveThreshold >= minAbove
          ? 'pass'
          : aboveThreshold === minAbove - 1
          ? 'warn'
          : 'fail',
      actual: `${aboveThreshold} dez.`,
      ideal: `≥ ${minAbove} dez.`,
      tip:
        lottery === 'lotofacil'
          ? 'Reduz viés de datas de meses (01–12).'
          : 'Evita depender só de datas de aniversário (01–31), reduzindo rateio.',
    },
    {
      id: 'quadrants',
      label: 'Cobertura de quadrantes',
      status:
        quadrantsOccupied >= minQuads
          ? 'pass'
          : quadrantsOccupied >= minQuads - 1
          ? 'warn'
          : 'fail',
      actual: `${quadrantsOccupied}/4 quadrantes`,
      ideal: `≥ ${minQuads}/4`,
      tip: 'Cobrir os 4 cantos do volante aumenta o equilíbrio geométrico.',
    },
    {
      id: 'repeats',
      label: 'Repetidas do último',
      status:
        !stats.latestDraw
          ? 'pass'
          : repeatsFromLatest >= repMin && repeatsFromLatest <= repMax
          ? 'pass'
          : 'warn',
      actual: `${repeatsFromLatest} rep.`,
      ideal: `${repMin}–${repMax} rep.`,
      tip: `Média histórica da ${spec.name}: ${stats.avgRepeatsFromPrev.toFixed(1).replace('.', ',')} repetidas.`,
    },
  ];

  const passedChecks = checks.filter((c) => c.status === 'pass').length;

  return {
    lottery,
    dezenas,
    ...(trevos ? { trevos } : {}),
    k,
    betPrice: priceRule.price,
    simpleEquiv: priceRule.simpleEquiv,
    affinityScorePct,
    ratingLabel: getRatingLabel(affinityScorePct),
    subScores,
    officialPrizePct: officialPrizeProb * 100,
    officialPrizeOdds: formatOddsOneIn(officialPrizeProb),
    mainPrizePct: mainPrizeProb * 100,
    mainPrizeOdds: formatOddsOneIn(mainPrizeProb),
    tierRows,
    alreadyDrawnExact,
    exactMatchConcurso,
    bestHistoricalDraw,
    recent100PrizeHits,
    totalDrawsEvaluated,
    checks,
    passedChecks,
    totalChecks: checks.length,
    perNumber,
    strongestPairs,
    metrics: {
      sum,
      evens,
      odds,
      maxConsecutive,
      maxRowCount,
      quadrantsOccupied,
      primesCount,
      frameCount,
      coreCount,
      fibonacciCount,
      aboveThreshold,
      repeatsFromLatest,
    },
  };
}

/**
 * Sugere trocas cirúrgicas (até 2 dezenas) para melhorar o score e os filtros de uma escolha.
 */
export function optimizeChosenSequence(
  rawDezenas: number[],
  stats: HistoricalStats,
  allDraws: MegaSenaDraw[],
  specialMode = false
): SequenceOptimizationSuggestion {
  const lottery: LotteryType = stats.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);
  const originalAnalysis = analyzeChosenSequence(rawDezenas, stats, allDraws, specialMode);
  const current = [...originalAnalysis.dezenas];
  const currentSet = new Set(current);

  const objective = (dezenas: number[]) => {
    const rep = computeDetailedSubScores(dezenas, stats, specialMode);
    const sumBounds = getSumBounds(dezenas.length, stats, lottery);
    const eoBounds = getEvenOddBounds(dezenas.length, lottery);
    const maxAllowedConsec = getMaxAllowedConsecutive(dezenas.length, lottery);
    const rowLimit = getMaxPerRow(dezenas.length, lottery);
    const minAbove = getMinAbove31(dezenas.length, lottery);

    let sum = 0;
    let evens = 0;
    let above = 0;
    for (const n of dezenas) {
      sum += n;
      if (n % 2 === 0) evens += 1;
      if (n > spec.antiSplitThreshold) above += 1;
    }

    let checksBonus = 0;
    if (sum >= sumBounds.min && sum <= sumBounds.max) checksBonus += 6;
    if (evens >= eoBounds.minEven && evens <= eoBounds.maxEven) checksBonus += 6;
    if (countMaxConsecutive(dezenas) <= maxAllowedConsec) checksBonus += 6;
    if (countMaxRow(dezenas, spec.gridRows, spec.gridCols) <= rowLimit) checksBonus += 4;
    if (above >= minAbove) checksBonus += 5;

    const key = combinationKey(dezenas);
    if (dezenas.length === spec.drawnBalls && stats.drawnCombinations.has(key)) {
      checksBonus -= 25;
    }

    return rep.affinityScorePct + checksBonus;
  };

  const candidatesPool = stats.numbers
    .filter((m) => !currentSet.has(m.dezena))
    .sort((a, b) => b.probabilityScorePct - a.probabilityScorePct)
    .slice(0, Math.min(25, spec.totalBalls - current.length))
    .map((m) => m.dezena);

  let working = [...current];
  let bestObj = objective(working);
  const swappedOut: number[] = [];
  const swappedIn: number[] = [];

  for (let step = 0; step < 2; step++) {
    // Escolhe a dezena mais fraca do conjunto atual (menor score + penalidade se estiver em sequência ou acima do limite de linha)
    const workingScored = working
      .map((n) => {
        const m = stats.numbers[n - 1];
        const prev = working.includes(n - 1) ? 1 : 0;
        const next = working.includes(n + 1) ? 1 : 0;
        const consecPenalty = prev && next ? 18 : prev || next ? 5 : 0;
        const lowPenalty = n <= spec.antiSplitThreshold ? 6 : 0;
        return {
          n,
          weakness: (m?.probabilityScorePct ?? 60) - consecPenalty - lowPenalty,
        };
      })
      .sort((a, b) => a.weakness - b.weakness);

    let improvedThisStep = false;
    let bestOut = -1;
    let bestIn = -1;
    let bestCandidateObj = bestObj;

    const tryOuts = workingScored.slice(0, Math.min(4, workingScored.length));
    for (const outItem of tryOuts) {
      for (const cand of candidatesPool) {
        if (working.includes(cand)) continue;
        const nextArr = working
          .map((n) => (n === outItem.n ? cand : n))
          .sort((a, b) => a - b);
        const obj = objective(nextArr);
        if (obj > bestCandidateObj + 0.3) {
          bestCandidateObj = obj;
          bestOut = outItem.n;
          bestIn = cand;
          improvedThisStep = true;
        }
      }
    }

    if (improvedThisStep && bestOut !== -1 && bestIn !== -1) {
      working = working
        .map((n) => (n === bestOut ? bestIn : n))
        .sort((a, b) => a - b);
      bestObj = bestCandidateObj;
      swappedOut.push(bestOut);
      swappedIn.push(bestIn);
    } else {
      break;
    }
  }

  const optimizedAnalysis = analyzeChosenSequence(working, stats, allDraws, specialMode);
  const improved =
    swappedOut.length > 0 &&
    (optimizedAnalysis.affinityScorePct > originalAnalysis.affinityScorePct + 0.2 ||
      optimizedAnalysis.passedChecks > originalAnalysis.passedChecks);

  if (!improved) {
    return {
      improved: false,
      originalScore: originalAnalysis.affinityScorePct,
      optimizedScore: originalAnalysis.affinityScorePct,
      swappedOut: [],
      swappedIn: [],
      optimizedDezenas: originalAnalysis.dezenas,
      reason:
        'Sua sequência já apresenta equilíbrio excelente entre filtros combinatórios, sinergia e score.',
      optimizedAnalysis: originalAnalysis,
    };
  }

  return {
    improved: true,
    originalScore: originalAnalysis.affinityScorePct,
    optimizedScore: optimizedAnalysis.affinityScorePct,
    swappedOut,
    swappedIn,
    optimizedDezenas: working,
    reason: `Substituindo ${swappedOut.map((n) => String(n).padStart(2, '0')).join(', ')} por ${swappedIn.map((n) => String(n).padStart(2, '0')).join(', ')} o score sobe de ${originalAnalysis.affinityScorePct.toFixed(1).replace('.', ',')}% para ${optimizedAnalysis.affinityScorePct.toFixed(1).replace('.', ',')}% e os critérios aprovados vão de ${originalAnalysis.passedChecks}/${originalAnalysis.totalChecks} para ${optimizedAnalysis.passedChecks}/${optimizedAnalysis.totalChecks}.`,
    optimizedAnalysis,
  };
}

interface StrategyMeta {
  id: SequenceStrategyId;
  title: string;
  subtitle: string;
  rationale: string;
}

const STRATEGY_META: StrategyMeta[] = [
  {
    id: 'elite',
    title: 'Máxima Afinidade (Elite)',
    subtitle: 'Torneio Best-of-60 • Score + Sinergia',
    rationale:
      'Combina as dezenas de maior score composto com pares que mais se repetem juntos e encaixe gaussiano de soma/pares.',
  },
  {
    id: 'cycle',
    title: 'Fechamento de Ciclo',
    subtitle: 'Dezenas pendentes no ciclo + atraso',
    rationale:
      'Prioriza dezenas que ainda não saíram no ciclo atual e acumulam maior pressão estatística de retorno.',
  },
  {
    id: 'momentum',
    title: 'Momento + Repetidas',
    subtitle: 'Em alta recente + padrão do último',
    rationale:
      'Foca nas dezenas em tendência de alta nos últimos sorteios mantendo uma faixa realista de repetidas do concurso anterior.',
  },
  {
    id: 'antisplit',
    title: 'Prêmio Cheio (Anti-Divisão)',
    subtitle: 'Fuga de datas + equilíbrio total',
    rationale:
      'Prioriza números acima do corte popular, zero sequências longas e máxima dispersão nos 4 quadrantes para reduzir rateio.',
  },
];

/**
 * Gera sequências sugeridas prontas para jogar, divididas em 4 estratégias complementares.
 */
export function generateSuggestedSequences(
  stats: HistoricalStats,
  allDraws: MegaSenaDraw[],
  options?: {
    k?: number;
    specialMode?: boolean;
    countPerStrategy?: number;
    seed?: number;
  }
): SuggestedSequenceCard[] {
  const lottery: LotteryType = stats.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);
  const k = Math.max(
    spec.minNumbersPerGame,
    Math.min(spec.maxNumbersPerGame, options?.k ?? spec.minNumbersPerGame)
  );
  const specialMode = Boolean(options?.specialMode);
  const countPerStrategy = Math.max(1, Math.min(4, options?.countPerStrategy ?? 2));
  const rng = createMulberry32(options?.seed ?? 2026);

  const universe = Array.from({ length: spec.totalBalls }, (_, i) => i + 1);
  const missingSet = new Set(stats.currentCycle?.missingNumbers ?? []);
  const latestSet = new Set(stats.latestDraw?.dezenas ?? []);
  const momentumMap = new Map<number, number>();
  for (const m of stats.momentumRanking ?? []) {
    momentumMap.set(m.dezena, m.deltaPct);
  }

  const baseEliteWeights = computeWeights(stats, 'probabilidade', specialMode);
  const sumBounds = getSumBounds(k, stats, lottery);
  const eoBounds = getEvenOddBounds(k, lottery);
  const maxAllowedConsec = getMaxAllowedConsecutive(k, lottery);
  const rowLimit = getMaxPerRow(k, lottery);
  const minAbove = getMinAbove31(k, lottery);

  const buildWeightsFor = (strategyId: SequenceStrategyId): number[] => {
    if (strategyId === 'elite') return baseEliteWeights;
    if (strategyId === 'cycle') {
      return universe.map((n) => {
        const m = stats.numbers[n - 1];
        const missBoost = missingSet.has(n) ? 1.85 : 0.7;
        const pressure = 0.5 + ((m?.cyclePressurePct ?? 50) / 100);
        return missBoost * pressure;
      });
    }
    if (strategyId === 'momentum') {
      return universe.map((n) => {
        const delta = momentumMap.get(n) ?? 0;
        const repBoost = latestSet.has(n) ? (lottery === 'lotofacil' ? 1.45 : 1.1) : 0.9;
        return Math.max(0.2, 1.0 + delta * 0.2) * repBoost;
      });
    }
    return universe.map((n) => {
      const m = stats.numbers[n - 1];
      const aboveBoost = n > spec.antiSplitThreshold ? 1.75 : 0.55;
      return aboveBoost * (0.65 + (m?.probabilityScorePct ?? 65) / 150);
    });
  };

  const usedKeys = new Set<string>();
  const results: SuggestedSequenceCard[] = [];

  for (const meta of STRATEGY_META) {
    const weights = buildWeightsFor(meta.id);

    for (let idx = 0; idx < countPerStrategy; idx++) {
      let bestCandidate: number[] | null = null;
      let bestTournamentScore = -1;

      for (let attempt = 0; attempt < 260; attempt++) {
        const cand = weightedSampleWithoutReplacement(universe, weights, k, rng);
        const key = combinationKey(cand);
        if (usedKeys.has(key)) continue;
        if (k === spec.drawnBalls && stats.drawnCombinations.has(key)) continue;

        let sum = 0;
        let evens = 0;
        let above = 0;
        let missingHits = 0;
        let latestHits = 0;
        for (const n of cand) {
          sum += n;
          if (n % 2 === 0) evens += 1;
          if (n > spec.antiSplitThreshold) above += 1;
          if (missingSet.has(n)) missingHits += 1;
          if (latestSet.has(n)) latestHits += 1;
        }

        const strict = attempt < 180;
        if (strict) {
          if (sum < sumBounds.min || sum > sumBounds.max) continue;
          if (evens < eoBounds.minEven || evens > eoBounds.maxEven) continue;
          if (countMaxConsecutive(cand) > maxAllowedConsec) continue;
          if (countMaxRow(cand, spec.gridRows, spec.gridCols) > rowLimit) continue;
          if (above < minAbove) continue;
        }

        const { affinityScorePct } = computeDetailedSubScores(cand, stats, specialMode);
        let tScore = affinityScorePct;
        if (meta.id === 'cycle') tScore += missingHits * 4;
        if (meta.id === 'momentum') {
          const avgDelta =
            cand.reduce((acc, n) => acc + (momentumMap.get(n) ?? 0), 0) / k;
          tScore += avgDelta * 3;
          if (lottery === 'lotofacil' && latestHits >= 8 && latestHits <= 10) tScore += 6;
        }
        if (meta.id === 'antisplit') {
          tScore += above * 2.5 - countMaxConsecutive(cand) * 4;
        }

        if (tScore > bestTournamentScore) {
          bestTournamentScore = tScore;
          bestCandidate = cand;
        }
        if (bestCandidate && attempt >= 60) break;
      }

      if (!bestCandidate) {
        bestCandidate = weightedSampleWithoutReplacement(universe, weights, k, rng);
      }

      usedKeys.add(combinationKey(bestCandidate));
      const suggestedTrevos =
        lottery === 'maismilionaria'
          ? weightedSampleWithoutReplacement(
              [1, 2, 3, 4, 5, 6],
              [1, 2, 3, 4, 5, 6].map((t) => {
                const m = stats.trevoStats?.[t - 1];
                if (!m) return 1;
                if (meta.id === 'cycle') return 0.5 + m.delay * 0.3;
                return 0.7 + m.appearanceRatePct * 0.025 + m.recentFreq * 0.05;
              }),
              2,
              rng
            )
          : undefined;
      const analysis = analyzeChosenSequence(
        bestCandidate,
        stats,
        allDraws,
        specialMode,
        suggestedTrevos
      );

      results.push({
        id: `sug-${meta.id}-${idx + 1}-${bestCandidate.join('-')}`,
        strategyId: meta.id,
        strategyTitle: meta.title,
        strategySubtitle: meta.subtitle,
        rationale: meta.rationale,
        analysis,
      });
    }
  }

  return results;
}
