import { getLotterySpec, getPriceRule } from './bolaoRules';
import { computeGameAffinityScore, numbersToBitTriple } from './probability';
import type {
  CycleStats,
  EndingDistribution,
  EvenOddBucket,
  GeneratedBolao,
  GeneratedGame,
  GeneratorConfig,
  GridLineDistribution,
  HistoricalStats,
  LotteryType,
  MegaSenaDraw,
  MomentumMetric,
  NumberMetric,
  PairAffinityMetric,
  QuadrantDistribution,
  RepeatDistributionBucket,
  StructuralAverages,
  SumBucket,
  TrevoMetric,
  WeightMode,
} from './types';

const PRIMES_SET = new Set<number>([
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79,
]);
const FIBONACCI_SET = new Set<number>([1, 2, 3, 5, 8, 13, 21, 34, 55]);

export const TOTAL_BALLS = 60; // padrão Mega-Sena (mantido por retrocompatibilidade)
export const RECENT_WINDOW = 100;
export const SOFT_SET_COVER_ALPHA = 0.85;
export const ELITE_SET_COVER_ALPHA = 0.45;

export function combinationKey(numbers: number[]): string {
  return [...numbers]
    .sort((a, b) => a - b)
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
}

export function combinationToMask(numbers: number[], totalBalls = 80): bigint {
  let mask = 0n;
  for (const n of numbers) {
    if (n >= 1 && n <= totalBalls) {
      mask |= 1n << BigInt(n - 1);
    }
  }
  return mask;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const low = Math.floor(idx);
  const high = Math.ceil(idx);
  const weight = idx - low;
  return Math.round(sorted[low] * (1 - weight) + sorted[high] * weight);
}

function inferLotteryFromDraws(draws: MegaSenaDraw[], explicit?: LotteryType): LotteryType {
  if (explicit) return explicit;
  const sample = draws[0];
  if (sample && sample.dezenas.length === 15) return 'lotofacil';
  if (sample && sample.dezenas.length === 5) return 'quina';
  if (sample && Array.isArray(sample.trevos) && sample.trevos.length === 2) {
    return 'maismilionaria';
  }
  for (let i = 0; i < Math.min(draws.length, 25); i++) {
    if (draws[i].dezenas.length === 15) return 'lotofacil';
    if (draws[i].trevos && draws[i].trevos!.length === 2) return 'maismilionaria';
    if (draws[i].dezenas.some((n) => n > 60)) return 'quina';
  }
  return 'megasena';
}

function minMaxNormalize(values: number[], floor: number, ceil: number): number[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) {
    return values.map(() => (floor + ceil) / 2);
  }
  const span = max - min;
  return values.map((v) => floor + ((v - min) / span) * (ceil - floor));
}

/**
 * Calcula todas as métricas estatísticas históricas da modalidade (Mega-Sena ou Quina).
 */
