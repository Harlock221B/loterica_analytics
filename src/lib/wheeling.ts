import { combinations, getLotterySpec, getPriceRule } from './bolaoRules';
import { popcount32 } from './probability';
import type { LotteryType } from './types';

export interface WheelPreset {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  k: number;
  guaranteeHits: number;
  ifHits: number;
  minPool: number;
  maxPool: number;
  defaultPool: number;
}

export interface WheelRequest {
  lottery: LotteryType;
  pool: number[];
  k: number;
  guaranteeHits: number;
  ifHits: number;
  maxGames?: number;
  rng?: () => number;
}

export interface WheelResult {
  games: number[][];
  totalScenarios: number;
  coveredScenarios: number;
  coveragePct: number;
  exactVerification: boolean;
  poolSize: number;
  guaranteeLabel: string;
  cost: number;
  truncated: boolean;
}

export function getWheelPresets(lottery: LotteryType): WheelPreset[] {
  if (lottery === 'quina') {
    return [
      {
        id: 'quina-2-2',
        label: 'Garante Duque se acertar 2',
        shortLabel: 'Duque se 2 (2/2)',
        description: 'Cobertura econômica de todos os pares do grupo selecionado.',
        k: 5,
        guaranteeHits: 2,
        ifHits: 2,
        minPool: 7,
        maxPool: 14,
        defaultPool: 10,
      },
      {
        id: 'quina-3-3',
        label: 'Garante Terno se acertar 3',
        shortLabel: 'Terno se 3 (3/3)',
        description: 'Garante ao menos 1 terno se 3 sorteadas caírem no seu grupo.',
        k: 5,
        guaranteeHits: 3,
        ifHits: 3,
        minPool: 7,
        maxPool: 12,
        defaultPool: 8,
      },
      {
        id: 'quina-4-4',
        label: 'Garante Quadra se acertar 4',
        shortLabel: 'Quadra se 4 (4/4)',
        description: 'Fechamento de alta força para grupos curtos de até 9 dezenas.',
        k: 5,
        guaranteeHits: 4,
        ifHits: 4,
        minPool: 6,
        maxPool: 9,
        defaultPool: 7,
      },
    ];
  }

  if (lottery === 'lotofacil') {
    return [
      {
        id: 'loto-13-15',
        label: 'Garante 13 pts se acertar 15',
        shortLabel: '13 pts se 15 (13/15)',
        description: 'Desdobramento muito econômico para jogar com 17 a 20 dezenas.',
        k: 15,
        guaranteeHits: 13,
        ifHits: 15,
        minPool: 16,
        maxPool: 20,
        defaultPool: 18,
      },
      {
        id: 'loto-14-15',
        label: 'Garante 14 pts se acertar 15',
        shortLabel: '14 pts se 15 (14/15)',
        description: 'Garante no mínimo 14 pontos quando as 15 sorteadas estão no grupo.',
        k: 15,
        guaranteeHits: 14,
        ifHits: 15,
        minPool: 16,
        maxPool: 19,
        defaultPool: 17,
      },
      {
        id: 'loto-12-14',
        label: 'Garante 12 pts se acertar 14',
        shortLabel: '12 pts se 14 (12/14)',
        description: 'Foco em premiação frequente mesmo errando 1 dezena do grupo.',
        k: 15,
        guaranteeHits: 12,
        ifHits: 14,
        minPool: 16,
        maxPool: 20,
        defaultPool: 18,
      },
    ];
  }

  if (lottery === 'maismilionaria') {
    return [
      {
        id: 'mm-4-4',
        label: 'Garante Quadra (4 dez.) se acertar 4',
        shortLabel: 'Quadra se 4 (4/4)',
        description: 'Cobertura enxuta para grupos de 7 a 10 dezenas na +Milionária.',
        k: 6,
        guaranteeHits: 4,
        ifHits: 4,
        minPool: 7,
        maxPool: 10,
        defaultPool: 8,
      },
      {
        id: 'mm-4-5',
        label: 'Garante Quadra (4 dez.) se acertar 5',
        shortLabel: 'Quadra se 5 (4/5)',
        description: 'Equilíbrio ideal de custo para grupos de 8 a 12 dezenas.',
        k: 6,
        guaranteeHits: 4,
        ifHits: 5,
        minPool: 8,
        maxPool: 12,
        defaultPool: 10,
      },
      {
        id: 'mm-3-3',
        label: 'Garante Terno (3 dez.) se acertar 3',
        shortLabel: 'Terno se 3 (3/3)',
        description: 'Maximiza chance nas faixas de 3 acertos + trevos.',
        k: 6,
        guaranteeHits: 3,
        ifHits: 3,
        minPool: 8,
        maxPool: 13,
        defaultPool: 10,
      },
    ];
  }

  return [
    {
      id: 'mega-4-4',
      label: 'Garante Quadra se acertar 4',
      shortLabel: 'Quadra se 4 (4/4)',
      description: 'Garante ao menos 1 Quadra se 4 sorteadas caírem no grupo.',
      k: 6,
      guaranteeHits: 4,
      ifHits: 4,
      minPool: 7,
      maxPool: 10,
      defaultPool: 8,
    },
    {
      id: 'mega-4-5',
      label: 'Garante Quadra se acertar 5',
      shortLabel: 'Quadra se 5 (4/5)',
      description: 'Ótimo equilíbrio custo × cobertura para grupos de 8 a 13 dezenas.',
      k: 6,
      guaranteeHits: 4,
      ifHits: 5,
      minPool: 8,
      maxPool: 13,
      defaultPool: 10,
    },
    {
      id: 'mega-3-3',
      label: 'Garante Terno se acertar 3',
      shortLabel: 'Terno se 3 (3/3)',
      description: 'Cobre todos os ternos possíveis do grupo com poucos bilhetes.',
      k: 6,
      guaranteeHits: 3,
      ifHits: 3,
      minPool: 8,
      maxPool: 14,
      defaultPool: 10,
    },
  ];
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateSubsetMasks(m: number, r: number): number[] {
  const result: number[] = [];
  if (r < 0 || r > m) return result;
  if (r === 0) return [0];

  // Gosper's hack para gerar todos os r-subsets de m elementos (m <= 20)
  const limit = 1 << m;
  let mask = (1 << r) - 1;
  while (mask < limit) {
    result.push(mask);
    const c = mask & -mask;
    const rBit = mask + c;
    mask = ((((rBit ^ mask) >>> 2) / c) | rBit) >>> 0;
  }
  return result;
}

function sampleSubsetMasks(
  m: number,
  r: number,
  count: number,
  rng: () => number
): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  const fullMask = (1 << m) - 1;
  const pickZeros = r > m / 2;
  const targetBits = pickZeros ? m - r : r;
  let guard = 0;
  const maxAttempts = count * 12;

  while (out.length < count && guard < maxAttempts) {
    guard += 1;
    let chosen = 0;
    let picked = 0;
    while (picked < targetBits) {
      const bit = 1 << Math.floor(rng() * m);
      if ((chosen & bit) === 0) {
        chosen |= bit;
        picked += 1;
      }
    }
    const mask = pickZeros ? fullMask ^ chosen : chosen;
    if (!seen.has(mask)) {
      seen.add(mask);
      out.push(mask);
    }
  }
  return out;
}

