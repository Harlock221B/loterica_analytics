import { combinations, getLotterySpec } from './bolaoRules';
import type {
  BolaoProbabilityAnalysis,
  GameProbabilityReport,
  GeneratedBolao,
  HistoricalStats,
  LotteryType,
  SingleGameHitProbabilities,
} from './types';

export const TOTAL_SENAS_UNIVERSE = 50_063_860; // C(60, 6)
export const TOTAL_QUINA_UNIVERSE = 24_040_016; // C(80, 5)
export const TOTAL_LOTOFACIL_UNIVERSE = 3_268_760; // C(25, 15)
export const TOTAL_MAISMILIONARIA_UNIVERSE = 238_360_500; // C(50, 6) * C(6, 2)
export const TOTAL_QUADS_UNIVERSE = 487_635; // C(60, 4)
export const TOTAL_TRIPLES_UNIVERSE = 34_220; // C(60, 3)
export const TOTAL_PAIRS_UNIVERSE = 1_770; // C(60, 2)

export function numbersToBitTriple(dezenas: number[]): [number, number, number] {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < dezenas.length; i++) {
    const n = dezenas[i];
    if (n >= 1 && n <= 30) {
      b0 |= 1 << (n - 1);
    } else if (n >= 31 && n <= 60) {
      b1 |= 1 << (n - 31);
    } else if (n >= 61 && n <= 90) {
      b2 |= 1 << (n - 61);
    }
  }
  return [b0 >>> 0, b1 >>> 0, b2 >>> 0];
}