export function calculateHistoricalStats(
  draws: MegaSenaDraw[],
  options?: { lottery?: LotteryType; recentWindow?: number }
): HistoricalStats {
  const lottery = inferLotteryFromDraws(draws, options?.lottery);
  const spec = getLotterySpec(lottery);
  const totalBalls = spec.totalBalls; // 60 ou 80
  const drawnBalls = spec.drawnBalls; // 6 ou 5

  const sorted = [...draws].sort((a, b) => a.concurso - b.concurso);
  const totalDraws = sorted.length;
  const recentWindow = Math.min(options?.recentWindow ?? RECENT_WINDOW, totalDraws);

  const globalFreq = new Array<number>(totalBalls).fill(0);
  const recentFreq = new Array<number>(totalBalls).fill(0);
  const viradaFreq = new Array<number>(totalBalls).fill(0);
  const lastSeenIdx = new Array<number>(totalBalls).fill(-1);
  const lastConcurso = new Array<number | null>(totalBalls).fill(null);

  // Estatísticas de Trevos (+Milionária: 1..6)
  const trevoGlobalFreq = new Array<number>(6).fill(0);
  const trevoRecentFreq = new Array<number>(6).fill(0);
  const trevoLastSeenIdx = new Array<number>(6).fill(-1);
  let trevoDrawsCount = 0;
  let trevoRecentDrawsCount = 0;

  const pairMatrix: number[][] = Array.from({ length: totalBalls }, () =>
    new Array<number>(totalBalls).fill(0)
  );
  const drawBitTriples = new Uint32Array(totalDraws * 3);

  const sums: number[] = [];
  const evenCounts = new Array<number>(drawnBalls + 1).fill(0);
  const drawnCombinations = new Set<string>();
  const drawnMasks: bigint[] = [];
  const viradaDraws: MegaSenaDraw[] = [];

  // Estruturas das novas análises estatísticas
  const repeatCountsMap = new Map<number, number>();
  let totalRepeatsSum = 0;
  let totalRepeatTransitions = 0;
  let latestDrawRepeats: number | null = null;
  let prevDrawSet: Set<number> | null = null;

  const rowCounts = new Array<number>(spec.gridRows).fill(0);
  const colCounts = new Array<number>(spec.gridCols).fill(0);
  const quadCounts = [0, 0, 0, 0]; // Q1, Q2, Q3, Q4
  const endingCounts = new Array<number>(10).fill(0);
  let sumPrimes = 0;
  let sumFrame = 0;
  let sumCore = 0;
  let sumFibonacci = 0;
  let sumAboveThreshold = 0;

  const halfRows = spec.gridRows / 2;
  const halfCols = spec.gridCols / 2;

  // Rastreamento de ciclos completos
  let cycleSeen = new Set<number>();
  let cycleNumber = 1;
  let drawsInCycle = 0;
  const completedCycleLengths: number[] = [];

  const recentStartIdx = Math.max(0, totalDraws - recentWindow);

  for (let i = 0; i < totalDraws; i++) {
    const draw = sorted[i];
    const isSpecial = draw.isSpecialDraw ?? draw.isMegaDaVirada;
    if (isSpecial) {
      viradaDraws.push(draw);
    }

    const nums = [...draw.dezenas].sort((a, b) => a - b);
    drawnCombinations.add(combinationKey(nums));
    drawnMasks.push(combinationToMask(nums, totalBalls));

    const [b0, b1, b2] = numbersToBitTriple(nums);
    const tBase = i * 3;
    drawBitTriples[tBase] = b0;
    drawBitTriples[tBase + 1] = b1;
    drawBitTriples[tBase + 2] = b2;

    let sum = 0;
    let evens = 0;
    let repeatsFromPrev = 0;
    const currentSet = new Set<number>();

    for (let a = 0; a < nums.length; a++) {
      const n = nums[a];
      currentSet.add(n);
      if (prevDrawSet && prevDrawSet.has(n)) {
        repeatsFromPrev += 1;
      }

      const idx = n - 1;
      if (idx < 0 || idx >= totalBalls) continue;
      globalFreq[idx] += 1;
      if (i >= recentStartIdx) {
        recentFreq[idx] += 1;
      }
      if (isSpecial) {
        viradaFreq[idx] += 1;
      }
      lastSeenIdx[idx] = i;
      lastConcurso[idx] = draw.concurso;
      sum += n;
      if (n % 2 === 0) evens += 1;

      const row = Math.floor(idx / spec.gridCols);
      const col = idx % spec.gridCols;
      if (row >= 0 && row < spec.gridRows) rowCounts[row] += 1;
      if (col >= 0 && col < spec.gridCols) colCounts[col] += 1;
      const q = (row < halfRows ? 0 : 2) + (col < halfCols ? 0 : 1);
      quadCounts[q] += 1;
      endingCounts[n % 10] += 1;

      if (PRIMES_SET.has(n)) sumPrimes += 1;
      if (FIBONACCI_SET.has(n)) sumFibonacci += 1;
      if (n > spec.antiSplitThreshold) sumAboveThreshold += 1;
      const isFrame =
        row === 0 || row === spec.gridRows - 1 || col === 0 || col === spec.gridCols - 1;
      if (isFrame) sumFrame += 1;
      else sumCore += 1;

      cycleSeen.add(n);

      for (let b = a + 1; b < nums.length; b++) {
        const idxB = nums[b] - 1;
        if (idxB >= 0 && idxB < totalBalls) {
          pairMatrix[idx][idxB] += 1;
          pairMatrix[idxB][idx] += 1;
        }
      }
    }

    if (prevDrawSet !== null) {
      repeatCountsMap.set(
        repeatsFromPrev,
        (repeatCountsMap.get(repeatsFromPrev) ?? 0) + 1
      );
      totalRepeatsSum += repeatsFromPrev;
      totalRepeatTransitions += 1;
      if (i === totalDraws - 1) {
        latestDrawRepeats = repeatsFromPrev;
      }
    }
    prevDrawSet = currentSet;

    if (lottery === 'maismilionaria' && Array.isArray(draw.trevos) && draw.trevos.length > 0) {
      trevoDrawsCount += 1;
      if (i >= recentStartIdx) trevoRecentDrawsCount += 1;
      for (const tr of draw.trevos) {
        const tIdx = tr - 1;
        if (tIdx >= 0 && tIdx < 6) {
          trevoGlobalFreq[tIdx] += 1;
          if (i >= recentStartIdx) trevoRecentFreq[tIdx] += 1;
          trevoLastSeenIdx[tIdx] = i;
        }
      }
    }

    drawsInCycle += 1;
    if (cycleSeen.size >= totalBalls) {
      completedCycleLengths.push(drawsInCycle);
      cycleSeen = new Set<number>();
      cycleNumber += 1;
      drawsInCycle = 0;
    }

    sums.push(sum);
    if (evens >= 0 && evens <= drawnBalls) {
      evenCounts[evens] += 1;
    }
  }

  let maxPairFreq = 0;
  const allPairs: PairAffinityMetric[] = [];
  for (let a = 0; a < totalBalls; a++) {
    for (let b = a + 1; b < totalBalls; b++) {
      const count = pairMatrix[a][b];
      if (count > maxPairFreq) maxPairFreq = count;
      if (count > 0) {
        allPairs.push({
          a: a + 1,
          b: b + 1,
          count,
          ratePct:
            totalDraws > 0 ? Number(((count / totalDraws) * 100).toFixed(2)) : 0,
        });
      }
    }
  }
  const topPairs = allPairs
    .sort((p1, p2) => p2.count - p1.count || p1.a - p2.a || p1.b - p2.b)
    .slice(0, 12);

  const topPartnersByNumber: Record<number, PairAffinityMetric[]> = {};
  for (let a = 0; a < totalBalls; a++) {
    const partners: PairAffinityMetric[] = [];
    for (let b = 0; b < totalBalls; b++) {
      if (a === b) continue;
      const count = pairMatrix[a][b];
      if (count > 0) {
        partners.push({
          a: a + 1,
          b: b + 1,
          count,
          ratePct:
            totalDraws > 0 ? Number(((count / totalDraws) * 100).toFixed(2)) : 0,
        });
      }
    }
    topPartnersByNumber[a + 1] = partners
      .sort((p1, p2) => p2.count - p1.count || p1.b - p2.b)
      .slice(0, 5);
  }

  const delays: number[] = [];
  const cyclePressures: number[] = [];
  for (let n = 1; n <= totalBalls; n++) {
    const idx = n - 1;
    const delay =
      totalDraws === 0
        ? 0
        : lastSeenIdx[idx] === -1
        ? totalDraws
        : totalDraws - 1 - lastSeenIdx[idx];
    delays.push(delay);
    cyclePressures.push(1 - Math.exp(-delay / spec.expectedCycleDraws));
  }

  const normGlobal01 = minMaxNormalize(globalFreq, 0, 1);
  const normRecent01 = minMaxNormalize(recentFreq, 0, 1);
  const normCycle01 = minMaxNormalize(cyclePressures, 0, 1);
  const normVirada01 = minMaxNormalize(viradaFreq, 0, 1);

  const numbers: NumberMetric[] = [];
  for (let n = 1; n <= totalBalls; n++) {
    const idx = n - 1;
    const delay = delays[idx];
    const appearanceRatePct =
      totalDraws > 0
        ? Number(((globalFreq[idx] / totalDraws) * 100).toFixed(2))
        : spec.expectedAppearancePct;
    const recentRatePct =
      recentWindow > 0
        ? Number(((recentFreq[idx] / recentWindow) * 100).toFixed(1))
        : spec.expectedAppearancePct;
    const cyclePressurePct = Math.round(cyclePressures[idx] * 100);
    const composite01 =
      0.32 * normGlobal01[idx] +
      0.3 * normRecent01[idx] +
      0.23 * normCycle01[idx] +
      0.15 * normVirada01[idx];
    const probabilityScorePct = Number((55 + composite01 * 43.5).toFixed(1));

    numbers.push({
      dezena: n,
      globalFreq: globalFreq[idx],
      recentFreq: recentFreq[idx],
      delay,
      lastConcurso: lastConcurso[idx],
      appearanceRatePct,
      recentRatePct,
      cyclePressurePct,
      viradaFreq: viradaFreq[idx],
      probabilityScorePct,
    });
  }

  const topFrequent = [...numbers]
    .sort((a, b) => b.globalFreq - a.globalFreq || a.dezena - b.dezena)
    .slice(0, 10);

  const topDelayed = [...numbers]
    .sort((a, b) => b.delay - a.delay || a.dezena - b.dezena)
    .slice(0, 10);

  const topProbable = [...numbers]
    .sort(
      (a, b) =>
        b.probabilityScorePct - a.probabilityScorePct ||
        b.globalFreq - a.globalFreq ||
        a.dezena - b.dezena
    )
    .slice(0, 15);

  const theoreticalMean = drawnBalls * ((totalBalls + 1) / 2);
  const theoreticalSigma = Math.sqrt(
    drawnBalls * ((totalBalls * totalBalls - 1) / 12) * ((totalBalls - drawnBalls) / (totalBalls - 1))
  );

  const sortedSums = [...sums].sort((a, b) => a - b);
  const sumMean =
    sums.length > 0 ? sums.reduce((acc, v) => acc + v, 0) / sums.length : theoreticalMean;
  const variance =
    sums.length > 0
      ? sums.reduce((acc, v) => acc + (v - sumMean) ** 2, 0) / sums.length
      : theoreticalSigma ** 2;
  const sumStdDev = Math.sqrt(variance);
  const sumMedian =
    sortedSums.length > 0 ? percentile(sortedSums, 0.5) : Math.round(theoreticalMean);
  const sumP10 =
    sortedSums.length > 0
      ? percentile(sortedSums, 0.1)
      : Math.floor(theoreticalMean - 1.28 * theoreticalSigma);
  const sumP90 =
    sortedSums.length > 0
      ? percentile(sortedSums, 0.9)
      : Math.ceil(theoreticalMean + 1.28 * theoreticalSigma);
  const sumMin = sortedSums.length > 0 ? sortedSums[0] : 15;
  const sumMax = sortedSums.length > 0 ? sortedSums[sortedSums.length - 1] : 390;

  const bucketRanges: Array<[number, number]> =
    lottery === 'lotofacil'
      ? [
          [120, 159],
          [160, 169],
          [170, 179],
          [180, 189],
          [190, 199],
          [200, 209],
          [210, 219],
          [220, 229],
          [230, 270],
        ]
      : lottery === 'maismilionaria'
      ? [
          [21, 89],
          [90, 109],
          [110, 129],
          [130, 149],
          [150, 169],
          [170, 189],
          [190, 209],
          [210, 229],
          [230, 285],
        ]
      : lottery === 'quina'
      ? [
          [15, 119],
          [120, 144],
          [145, 169],
          [170, 194],
          [195, 219],
          [220, 244],
          [245, 269],
          [270, 294],
          [295, 319],
          [320, 390],
        ]
      : [
          [21, 99],
          [100, 119],
          [120, 139],
          [140, 159],
          [160, 179],
          [180, 199],
          [200, 219],
          [220, 239],
          [240, 259],
          [260, 279],
          [280, 345],
        ];

  const sumHistogram: SumBucket[] = bucketRanges.map(([min, max]) => {
    const count = sums.filter((s) => s >= min && s <= max).length;
    return {
      range: `${min}–${max}`,
      min,
      max,
      count,
      percentage: totalDraws > 0 ? Number(((count / totalDraws) * 100).toFixed(1)) : 0,
    };
  });

  const evenOddDistribution: EvenOddBucket[] = evenCounts
    .map((count, evens) => ({
      label: `${evens}P / ${drawnBalls - evens}I`,
      evens,
      odds: drawnBalls - evens,
      count,
      percentage: totalDraws > 0 ? Number(((count / totalDraws) * 100).toFixed(1)) : 0,
    }))
    .filter((b) =>
      lottery === 'lotofacil' ? b.evens <= 12 && b.odds <= 13 : true
    );

  const repeatDistribution: RepeatDistributionBucket[] = Array.from(
    repeatCountsMap.entries()
  )
    .sort((a, b) => a[0] - b[0])
    .map(([repeats, count]) => ({
      repeats,
      count,
      percentage:
        totalRepeatTransitions > 0
          ? Number(((count / totalRepeatTransitions) * 100).toFixed(1))
          : 0,
    }));
  const avgRepeatsFromPrev =
    totalRepeatTransitions > 0
      ? Number((totalRepeatsSum / totalRepeatTransitions).toFixed(2))
      : 0;

  const missingNumbers: number[] = [];
  for (let n = 1; n <= totalBalls; n++) {
    if (!cycleSeen.has(n)) missingNumbers.push(n);
  }
  const avgCycleLength =
    completedCycleLengths.length > 0
      ? Number(
          (
            completedCycleLengths.reduce((acc, v) => acc + v, 0) /
            completedCycleLengths.length
          ).toFixed(1)
        )
      : totalDraws;
  const currentCycle: CycleStats = {
    cycleNumber,
    drawsInCycle,
    missingNumbers,
    avgCycleLength,
    totalCompletedCycles: completedCycleLengths.length,
  };

  const totalBallEvents = Math.max(1, totalDraws * drawnBalls);
  const rowDistribution: GridLineDistribution[] = rowCounts.map((count, r) => {
    const start = String(r * spec.gridCols + 1).padStart(2, '0');
    const end = String((r + 1) * spec.gridCols).padStart(2, '0');
    return {
      index: r + 1,
      label: `L${r + 1} (${start}–${end})`,
      count,
      avgPerDraw: totalDraws > 0 ? Number((count / totalDraws).toFixed(2)) : 0,
      pct: Number(((count / totalBallEvents) * 100).toFixed(1)),
    };
  });

  const colDistribution: GridLineDistribution[] = colCounts.map((count, c) => ({
    index: c + 1,
    label: `C${c + 1}`,
    count,
    avgPerDraw: totalDraws > 0 ? Number((count / totalDraws).toFixed(2)) : 0,
    pct: Number(((count / totalBallEvents) * 100).toFixed(1)),
  }));

  const quadLabels = [
    { id: 'Q1', label: 'Q1 Sup-Esq' },
    { id: 'Q2', label: 'Q2 Sup-Dir' },
    { id: 'Q3', label: 'Q3 Inf-Esq' },
    { id: 'Q4', label: 'Q4 Inf-Dir' },
  ];
  const quadrantDistribution: QuadrantDistribution[] = quadCounts.map((count, idx) => ({
    id: quadLabels[idx].id,
    label: quadLabels[idx].label,
    count,
    avgPerDraw: totalDraws > 0 ? Number((count / totalDraws).toFixed(2)) : 0,
    pct: Number(((count / totalBallEvents) * 100).toFixed(1)),
  }));

  const endingDistribution: EndingDistribution[] = endingCounts.map((count, digit) => ({
    digit,
    label: `Final ${digit}`,
    count,
    pct: Number(((count / totalBallEvents) * 100).toFixed(1)),
  }));

  const denomDraws = Math.max(1, totalDraws);
  const structuralAverages: StructuralAverages = {
    avgPrimes: totalDraws > 0 ? Number((sumPrimes / denomDraws).toFixed(2)) : 0,
    avgFrame: totalDraws > 0 ? Number((sumFrame / denomDraws).toFixed(2)) : 0,
    avgCore: totalDraws > 0 ? Number((sumCore / denomDraws).toFixed(2)) : 0,
    avgFibonacci: totalDraws > 0 ? Number((sumFibonacci / denomDraws).toFixed(2)) : 0,
    avgAboveThreshold:
      totalDraws > 0 ? Number((sumAboveThreshold / denomDraws).toFixed(2)) : 0,
  };

  const momentumRanking: MomentumMetric[] = numbers
    .map((m) => ({
      dezena: m.dezena,
      recentRatePct: m.recentRatePct,
      globalRatePct: m.appearanceRatePct,
      deltaPct: Number((m.recentRatePct - m.appearanceRatePct).toFixed(2)),
      delay: m.delay,
      globalFreq: m.globalFreq,
    }))
    .sort((a, b) => b.deltaPct - a.deltaPct || a.dezena - b.dezena);

  const trevoStats: TrevoMetric[] | undefined =
    lottery === 'maismilionaria'
      ? Array.from({ length: 6 }, (_, idx) => {
          const delay =
            totalDraws === 0
              ? 0
              : trevoLastSeenIdx[idx] === -1
              ? trevoDrawsCount
              : totalDraws - 1 - trevoLastSeenIdx[idx];
          const rate =
            trevoDrawsCount > 0
              ? Number(((trevoGlobalFreq[idx] / trevoDrawsCount) * 100).toFixed(1))
              : 33.3;
          void trevoRecentDrawsCount;
          return {
            trevo: idx + 1,
            globalFreq: trevoGlobalFreq[idx],
            recentFreq: trevoRecentFreq[idx],
            delay,
            appearanceRatePct: rate,
          };
        })
      : undefined;

  return {
    lottery,
    totalBalls,
    drawnBalls,
    totalDraws,
    recentWindow,
    latestDraw: totalDraws > 0 ? sorted[totalDraws - 1] : null,
    earliestDraw: totalDraws > 0 ? sorted[0] : null,
    numbers,
    ...(trevoStats ? { trevoStats } : {}),
    topFrequent,
    topDelayed,
    topProbable,
    pairMatrix,
    maxPairFreq,
    topPairs,
    topPartnersByNumber,
    drawBitTriples,
    sumMean: Number(sumMean.toFixed(1)),
    sumStdDev: Number(sumStdDev.toFixed(1)),
    sumMedian,
    sumP10,
    sumP90,
    sumMin,
    sumMax,
    sumHistogram,
    evenOddDistribution,
    repeatDistribution,
    avgRepeatsFromPrev,
    latestDrawRepeats,
    currentCycle,
    rowDistribution,
    colDistribution,
    quadrantDistribution,
    endingDistribution,
    structuralAverages,
    momentumRanking,
    drawnCombinations,
    drawnMasks,
    viradaDrawsCount: viradaDraws.length,
    viradaDraws,
  };
}