function maskToNumbers(mask: number, pool: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    if ((mask & (1 << i)) !== 0) {
      out.push(pool[i]);
    }
  }
  return out;
}

/**
 * Gera um fechamento matemático (wheeling) por greedy set-cover com bitmasks 32-bit.
 * Para pools com C(M, ifHits) <= 4500, prova 100% de garantia exata.
 */
export function generateMathematicalWheel(req: WheelRequest): WheelResult {
  const spec = getLotterySpec(req.lottery);
  const pool = Array.from(
    new Set(
      req.pool.filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls)
    )
  ).sort((a, b) => a - b);

  const m = pool.length;
  const k = Math.max(spec.minNumbersPerGame, Math.min(spec.maxNumbersPerGame, req.k));
  if (m < k) {
    throw new Error(`Selecione pelo menos ${k} dezenas no grupo para fechar jogos de ${k}.`);
  }
  if (m > 20) {
    throw new Error('O fechamento matemático suporta grupos de até 20 dezenas.');
  }

  const maxGames = Math.max(1, Math.min(50, req.maxGames ?? 50));
  const ifHits = Math.max(1, Math.min(m, req.ifHits));
  const guaranteeHits = Math.max(1, Math.min(Math.min(k, ifHits), req.guaranteeHits));
  const rng = req.rng ?? createMulberry32(m * 997 + k * 131 + guaranteeHits * 17 + ifHits);

  const totalExactScenarios = combinations(m, ifHits);
  const EXACT_SCENARIO_LIMIT = 4500;
  const exactVerification = totalExactScenarios <= EXACT_SCENARIO_LIMIT;

  const scenarios = exactVerification
    ? generateSubsetMasks(m, ifHits)
    : sampleSubsetMasks(m, ifHits, 2500, rng);

  const totalExactCandidates = combinations(m, k);
  const EXACT_CANDIDATE_LIMIT = 1200;
  const allCandidates =
    totalExactCandidates <= EXACT_CANDIDATE_LIMIT
      ? generateSubsetMasks(m, k)
      : sampleSubsetMasks(m, k, 450, rng);

  // Embaralha levemente para quebrar empates de forma bem distribuída
  for (let i = allCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = allCandidates[i];
    allCandidates[i] = allCandidates[j];
    allCandidates[j] = tmp;
  }

  const uncovered = new Uint8Array(scenarios.length).fill(1);
  let remaining = scenarios.length;
  const chosenMasks: number[] = [];
  const chosenSet = new Set<number>();

  // Se k === m, existe apenas 1 jogo possível cobrindo 100%
  if (k === m) {
    chosenMasks.push((1 << m) - 1);
    remaining = 0;
  } else {
    while (remaining > 0 && chosenMasks.length < maxGames) {
      let bestMask = -1;
      let bestGain = -1;

      const candidatePool =
        allCandidates.length > 600
          ? sampleSubsetMasks(m, k, 320, rng)
          : allCandidates;

      // Em casos exatos pequenos, também testa estender os cenários ainda descobertos
      for (let c = 0; c < candidatePool.length; c++) {
        const cand = candidatePool[c];
        if (chosenSet.has(cand)) continue;
        let gain = 0;
        for (let s = 0; s < scenarios.length; s++) {
          if (uncovered[s] === 0) continue;
          if (popcount32(cand & scenarios[s]) >= guaranteeHits) {
            gain += 1;
          }
        }
        if (gain > bestGain) {
          bestGain = gain;
          bestMask = cand;
          if (gain === remaining) break;
        }
      }

      if (bestMask === -1 || bestGain <= 0) break;

      chosenMasks.push(bestMask);
      chosenSet.add(bestMask);
      for (let s = 0; s < scenarios.length; s++) {
        if (uncovered[s] === 1 && popcount32(bestMask & scenarios[s]) >= guaranteeHits) {
          uncovered[s] = 0;
          remaining -= 1;
        }
      }
    }
  }

  const coveredScenarios = scenarios.length - remaining;
  const coveragePct =
    scenarios.length > 0
      ? Number(((coveredScenarios / scenarios.length) * 100).toFixed(1))
      : 100;
  const games = chosenMasks.map((mask) => maskToNumbers(mask, pool));
  const cost = games.length * getPriceRule(k, req.lottery).price;

  return {
    games,
    totalScenarios: scenarios.length,
    coveredScenarios,
    coveragePct,
    exactVerification,
    poolSize: m,
    guaranteeLabel: `${guaranteeHits} pts se acertar ${ifHits} (${guaranteeHits}/${ifHits})`,
    cost,
    truncated: remaining > 0 && games.length >= maxGames,
  };
}