export function popcount32(x: number): number {
  let v = x >>> 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function calculateSingleGameHitProbabilities(
  k: number,
  lottery: LotteryType = 'megasena',
  trevosK = 2
): SingleGameHitProbabilities {
  const spec = getLotterySpec(lottery);
  const N = spec.totalBalls; // 60, 80, 25 ou 50
  const D = spec.drawnBalls; // 6, 5, 15 ou 6
  const universe = combinations(N, D);
  const clampedK = Math.max(spec.minNumbersPerGame, Math.min(20, Math.floor(k)));
  const exact: number[] = [];

  for (let h = 0; h <= D; h++) {
    const prob = (combinations(clampedK, h) * combinations(N - clampedK, D - h)) / universe;
    exact.push(prob);
  }

  if (lottery === 'maismilionaria') {
    const safeT = Math.max(2, Math.min(6, Math.floor(trevosK)));
    const pTrevo2 = combinations(safeT, 2) / 15; // C(6,2) = 15
    const pTrevo1 = (combinations(safeT, 1) * combinations(6 - safeT, 1)) / 15;
    const pTrevo1Plus = pTrevo2 + pTrevo1;
    const sena6 = (exact[6] ?? 0) * pTrevo2; // 6+2 (prêmio principal)
    const quina5Plus = (exact[5] ?? 0) + (exact[6] ?? 0);
    const quadra4Plus = (exact[4] ?? 0) + quina5Plus;
    const terno3Plus = (exact[3] ?? 0) * pTrevo1Plus + quadra4Plus;
    const officialPrizePlus =
      (exact[6] ?? 0) +
      (exact[5] ?? 0) +
      (exact[4] ?? 0) +
      ((exact[3] ?? 0) + (exact[2] ?? 0)) * pTrevo1Plus;
    return {
      lottery,
      k: clampedK,
      exact,
      duque2Plus: officialPrizePlus,
      terno3Plus,
      quadra4Plus,
      quina5Plus,
      sena6,
      officialPrizePlus,
    };
  }

  if (lottery === 'lotofacil') {
    const officialPrizePlus =
      (exact[11] ?? 0) +
      (exact[12] ?? 0) +
      (exact[13] ?? 0) +
      (exact[14] ?? 0) +
      (exact[15] ?? 0);
    return {
      lottery,
      k: clampedK,
      exact,
      duque2Plus: 1,
      terno3Plus: 1,
      quadra4Plus: 1,
      quina5Plus: 1,
      sena6: exact[15] ?? 0,
      officialPrizePlus,
    };
  }

  const sena6 = D >= 6 ? exact[6] ?? 0 : 0;
  const quina5Plus = (exact[5] ?? 0) + sena6;
  const quadra4Plus = (exact[4] ?? 0) + quina5Plus;
  const terno3Plus = (exact[3] ?? 0) + quadra4Plus;
  const duque2Plus = (exact[2] ?? 0) + terno3Plus;

  return {
    lottery,
    k: clampedK,
    exact,
    duque2Plus,
    terno3Plus,
    quadra4Plus,
    quina5Plus,
    sena6,
    officialPrizePlus: lottery === 'quina' ? duque2Plus : quadra4Plus,
  };
}

export function formatProbabilityPct(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0,00%';
  if (pct >= 10) return `${pct.toFixed(1).replace('.', ',')}%`;
  if (pct >= 1) return `${pct.toFixed(2).replace('.', ',')}%`;
  if (pct >= 0.01) return `${pct.toFixed(3).replace('.', ',')}%`;
  if (pct >= 0.0001) return `${pct.toFixed(5).replace('.', ',')}%`;
  return `${pct.toFixed(7).replace('.', ',')}%`;
}

export function formatOddsOneIn(prob: number): string {
  if (!Number.isFinite(prob) || prob <= 0) return '—';
  const oneIn = Math.max(1, Math.round(1 / prob));
  return `1 em ${oneIn.toLocaleString('pt-BR')}`;
}

export function computeGameAffinityScore(
  dezenas: number[],
  stats: HistoricalStats,
  specialMode = false
): number {
  const k = dezenas.length;
  if (k === 0) return 0;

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
  const numberFactor = Math.max(0, Math.min(1, sumNumScore / k));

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
    const q = (row < halfRows ? 0 : 2) + (col < halfCols ? 0 : 1);
    quadrants[q] += 1;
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
  const calibrated = Math.max(45.0, Math.min(99.2, 42 + raw * 62));
  return Number(calibrated.toFixed(1));
}

function addPairsFromGame(dezenas: number[], set: Set<number>): void {
  const k = dezenas.length;
  for (let i = 0; i < k; i++) {
    const a = dezenas[i];
    for (let j = i + 1; j < k; j++) {
      set.add(a * 81 + dezenas[j]);
    }
  }
}

function addTriplesFromGame(dezenas: number[], set: Set<number>): void {
  const k = dezenas.length;
  if (k > 12) return;
  for (let i = 0; i < k; i++) {
    const a = dezenas[i];
    for (let j = i + 1; j < k; j++) {
      const ab = a * 81 + dezenas[j];
      for (let m = j + 1; m < k; m++) {
        set.add(ab * 81 + dezenas[m]);
      }
    }
  }
}

function addQuadsFromGame(dezenas: number[], set: Set<number>): void {
  const k = dezenas.length;
  if (k > 12) return;
  for (let i = 0; i < k; i++) {
    const a = dezenas[i];
    for (let j = i + 1; j < k; j++) {
      const ab = a * 81 + dezenas[j];
      for (let m = j + 1; m < k; m++) {
        const abc = ab * 81 + dezenas[m];
        for (let r = m + 1; r < k; r++) {
          set.add(abc * 81 + dezenas[r]);
        }
      }
    }
  }
}

function countIntersectionSize(a: number[], b: number[]): number {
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

export function analyzeBolaoProbabilities(
  bolao: GeneratedBolao,
  stats: HistoricalStats
): BolaoProbabilityAnalysis {
  const lottery: LotteryType = bolao.config.lottery ?? stats.lottery ?? 'megasena';
  const spec = getLotterySpec(lottery);
  const N = spec.totalBalls;
  const D = spec.drawnBalls;
  const mainUniverse = combinations(N, D);
  const quadsUniverse = combinations(N, 4);
  const triplesUniverse = combinations(N, 3);
  const pairsUniverse = combinations(N, 2);

  const games = bolao.games;
  const totalGames = games.length;
  const k = bolao.config.numbersPerGame;
  const trevosK = bolao.config.trevosPerGame ?? 2;
  const singleProb = calculateSingleGameHitProbabilities(k, lottery, trevosK);
  const effectiveMainUniverse =
    lottery === 'maismilionaria' ? TOTAL_MAISMILIONARIA_UNIVERSE : mainUniverse;

  const pairsSet = new Set<number>();
  const triplesSet = new Set<number>();
  const quadsSet = new Set<number>();

  let totalPairSlots = 0;
  let totalTripleSlots = 0;
  let totalQuadSlots = 0;
  let rawMainSlots = 0;
  let approxOverlapMain = 0;

  for (let i = 0; i < totalGames; i++) {
    const d = games[i].dezenas;
    const len = d.length;
    totalPairSlots += combinations(len, 2);
    totalTripleSlots += combinations(len, 3);
    totalQuadSlots += combinations(len, 4);
    rawMainSlots += combinations(len, D);

    addPairsFromGame(d, pairsSet);
    if (lottery !== 'lotofacil') {
      addTriplesFromGame(d, triplesSet);
      addQuadsFromGame(d, quadsSet);
    }

    if (len >= D) {
      for (let j = i + 1; j < totalGames; j++) {
        const overlap = countIntersectionSize(d, games[j].dezenas);
        if (overlap >= D) {
          approxOverlapMain += combinations(overlap, D);
        }
      }
    }
  }

  const uniquePairs = pairsSet.size;
  const uniqueTriples =
    lottery === 'lotofacil' || k > 12
      ? Math.min(triplesUniverse, totalTripleSlots)
      : triplesSet.size;
  const uniqueQuads =
    lottery === 'lotofacil' || k > 12
      ? Math.min(quadsUniverse, totalQuadSlots)
      : quadsSet.size;
  const uniqueMain = Math.min(
    mainUniverse,
    Math.max(totalGames > 0 ? 1 : 0, rawMainSlots - approxOverlapMain)
  );

  const ternoCoverageEfficiencyPct =
    totalTripleSlots > 0
      ? Number(Math.min(100, (uniqueTriples / totalTripleSlots) * 100).toFixed(1))
      : 0;
  const quadraCoverageEfficiencyPct =
    lottery === 'lotofacil'
      ? Number(Math.min(100, (uniquePairs / Math.max(1, pairsUniverse)) * 100).toFixed(1))
      : totalQuadSlots > 0
      ? Number(Math.min(100, (uniqueQuads / totalQuadSlots) * 100).toFixed(1))
      : totalGames > 0
      ? 100
      : 0;

  // Probabilidades matemáticas
  const mathMainProb =
    lottery === 'maismilionaria'
      ? Math.min(1, totalGames * singleProb.sena6)
      : uniqueMain / effectiveMainUniverse;
  let mathSena6Prob = 0;
  let mathQuina5PlusProb = 0;
  let mathQuadra4PlusProb = 0;
  let mathTerno3PlusProb = 0;
  let mathDuque2PlusProb = 0;
  let mathOfficialPrizeProb = 0;

  let mathLoto12PlusPct: number | undefined;
  let mathLoto13PlusPct: number | undefined;
  let mathLoto14PlusPct: number | undefined;
  let mathLoto15Pct: number | undefined;
  let mathLoto12Odds: string | undefined;
  let mathLoto13Odds: string | undefined;
  let mathLoto14Odds: string | undefined;
  let mathLoto15Odds: string | undefined;

  if (lottery === 'lotofacil') {
    const p11 = singleProb.officialPrizePlus;
    const p12 = (singleProb.exact[12] ?? 0) + (singleProb.exact[13] ?? 0) + (singleProb.exact[14] ?? 0) + (singleProb.exact[15] ?? 0);
    const p13 = (singleProb.exact[13] ?? 0) + (singleProb.exact[14] ?? 0) + (singleProb.exact[15] ?? 0);
    const p14 = (singleProb.exact[14] ?? 0) + (singleProb.exact[15] ?? 0);
    const p15 = mathMainProb;

    const effFactor = totalGames > 0 ? Math.max(0.6, uniquePairs / Math.max(1, totalPairSlots)) : 1;
    const b11 = Math.min(1, 1 - Math.pow(1 - p11, Math.max(0, totalGames * effFactor)));
    const b12 = Math.min(1, 1 - Math.pow(1 - p12, Math.max(0, totalGames * effFactor)));
    const b13 = Math.min(1, 1 - Math.pow(1 - p13, Math.max(0, totalGames)));
    const b14 = Math.min(1, 1 - Math.pow(1 - p14, Math.max(0, totalGames)));

    mathOfficialPrizeProb = b11;
    mathSena6Prob = p15;
    mathLoto12PlusPct = b12 * 100;
    mathLoto13PlusPct = b13 * 100;
    mathLoto14PlusPct = b14 * 100;
    mathLoto15Pct = p15 * 100;
    mathLoto12Odds = formatOddsOneIn(b12);
    mathLoto13Odds = formatOddsOneIn(b13);
    mathLoto14Odds = formatOddsOneIn(b14);
    mathLoto15Odds = formatOddsOneIn(p15);
  } else {
    const effectiveQuadGames =
      totalGames * (totalQuadSlots > 0 ? uniqueQuads / totalQuadSlots : 1);
    const effectiveTripleGames =
      totalGames * (totalTripleSlots > 0 ? uniqueTriples / totalTripleSlots : 1);
    const effectivePairGames =
      totalGames * (totalPairSlots > 0 ? uniquePairs / totalPairSlots : 1);

    mathSena6Prob =
      lottery === 'megasena' || lottery === 'maismilionaria' ? mathMainProb : 0;
    mathQuina5PlusProb =
      lottery === 'quina'
        ? mathMainProb
        : Math.min(
            1,
            Math.max(
              mathSena6Prob,
              1 - Math.pow(1 - singleProb.quina5Plus, Math.max(0, totalGames))
            )
          );
    mathQuadra4PlusProb = Math.min(
      1,
      Math.max(
        mathQuina5PlusProb,
        1 - Math.pow(1 - singleProb.quadra4Plus, Math.max(0, effectiveQuadGames))
      )
    );
    mathTerno3PlusProb = Math.min(
      1,
      Math.max(
        mathQuadra4PlusProb,
        1 - Math.pow(1 - singleProb.terno3Plus, Math.max(0, effectiveTripleGames))
      )
    );
    mathDuque2PlusProb = Math.min(
      1,
      Math.max(
        mathTerno3PlusProb,
        1 - Math.pow(1 - singleProb.duque2Plus, Math.max(0, effectivePairGames))
      )
    );
    mathOfficialPrizeProb =
      lottery === 'quina' || lottery === 'maismilionaria'
        ? mathDuque2PlusProb
        : mathQuadra4PlusProb;
  }

  // Backtest histórico bitwise (90 bits)
  const totalDraws = stats.totalDraws;
  const gameBits = games.map((g) => numbersToBitTriple(g.dezenas));

  const perGameHitA = new Int32Array(totalGames); // 2+ (Mega/Quina) ou 11+ (Lotofácil)
  const perGameHitB = new Int32Array(totalGames); // 3+ (Mega/Quina) ou 12+ (Lotofácil)
  const perGameHitC = new Int32Array(totalGames); // 4+ (Mega/Quina) ou 13+ (Lotofácil)
  const perGameMax = new Int32Array(totalGames);
  const perGameBestConc = new Array<number | null>(totalGames).fill(null);

  let histACount = 0;
  let histBCount = 0;
  let histCCount = 0;
  let historicalTotalQuadras = 0;
  let historicalTotalQuinas = 0;
  let historicalTotalSenas = 0;
  let lotoTotal11 = 0;
  let lotoTotal12 = 0;
  let lotoTotal13 = 0;
  let lotoTotal14 = 0;
  let lotoTotal15 = 0;
  let bestHits = 0;
  let bestConcurso: number | null = null;

  const drawBitTriples = stats.drawBitTriples;
  const hasBitTriples = drawBitTriples && drawBitTriples.length >= totalDraws * 3;
  const tA = lottery === 'lotofacil' ? 11 : 2;
  const tB = lottery === 'lotofacil' ? 12 : 3;
  const tC = lottery === 'lotofacil' ? 13 : 4;

  if (hasBitTriples && totalDraws > 0 && totalGames > 0) {
    for (let dIdx = 0; dIdx < totalDraws; dIdx++) {
      const base = dIdx * 3;
      const d0 = drawBitTriples[base];
      const d1 = drawBitTriples[base + 1];
      const d2 = drawBitTriples[base + 2];
      let maxHitInDraw = 0;

      for (let gIdx = 0; gIdx < totalGames; gIdx++) {
        const [g0, g1, g2] = gameBits[gIdx];
        const hits =
          popcount32(d0 & g0) + popcount32(d1 & g1) + popcount32(d2 & g2);

        if (hits >= tA) perGameHitA[gIdx] += 1;
        if (hits >= tB) perGameHitB[gIdx] += 1;
        if (hits >= tC) perGameHitC[gIdx] += 1;

        if (lottery === 'lotofacil') {
          if (hits === 11) lotoTotal11 += 1;
          else if (hits === 12) lotoTotal12 += 1;
          else if (hits === 13) lotoTotal13 += 1;
          else if (hits === 14) lotoTotal14 += 1;
          else if (hits === 15) lotoTotal15 += 1;
        } else if (hits >= 4) {
          if (hits === 4) historicalTotalQuadras += 1;
          else if (hits === 5) historicalTotalQuinas += 1;
          else if (hits === 6) historicalTotalSenas += 1;
        }

        if (hits > perGameMax[gIdx]) {
          perGameMax[gIdx] = hits;
          perGameBestConc[gIdx] = dIdx + 1;
        }
        if (hits > maxHitInDraw) {
          maxHitInDraw = hits;
        }
      }

      if (maxHitInDraw >= tA) histACount += 1;
      if (maxHitInDraw >= tB) histBCount += 1;
      if (maxHitInDraw >= tC) histCCount += 1;
      if (maxHitInDraw > bestHits) {
        bestHits = maxHitInDraw;
        bestConcurso = dIdx + 1;
      }
    }
  }

  let sumAffinity = 0;
  const perGameReports: Record<string, GameProbabilityReport> = {};

  for (let gIdx = 0; gIdx < totalGames; gIdx++) {
    const game = games[gIdx];
    const affinity =
      typeof game.affinityScorePct === 'number'
        ? game.affinityScorePct
        : computeGameAffinityScore(game.dezenas, stats, bolao.config.viradaMode);
    sumAffinity += affinity;

    const pctA =
      totalDraws > 0 ? Number(((perGameHitA[gIdx] / totalDraws) * 100).toFixed(2)) : 0;
    const pctB =
      totalDraws > 0 ? Number(((perGameHitB[gIdx] / totalDraws) * 100).toFixed(2)) : 0;
    const pctC =
      totalDraws > 0 ? Number(((perGameHitC[gIdx] / totalDraws) * 100).toFixed(3)) : 0;

    perGameReports[game.id] = {
      gameId: game.id,
      gameIndex: game.index,
      affinityScorePct: affinity,
      hit2PlusCount: perGameHitA[gIdx],
      hit2PlusPct: pctA,
      hit3PlusCount: perGameHitB[gIdx],
      hit3PlusPct: pctB,
      hit4PlusCount: perGameHitC[gIdx],
      hit4PlusPct: pctC,
      primaryTierLabel: lottery === 'lotofacil' ? '11+' : '3+',
      primaryTierPct: lottery === 'lotofacil' ? pctA : pctB,
      highTierLabel: lottery === 'lotofacil' ? '13+' : '4+',
      highTierCount: perGameHitC[gIdx],
      maxHistoricalHit: perGameMax[gIdx],
      bestConcurso: perGameBestConc[gIdx],
    };
  }

  const histAPct =
    totalDraws > 0 ? Number(((histACount / totalDraws) * 100).toFixed(1)) : 0;
  const histBPct =
    totalDraws > 0 ? Number(((histBCount / totalDraws) * 100).toFixed(2)) : 0;
  const histCPct =
    totalDraws > 0 ? Number(((histCCount / totalDraws) * 100).toFixed(2)) : 0;

  const summaryRecordBadge =
    lottery === 'lotofacil'
      ? `${lotoTotal11}x 11ac • ${lotoTotal12}x 12ac • ${lotoTotal13 + lotoTotal14 + lotoTotal15}x 13+`
      : `${historicalTotalQuadras} Qd • ${historicalTotalQuinas} Qn${historicalTotalSenas > 0 ? ` • ${historicalTotalSenas} Sn` : ''}`;

  return {
    lottery,
    totalGames,
    numbersPerGame: k,
    totalDrawsEvaluated: totalDraws,
    avgAffinityScorePct:
      totalGames > 0 ? Number((sumAffinity / totalGames).toFixed(1)) : 0,
    uniquePairs,
    uniqueTriples,
    uniqueQuads,
    uniqueSenas: uniqueMain,
    totalPairSlots,
    totalTripleSlots,
    totalQuadSlots,
    pairCoverageOfUniversePct: Number(
      ((uniquePairs / pairsUniverse) * 100).toFixed(1)
    ),
    tripleCoverageOfUniversePct: Number(
      ((uniqueTriples / triplesUniverse) * 100).toFixed(2)
    ),
    quadCoverageOfUniversePct: Number(
      ((uniqueQuads / quadsUniverse) * 100).toFixed(3)
    ),
    ternoCoverageEfficiencyPct,
    quadraCoverageEfficiencyPct,
    chanceMultiplier: uniqueMain,
    mathDuque2PlusPct: mathDuque2PlusProb * 100,
    mathTerno3PlusPct: mathTerno3PlusProb * 100,
    mathQuadra4PlusPct: mathQuadra4PlusProb * 100,
    mathQuina5PlusPct: mathQuina5PlusProb * 100,
    mathSena6Pct: mathSena6Prob * 100,
    mathOfficialPrizePct: mathOfficialPrizeProb * 100,
    mathDuqueOdds: formatOddsOneIn(mathDuque2PlusProb),
    mathTernoOdds: formatOddsOneIn(mathTerno3PlusProb),
    mathQuadraOdds: formatOddsOneIn(mathQuadra4PlusProb),
    mathQuinaOdds: formatOddsOneIn(mathQuina5PlusProb),
    mathSenaOdds: formatOddsOneIn(mathSena6Prob),
    mathOfficialPrizeOdds: formatOddsOneIn(mathOfficialPrizeProb),
    mathLoto12PlusPct,
    mathLoto13PlusPct,
    mathLoto14PlusPct,
    mathLoto15Pct,
    mathLoto12Odds,
    mathLoto13Odds,
    mathLoto14Odds,
    mathLoto15Odds,
    summaryRecordBadge,
    historicalTiers:
      lottery === 'lotofacil'
        ? [
            { label: '11+ acertos (Prêmio)', minHits: 11, drawsCount: histACount, pct: histAPct },
            { label: '12+ acertos', minHits: 12, drawsCount: histBCount, pct: histBPct },
            { label: '13+ acertos', minHits: 13, drawsCount: histCCount, pct: histCPct },
          ]
        : [
            {
              label: lottery === 'quina' ? '2+ acertos (Duque+ / Prêmio)' : '2+ acertos (Duque+)',
              minHits: 2,
              drawsCount: histACount,
              pct: histAPct,
            },
            { label: '3+ acertos (Terno+)', minHits: 3, drawsCount: histBCount, pct: histBPct },
            {
              label: lottery === 'quina' ? '4+ acertos (Quadra / Quina)' : '4+ acertos (Prêmio Oficial)',
              minHits: 4,
              drawsCount: histCCount,
              pct: histCPct,
            },
          ],
    historicalHit2PlusCount: histACount,
    historicalHit2PlusPct: histAPct,
    historicalHit3PlusCount: histBCount,
    historicalHit3PlusPct: histBPct,
    historicalHit4PlusCount: histCCount,
    historicalHit4PlusPct: histCPct,
    historicalTotalQuadras,
    historicalTotalQuinas,
    historicalTotalSenas,
    bestHistoricalHit: {
      hits: bestHits,
      concurso: bestConcurso,
      data: null,
    },
    perGameReports,
  };
}