/**
 * Calcula os pesos de amostragem para todas as dezenas da loteria escolhida.
 */
export function computeWeights(
  stats: HistoricalStats,
  mode: WeightMode,
  specialMode = false
): number[] {
  const totalBalls = stats.totalBalls || stats.numbers.length || TOTAL_BALLS;
  if (mode === 'equilibrado' || stats.totalDraws === 0) {
    return new Array<number>(totalBalls).fill(1.0);
  }

  const globalArr = stats.numbers.map((m) => m.globalFreq);
  const recentArr = stats.numbers.map((m) => m.recentFreq);
  const delayArr = stats.numbers.map((m) => m.delay);
  const useSpecialBoost = specialMode && stats.viradaDrawsCount > 0;
  const specialArr = stats.numbers.map((m) => m.viradaFreq);

  const normGlobal = minMaxNormalize(globalArr, 0.2, 1.0);
  const normRecent = minMaxNormalize(recentArr, 0.2, 1.0);
  const normDelay = minMaxNormalize(delayArr, 0.15, 1.0);
  const normSpecial = useSpecialBoost ? minMaxNormalize(specialArr, 0.2, 1.0) : [];
  const normSpecial01 = useSpecialBoost ? minMaxNormalize(specialArr, 0, 1) : [];

  if (mode === 'probabilidade') {
    const scores = stats.numbers.map((m) => m.probabilityScorePct);
    const norm01 = minMaxNormalize(scores, 0, 1);
    return norm01.map((v, i) => {
      const blended = useSpecialBoost ? 0.72 * v + 0.28 * normSpecial01[i] : v;
      return 0.12 + Math.pow(blended, 1.7) * (1.45 - 0.12);
    });
  }

  if (mode === 'hibrido') {
    return normGlobal.map((g, i) => {
      const base = 0.35 * g + 0.25 * normRecent[i] + 0.4 * normDelay[i];
      return useSpecialBoost ? 0.75 * base + 0.25 * normSpecial[i] : base;
    });
  }

  if (mode === 'quentes') {
    const raw = globalArr.map((_g, i) => {
      const base = 0.45 * normGlobal[i] + 0.55 * normRecent[i];
      return useSpecialBoost ? 0.75 * base + 0.25 * normSpecial[i] : base;
    });
    return minMaxNormalize(raw, 0.15, 1.2);
  }

  return minMaxNormalize(delayArr, 0.1, 1.25);
}

/**
 * Faixa de soma válida (P10–P90 real para aposta simples; escala hipergeométrica para múltiplas).
 */
export function getSumBounds(
  k: number,
  stats?: Pick<HistoricalStats, 'sumP10' | 'sumP90'> &
    Partial<Pick<HistoricalStats, 'lottery' | 'totalBalls' | 'drawnBalls'>>,
  lotteryArg?: LotteryType
): { min: number; max: number; mean: number; stdDev: number } {
  const lottery = lotteryArg ?? stats?.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);
  const N = spec.totalBalls; // 60 ou 80
  const D = spec.drawnBalls; // 6 ou 5

  const mean = k * ((N + 1) / 2);
  const populationVariance = (N * N - 1) / 12;
  const finitePopCorrection = (N - k) / (N - 1);
  const stdDev = Math.sqrt(k * populationVariance * finitePopCorrection);

  if (k === D && stats && stats.sumP10 > 0 && stats.sumP90 > stats.sumP10) {
    return {
      min: stats.sumP10,
      max: stats.sumP90,
      mean: Number(mean.toFixed(1)),
      stdDev: Number(stdDev.toFixed(1)),
    };
  }

  return {
    min: Math.floor(mean - 1.28 * stdDev),
    max: Math.ceil(mean + 1.28 * stdDev),
    mean: Number(mean.toFixed(1)),
    stdDev: Number(stdDev.toFixed(1)),
  };
}

export function getEvenOddBounds(
  k: number,
  lottery: LotteryType = 'megasena'
): { minEven: number; maxEven: number } {
  if (lottery === 'lotofacil') {
    const minPhysical = Math.max(0, k - 13);
    const maxPhysical = Math.min(12, k);
    return {
      minEven: Math.max(minPhysical, Math.floor(Number((0.35 * k).toFixed(6)))),
      maxEven: Math.min(maxPhysical, Math.ceil(Number((0.65 * k).toFixed(6)))),
    };
  }
  return {
    minEven: Math.floor(Number((0.3 * k).toFixed(6))),
    maxEven: Math.ceil(Number((0.7 * k).toFixed(6))),
  };
}

export function getMaxAllowedConsecutive(
  k: number,
  lottery: LotteryType = 'megasena'
): number {
  if (lottery === 'lotofacil') {
    return Math.max(5, k - 10);
  }
  return 2; // Mega-Sena e Quina: proíbe 3 ou mais consecutivos
}

export function getMaxPerRow(k: number, lottery: LotteryType = 'megasena'): number {
  if (lottery === 'lotofacil') {
    return k <= 17 ? 4 : 5;
  }
  return Math.max(3, Math.ceil(Number((0.4 * k).toFixed(6))));
}

export function getMinAbove31(k: number, lottery: LotteryType = 'megasena'): number {
  if (lottery === 'lotofacil') {
    return Math.ceil(Number((0.45 * k).toFixed(6))); // dezenas > 12 (fora de meses 01..12)
  }
  const ratio = lottery === 'quina' ? 0.55 : 0.45;
  return Math.ceil(Number((ratio * k).toFixed(6)));
}

export function getBaseMaxOverlap(k: number, lottery: LotteryType = 'megasena'): number {
  if (lottery === 'lotofacil') {
    return Math.min(k - 2, Math.ceil((k * k) / 25) + 1);
  }
  if (lottery === 'quina') {
    return k <= 6 ? 2 : k <= 8 ? 3 : 4;
  }
  return k <= 7 ? 3 : 4;
}

export function countMaxConsecutive(sorted: number[]): number {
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

export function countMaxRow(
  numbers: number[],
  gridRows = 8,
  gridCols = 10
): number {
  const counts = new Array<number>(Math.max(5, gridRows)).fill(0);
  for (const n of numbers) {
    const row = Math.floor((n - 1) / gridCols);
    if (row >= 0 && row < counts.length) {
      counts[row] += 1;
    }
  }
  return Math.max(...counts);
}

export function countOverlap(a: number[], b: number[]): number {
  let count = 0;
  let i = 0;
  let j = 0;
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

function hasHistoricalHitInside(mask: bigint, drawnMasks: bigint[]): boolean {
  for (let i = 0; i < drawnMasks.length; i++) {
    const drawMask = drawnMasks[i];
    if ((mask & drawMask) === drawMask) {
      return true;
    }
  }
  return false;
}

export function weightedSampleWithoutReplacement(
  candidates: number[],
  weights: number[],
  count: number,
  rng: () => number
): number[] {
  if (count <= 0) return [];
  if (count >= candidates.length) {
    return [...candidates].sort((a, b) => a - b);
  }

  const keyed = candidates.map((num, idx) => {
    const u = Math.max(1e-12, Math.min(1 - 1e-12, rng()));
    const w = Math.max(1e-6, weights[idx]);
    const key = Math.log(u) / w;
    return { num, key };
  });

  keyed.sort((a, b) => b.key - a.key);
  return keyed
    .slice(0, count)
    .map((item) => item.num)
    .sort((a, b) => a - b);
}

function evaluateGameMetrics(
  numbers: number[],
  gridRows: number,
  gridCols: number,
  antiSplitThreshold: number
) {
  let sum = 0;
  let evens = 0;
  let aboveThreshold = 0;
  for (const n of numbers) {
    sum += n;
    if (n % 2 === 0) evens += 1;
    if (n > antiSplitThreshold) aboveThreshold += 1;
  }
  return {
    sum,
    evens,
    odds: numbers.length - evens,
    above31: aboveThreshold,
    maxRowCount: countMaxRow(numbers, gridRows, gridCols),
    maxConsecutive: countMaxConsecutive(numbers),
  };
}

function validateConfig(config: GeneratorConfig, stats: HistoricalStats) {
  const lottery: LotteryType = config.lottery ?? stats.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);
  const totalBalls = spec.totalBalls;
  const { gamesCount, numbersPerGame: k, filters } = config;
  const fixed = Array.from(new Set(config.fixedNumbers)).sort((a, b) => a - b);
  const excluded = Array.from(new Set(config.excludedNumbers)).sort((a, b) => a - b);

  if (!Number.isInteger(gamesCount) || gamesCount < 1 || gamesCount > 50) {
    throw new Error('A quantidade de jogos deve estar entre 1 e 50.');
  }
  if (
    !Number.isInteger(k) ||
    k < spec.minNumbersPerGame ||
    k > spec.maxNumbersPerGame
  ) {
    throw new Error(
      `Na ${spec.name}, a quantidade de dezenas por jogo deve estar entre ${spec.minNumbersPerGame} e ${spec.maxNumbersPerGame}.`
    );
  }

  for (const n of [...fixed, ...excluded]) {
    if (!Number.isInteger(n) || n < 1 || n > totalBalls) {
      throw new Error(
        `Dezena inválida: ${n}. Na ${spec.name}, use números entre 01 e ${totalBalls}.`
      );
    }
  }

  const excludedSet = new Set(excluded);
  const overlap = fixed.filter((n) => excludedSet.has(n));
  if (overlap.length > 0) {
    throw new Error(
      `As dezenas ${overlap.map((n) => String(n).padStart(2, '0')).join(', ')} não podem estar fixas e excluídas ao mesmo tempo.`
    );
  }

  if (fixed.length > k) {
    throw new Error(
      `Você selecionou ${fixed.length} dezenas fixas, mas cada jogo tem apenas ${k} dezenas.`
    );
  }

  const availablePoolSize = totalBalls - excluded.length;
  if (availablePoolSize < k) {
    throw new Error(
      `Restaram apenas ${availablePoolSize} dezenas disponíveis após as exclusões, mas são necessárias ${k} por jogo.`
    );
  }

  if (fixed.length === k && gamesCount > 1) {
    throw new Error(
      'Com todas as dezenas do jogo fixadas, só é possível gerar 1 jogo único.'
    );
  }

  const pool = Array.from({ length: totalBalls }, (_, i) => i + 1).filter(
    (n) => !excludedSet.has(n)
  );
  const selectable = pool.filter((n) => !fixed.includes(n));
  const needed = k - fixed.length;

  const maxAllowedConsec = getMaxAllowedConsecutive(k, lottery);
  if (filters.noThreeConsecutive && countMaxConsecutive(fixed) > maxAllowedConsec) {
    throw new Error(
      `As dezenas fixas escolhidas já contêm mais de ${maxAllowedConsec} números consecutivos. Ajuste os fixos ou desative o filtro anti-sequência.`
    );
  }

  if (filters.maxPerRow) {
    const limit = getMaxPerRow(k, lottery);
    if (countMaxRow(fixed, spec.gridRows, spec.gridCols) > limit) {
      throw new Error(
        `As dezenas fixas ultrapassam o limite de ${limit} números na mesma linha do volante. Ajuste os fixos ou desative o filtro de linha.`
      );
    }
  }

  if (filters.antiPrizeSplit) {
    const minAbove = getMinAbove31(k, lottery);
    const threshold = spec.antiSplitThreshold;
    const fixedAbove = fixed.filter((n) => n > threshold).length;
    const selectableAbove = selectable.filter((n) => n > threshold).length;
    if (fixedAbove + Math.min(needed, selectableAbove) < minAbove) {
      throw new Error(
        `Impossível atingir pelo menos ${minAbove} dezenas acima de ${threshold} com os fixos/excluídos atuais.`
      );
    }
  }

  if (filters.evenOddBalance) {
    const { minEven, maxEven } = getEvenOddBounds(k, lottery);
    const fixedEvens = fixed.filter((n) => n % 2 === 0).length;
    const selectableEvens = selectable.filter((n) => n % 2 === 0).length;
    const selectableOdds = selectable.length - selectableEvens;
    const minPossibleEven = fixedEvens + Math.max(0, needed - selectableOdds);
    const maxPossibleEven = fixedEvens + Math.min(needed, selectableEvens);
    if (maxPossibleEven < minEven || minPossibleEven > maxEven) {
      throw new Error(
        `Impossível equilibrar pares/ímpares (${minEven} a ${maxEven} pares) com os fixos/excluídos atuais.`
      );
    }
  }

  const fixedMask = combinationToMask(fixed, totalBalls);
  const fixedHasHistoricalHit =
    fixed.length >= spec.drawnBalls &&
    hasHistoricalHitInside(fixedMask, stats.drawnMasks);

  return {
    lottery,
    spec,
    fixed,
    excluded,
    selectable,
    needed,
    fixedHasHistoricalHit,
  };
}

/**
 * Gera um bolão otimizado para Mega-Sena ou Quina.
 */
export function generateBolao(
  config: GeneratorConfig,
  stats: HistoricalStats
): GeneratedBolao {
  const rng = config.rng ?? Math.random;
  const k = config.numbersPerGame;
  const {
    lottery,
    spec,
    fixed,
    excluded,
    selectable,
    needed,
    fixedHasHistoricalHit,
  } = validateConfig(config, stats);

  const totalBalls = spec.totalBalls;
  const baseWeights = computeWeights(stats, config.weightMode, config.viradaMode);
  const usageCounts = new Array<number>(totalBalls).fill(0);
  const isEliteMode = config.weightMode === 'probabilidade';
  const alpha = isEliteMode ? ELITE_SET_COVER_ALPHA : SOFT_SET_COVER_ALPHA;
  const coveredPairs = new Set<number>();
  const coveredTriples = new Set<number>();

  const sumBounds = getSumBounds(k, stats, lottery);
  const evenOddBounds = getEvenOddBounds(k, lottery);
  const rowLimit = getMaxPerRow(k, lottery);
  const minAbove31 = getMinAbove31(k, lottery);
  const maxAllowedConsec = getMaxAllowedConsecutive(k, lottery);

  const baseOverlapLimit = config.customMaxOverlap
    ? Math.max(1, Math.min(k - 1, config.customMaxOverlap))
    : getBaseMaxOverlap(k, lottery);
  const effectiveBaseOverlap = Math.max(baseOverlapLimit, fixed.length);

  const games: GeneratedGame[] = [];
  const chosenKeys = new Set<string>();
  const relaxationNotes: string[] = [];
  let maxOverlapAchieved = 0;

  const RELAX_STEP_ATTEMPTS = 1200;
  const tournamentTarget = isEliteMode
    ? k >= 12 || config.gamesCount > 25
      ? 24
      : 50
    : 1;

  const computeNovelTupleGain = (nums: number[]): number => {
    const len = nums.length;
    let totalPairs = 0;
    let newPairs = 0;
    let totalTriples = 0;
    let newTriples = 0;

    for (let i = 0; i < len; i++) {
      const a = nums[i];
      for (let j = i + 1; j < len; j++) {
        const ab = a * 81 + nums[j];
        totalPairs += 1;
        if (!coveredPairs.has(ab)) newPairs += 1;

        if (len <= 12) {
          for (let m = j + 1; m < len; m++) {
            totalTriples += 1;
            if (!coveredTriples.has(ab * 81 + nums[m])) newTriples += 1;
          }
        }
      }
    }

    const pairRatio = totalPairs > 0 ? newPairs / totalPairs : 0;
    const tripleRatio = totalTriples > 0 ? newTriples / totalTriples : pairRatio;
    return 0.45 * pairRatio + 0.55 * tripleRatio;
  };

  for (let g = 0; g < config.gamesCount; g++) {
    let accepted: number[] | null = null;
    let acceptedMetrics: ReturnType<typeof evaluateGameMetrics> | null = null;
    let acceptedAffinity = 0;
    let bestTournamentScore = -1;
    let usedOverlapLimit = effectiveBaseOverlap;
    let relaxed = false;

    const maxOverlapCap = Math.max(effectiveBaseOverlap, k - 1);
    const startOverlap = config.filters.maxOverlap
      ? effectiveBaseOverlap
      : k - 1;

    for (
      let overlapLimit = startOverlap;
      overlapLimit <= maxOverlapCap && !accepted;
      overlapLimit++
    ) {
      const attemptsForStage =
        overlapLimit === startOverlap ? RELAX_STEP_ATTEMPTS : 900;
      let validInTournament = 0;

      for (let attempt = 0; attempt < attemptsForStage; attempt++) {
        const dynamicWeights = selectable.map((num) => {
          const base = baseWeights[num - 1];
          const uses = usageCounts[num - 1];
          return base / (1 + alpha * uses);
        });

        const sampled = weightedSampleWithoutReplacement(
          selectable,
          dynamicWeights,
          needed,
          rng
        );
        const candidate = [...fixed, ...sampled].sort((a, b) => a - b);
        const key = combinationKey(candidate);
        if (chosenKeys.has(key)) continue;

        const metrics = evaluateGameMetrics(
          candidate,
          spec.gridRows,
          spec.gridCols,
          spec.antiSplitThreshold
        );

        if (config.filters.sumRange) {
          if (metrics.sum < sumBounds.min || metrics.sum > sumBounds.max) continue;
        }
        if (config.filters.evenOddBalance) {
          if (
            metrics.evens < evenOddBounds.minEven ||
            metrics.evens > evenOddBounds.maxEven
          ) {
            continue;
          }
        }
        if (
          config.filters.noThreeConsecutive &&
          metrics.maxConsecutive > maxAllowedConsec
        ) {
          continue;
        }
        if (config.filters.maxPerRow && metrics.maxRowCount > rowLimit) {
          continue;
        }
        if (config.filters.antiPrizeSplit && metrics.above31 < minAbove31) {
          continue;
        }
        if (config.filters.blockHistorical && !fixedHasHistoricalHit) {
          if (k === spec.drawnBalls) {
            if (stats.drawnCombinations.has(key)) continue;
          } else {
            const mask = combinationToMask(candidate, totalBalls);
            if (hasHistoricalHitInside(mask, stats.drawnMasks)) continue;
          }
        }

        if (config.filters.maxOverlap && games.length > 0) {
          let violatesOverlap = false;
          for (let prev = 0; prev < games.length; prev++) {
            if (countOverlap(candidate, games[prev].dezenas) > overlapLimit) {
              violatesOverlap = true;
              break;
            }
          }
          if (violatesOverlap) continue;
        }

        if (!isEliteMode) {
          accepted = candidate;
          acceptedMetrics = metrics;
          acceptedAffinity = computeGameAffinityScore(
            candidate,
            stats,
            config.viradaMode
          );
          usedOverlapLimit = overlapLimit;
          relaxed = config.filters.maxOverlap && overlapLimit > effectiveBaseOverlap;
          break;
        }

        const affinity = computeGameAffinityScore(
          candidate,
          stats,
          config.viradaMode
        );
        const novelGain =
          games.length === 0 ? 1.0 : computeNovelTupleGain(candidate);
        const tournamentScore = 0.65 * (affinity / 100) + 0.35 * novelGain;

        validInTournament += 1;
        if (tournamentScore > bestTournamentScore) {
          bestTournamentScore = tournamentScore;
          accepted = candidate;
          acceptedMetrics = metrics;
          acceptedAffinity = affinity;
          usedOverlapLimit = overlapLimit;
          relaxed = config.filters.maxOverlap && overlapLimit > effectiveBaseOverlap;
        }

        if (validInTournament >= tournamentTarget) {
          break;
        }
      }
    }

    if (!accepted) {
      for (let attempt = 0; attempt < 2500; attempt++) {
        const dynamicWeights = selectable.map((num) => {
          const base = baseWeights[num - 1];
          const uses = usageCounts[num - 1];
          return base / (1 + alpha * uses);
        });

        const sampled = weightedSampleWithoutReplacement(
          selectable,
          dynamicWeights,
          needed,
          rng
        );
        const candidate = [...fixed, ...sampled].sort((a, b) => a - b);
        const key = combinationKey(candidate);
        if (chosenKeys.has(key)) continue;

        const metrics = evaluateGameMetrics(
          candidate,
          spec.gridRows,
          spec.gridCols,
          spec.antiSplitThreshold
        );
        if (
          config.filters.noThreeConsecutive &&
          metrics.maxConsecutive > maxAllowedConsec
        ) {
          continue;
        }
        if (config.filters.antiPrizeSplit && metrics.above31 < minAbove31) {
          continue;
        }
        if (config.filters.evenOddBalance) {
          if (
            metrics.evens < evenOddBounds.minEven ||
            metrics.evens > evenOddBounds.maxEven
          ) {
            continue;
          }
        }
        if (config.filters.blockHistorical && !fixedHasHistoricalHit) {
          if (k === spec.drawnBalls && stats.drawnCombinations.has(key)) continue;
        }

        accepted = candidate;
        acceptedMetrics = metrics;
        acceptedAffinity = computeGameAffinityScore(
          candidate,
          stats,
          config.viradaMode
        );
        usedOverlapLimit = k - 1;
        relaxed = true;
        break;
      }
    }

    if (!accepted || !acceptedMetrics) {
      throw new Error(
        `Não foi possível gerar o jogo #${g + 1} respeitando as restrições atuais. Tente relaxar algum filtro ou reduzir as dezenas fixas/excluídas.`
      );
    }

    chosenKeys.add(combinationKey(accepted));
    for (const n of accepted) {
      usageCounts[n - 1] += 1;
    }

    if (isEliteMode) {
      for (let i = 0; i < accepted.length; i++) {
        for (let j = i + 1; j < accepted.length; j++) {
          const ab = accepted[i] * 81 + accepted[j];
          coveredPairs.add(ab);
          if (accepted.length <= 12) {
            for (let m = j + 1; m < accepted.length; m++) {
              coveredTriples.add(ab * 81 + accepted[m]);
            }
          }
        }
      }
    }

    let maxOv = 0;
    for (const prev of games) {
      const ov = countOverlap(accepted, prev.dezenas);
      if (ov > maxOv) maxOv = ov;
      if (ov > prev.maxOverlapWithOthers) prev.maxOverlapWithOthers = ov;
    }
    if (maxOv > maxOverlapAchieved) maxOverlapAchieved = maxOv;

    if (relaxed) {
      relaxationNotes.push(
        `Jogo ${String(g + 1).padStart(2, '0')}: limite de sobreposição relaxado para até ${usedOverlapLimit} dezenas em comum.`
      );
    }

    games.push({
      id: `game-${g + 1}-${accepted.join('-')}`,
      index: g + 1,
      dezenas: accepted,
      sum: acceptedMetrics.sum,
      evens: acceptedMetrics.evens,
      odds: acceptedMetrics.odds,
      above31: acceptedMetrics.above31,
      maxRowCount: acceptedMetrics.maxRowCount,
      maxConsecutive: acceptedMetrics.maxConsecutive,
      maxOverlapWithOthers: maxOv,
      relaxedOverlapUsed: usedOverlapLimit,
      usedFallbackRelaxation: relaxed,
      affinityScorePct: acceptedAffinity,
    });
  }

  const coverageCount = usageCounts.filter((c) => c > 0).length;
  const trevosPerGame =
    lottery === 'maismilionaria'
      ? Math.max(2, Math.min(6, Math.floor(config.trevosPerGame ?? 2)))
      : 2;

  // Sorteio ponderado dos Trevos para a +Milionária (com penalização de repetição para cobrir pares)
  if (lottery === 'maismilionaria') {
    const fixedT = Array.from(new Set(config.fixedTrevos ?? []))
      .filter((t) => t >= 1 && t <= 6)
      .slice(0, trevosPerGame);
    const exclT = new Set((config.excludedTrevos ?? []).filter((t) => !fixedT.includes(t)));
    const poolT = [1, 2, 3, 4, 5, 6].filter((t) => !fixedT.includes(t) && !exclT.has(t));
    const neededT = Math.max(0, Math.min(poolT.length, trevosPerGame - fixedT.length));
    const trevoBaseW = [1, 2, 3, 4, 5, 6].map((t) => {
      if (config.weightMode === 'equilibrado') return 1.0;
      const m = stats.trevoStats?.[t - 1];
      if (!m) return 1.0;
      if (config.weightMode === 'atrasados') return 0.5 + m.delay * 0.25;
      if (config.weightMode === 'quentes') return 0.5 + m.globalFreq * 0.08 + m.recentFreq * 0.12;
      return 0.7 + m.appearanceRatePct * 0.02 + m.delay * 0.12;
    });
    const trevoUsage = new Array<number>(6).fill(0);
    games.forEach((game) => {
      const dynW = poolT.map((t) => trevoBaseW[t - 1] / (1 + 0.75 * trevoUsage[t - 1]));
      const picked = weightedSampleWithoutReplacement(poolT, dynW, neededT, rng);
      const finalT = [...fixedT, ...picked].sort((a, b) => a - b);
      for (const t of finalT) trevoUsage[t - 1] += 1;
      game.trevos = finalT;
    });
  }

  const priceRule = getPriceRule(k, lottery, trevosPerGame);
  const totalCost = priceRule.price * games.length;
  const rawQuotas = config.quotasCount ?? Math.min(priceRule.maxQuotas, 6);
  const quotasCount = Math.max(1, Math.min(100, rawQuotas));
  const costPerQuota = totalCost / quotasCount;

  const { rng: _ignoredRng, ...serializableConfig } = config;
  void _ignoredRng;

  const defaultName = config.viradaMode
    ? `Bolão ${spec.specialName} 2026 (${games.length}x ${k} dez.)`
    : `Bolão ${spec.name} (${games.length}x ${k} dez.)`;

  return {
    id: `bolao-${lottery}-${Date.now()}-${Math.floor(rng() * 10000)}`,
    name: config.name?.trim() || defaultName,
    createdAt: new Date().toISOString(),
    config: {
      ...serializableConfig,
      lottery,
      fixedNumbers: fixed,
      excludedNumbers: excluded,
      quotasCount,
    },
    games,
    coverageCount,
    heatmap: usageCounts,
    totalCost,
    quotasCount,
    costPerQuota,
    maxOverlapAllowedBase: effectiveBaseOverlap,
    maxOverlapAchieved,
    relaxationNotes,
    statsSourceLabel: `${stats.totalDraws} concursos analisados`,
  };
}

/**
 * Recalcula métricas individuais e globais de um bolão após edição manual de dezenas,
 * travamento ou troca de jogos.
 */
export function recomputeBolaoMetrics(
  bolao: GeneratedBolao,
  stats?: HistoricalStats
): GeneratedBolao {
  const lottery: LotteryType = bolao.config.lottery ?? stats?.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);
  const heatmap = new Array<number>(spec.totalBalls).fill(0);
  let totalCost = 0;

  const updatedGames: GeneratedGame[] = bolao.games.map((g, idx) => {
    const dezenas = Array.from(new Set(g.dezenas))
      .filter((n) => n >= 1 && n <= spec.totalBalls)
      .sort((a, b) => a - b);
    const m = evaluateGameMetrics(
      dezenas,
      spec.gridRows,
      spec.gridCols,
      spec.antiSplitThreshold
    );
    for (const n of dezenas) {
      heatmap[n - 1] += 1;
    }
    totalCost += getPriceRule(
      dezenas.length,
      lottery,
      lottery === 'maismilionaria' ? g.trevos?.length ?? bolao.config.trevosPerGame ?? 2 : 2
    ).price;
    const affinityScorePct =
      stats && stats.lottery === lottery
        ? computeGameAffinityScore(dezenas, stats, bolao.config.viradaMode)
        : g.affinityScorePct;

    return {
      ...g,
      index: idx + 1,
      dezenas,
      sum: m.sum,
      evens: m.evens,
      odds: m.odds,
      above31: m.above31,
      maxRowCount: m.maxRowCount,
      maxConsecutive: m.maxConsecutive,
      maxOverlapWithOthers: 0,
      affinityScorePct,
    };
  });

  let maxOverlapAchieved = 0;
  for (let i = 0; i < updatedGames.length; i++) {
    for (let j = i + 1; j < updatedGames.length; j++) {
      const ov = countOverlap(updatedGames[i].dezenas, updatedGames[j].dezenas);
      if (ov > updatedGames[i].maxOverlapWithOthers) {
        updatedGames[i].maxOverlapWithOthers = ov;
      }
      if (ov > updatedGames[j].maxOverlapWithOthers) {
        updatedGames[j].maxOverlapWithOthers = ov;
      }
      if (ov > maxOverlapAchieved) maxOverlapAchieved = ov;
    }
  }

  const coverageCount = heatmap.filter((c) => c > 0).length;
  const quotasCount = Math.max(1, bolao.quotasCount);
  const costPerQuota = totalCost / quotasCount;

  return {
    ...bolao,
    games: updatedGames,
    coverageCount,
    heatmap,
    totalCost,
    costPerQuota,
    maxOverlapAchieved,
  };
}

function sampleReplacementGame(
  bolao: GeneratedBolao,
  stats: HistoricalStats,
  otherGames: GeneratedGame[],
  targetK: number,
  rng: () => number
): number[] {
  const lottery: LotteryType = bolao.config.lottery ?? stats.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);
  const excludedSet = new Set(bolao.config.excludedNumbers ?? []);
  const fixed = (bolao.config.fixedNumbers ?? []).filter(
    (n) => n >= 1 && n <= spec.totalBalls && !excludedSet.has(n)
  );
  const fixedClamped = fixed.slice(0, targetK);
  const fixedSet = new Set(fixedClamped);
  const selectable = Array.from({ length: spec.totalBalls }, (_, i) => i + 1).filter(
    (n) => !excludedSet.has(n) && !fixedSet.has(n)
  );
  const needed = Math.max(0, targetK - fixedClamped.length);
  const baseWeights = computeWeights(
    stats,
    bolao.config.weightMode,
    bolao.config.viradaMode
  );
  const usage = new Array<number>(spec.totalBalls).fill(0);
  const otherKeys = new Set<string>();
  for (const og of otherGames) {
    otherKeys.add(combinationKey(og.dezenas));
    for (const n of og.dezenas) usage[n - 1] += 1;
  }

  const filters = bolao.config.filters;
  const sumBounds = getSumBounds(targetK, stats, lottery);
  const eoBounds = getEvenOddBounds(targetK, lottery);
  const rowLimit = getMaxPerRow(targetK, lottery);
  const minAbove = getMinAbove31(targetK, lottery);
  const maxConsec = getMaxAllowedConsecutive(targetK, lottery);
  const baseOverlap = Math.max(
    getBaseMaxOverlap(targetK, lottery),
    fixedClamped.length
  );

  for (let pass = 0; pass < 3; pass++) {
    const strictFilters = pass === 0;
    const overlapLimit = pass === 0 ? baseOverlap : pass === 1 ? baseOverlap + 1 : targetK - 1;
    let best: number[] | null = null;
    let bestAffinity = -1;
    const tries = bolao.config.weightMode === 'probabilidade' ? 300 : 120;

    for (let attempt = 0; attempt < tries; attempt++) {
      const weights = selectable.map(
        (num) => baseWeights[num - 1] / (1 + 0.65 * usage[num - 1])
      );
      const sampled = weightedSampleWithoutReplacement(
        selectable,
        weights,
        needed,
        rng
      );
      const candidate = [...fixedClamped, ...sampled].sort((a, b) => a - b);
      const key = combinationKey(candidate);
      if (otherKeys.has(key)) continue;

      const m = evaluateGameMetrics(
        candidate,
        spec.gridRows,
        spec.gridCols,
        spec.antiSplitThreshold
      );
      if (strictFilters) {
        if (filters.sumRange && (m.sum < sumBounds.min || m.sum > sumBounds.max)) continue;
        if (
          filters.evenOddBalance &&
          (m.evens < eoBounds.minEven || m.evens > eoBounds.maxEven)
        ) {
          continue;
        }
        if (filters.noThreeConsecutive && m.maxConsecutive > maxConsec) continue;
        if (filters.maxPerRow && m.maxRowCount > rowLimit) continue;
        if (filters.antiPrizeSplit && m.above31 < minAbove) continue;
        if (
          filters.blockHistorical &&
          targetK === spec.drawnBalls &&
          stats.drawnCombinations.has(key)
        ) {
          continue;
        }
      }
      if (
        filters.maxOverlap &&
        otherGames.some((og) => countOverlap(candidate, og.dezenas) > overlapLimit)
      ) {
        continue;
      }

      const aff = computeGameAffinityScore(candidate, stats, bolao.config.viradaMode);
      if (aff > bestAffinity) {
        bestAffinity = aff;
        best = candidate;
      }
      if (bolao.config.weightMode !== 'probabilidade' && best) {
        return best;
      }
    }
    if (best) return best;
  }

  // Fallback seguro para sempre retornar uma combinação distinta
  const sampled = weightedSampleWithoutReplacement(
    selectable,
    selectable.map((n) => baseWeights[n - 1]),
    needed,
    rng
  );
  return [...fixedClamped, ...sampled].sort((a, b) => a - b);
}

/**
 * Regera apenas 1 jogo específico de um bolão, mantendo todos os demais intactos.
 */
export function regenerateSingleGame(
  bolao: GeneratedBolao,
  gameId: string,
  stats: HistoricalStats,
  rng: () => number = Math.random
): GeneratedBolao {
  const target = bolao.games.find((g) => g.id === gameId);
  if (!target) return bolao;

  const others = bolao.games.filter((g) => g.id !== gameId);
  const replacement = sampleReplacementGame(
    bolao,
    stats,
    others,
    target.dezenas.length,
    rng
  );

  const nextGames = bolao.games.map((g) =>
    g.id === gameId
      ? {
          ...g,
          id: `game-${g.index}-${replacement.join('-')}-${Math.floor(rng() * 1000)}`,
          dezenas: replacement,
          locked: false,
        }
      : g
  );

  return recomputeBolaoMetrics({ ...bolao, games: nextGames }, stats);
}

/**
 * Regera todos os jogos destravados (`!locked`) de um bolão, preservando os travados.
 */
export function regenerateUnlockedGames(
  bolao: GeneratedBolao,
  stats: HistoricalStats,
  rng: () => number = Math.random
): GeneratedBolao {
  const lockedGames = bolao.games.filter((g) => g.locked);
  const accumulator: GeneratedGame[] = [...lockedGames];
  const nextGames: GeneratedGame[] = bolao.games.map((g) => {
    if (g.locked) return g;
    const replacement = sampleReplacementGame(
      bolao,
      stats,
      accumulator,
      g.dezenas.length,
      rng
    );
    const updated: GeneratedGame = {
      ...g,
      id: `game-${g.index}-${replacement.join('-')}-${Math.floor(rng() * 1000)}`,
      dezenas: replacement,
    };
    accumulator.push(updated);
    return updated;
  });

  return recomputeBolaoMetrics({ ...bolao, games: nextGames }, stats);
}
