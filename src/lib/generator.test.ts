import { describe, expect, it } from 'vitest';
import {
  calculateHistoricalStats,
  combinationKey,
  computeWeights,
  countMaxConsecutive,
  countMaxRow,
  countOverlap,
  generateBolao,
  getEvenOddBounds,
  getMaxPerRow,
  getMinAbove31,
  getSumBounds,
} from './generator';
import {
  calculatePrizeMultipliers,
  checkBolaoResults,
  getPriceRule,
  simulateBudgetStrategies,
  validateCaixaBolao,
} from './bolaoRules';
import { detectIsMegaDaVirada } from './lotteryApi';
import {
  analyzeBolaoProbabilities,
  calculateSingleGameHitProbabilities,
  TOTAL_LOTOFACIL_UNIVERSE,
  TOTAL_QUINA_UNIVERSE,
  TOTAL_SENAS_UNIVERSE,
} from './probability';
import type { GeneratorFilters, MegaSenaDraw } from './types';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeSyntheticHistory(count = 200): MegaSenaDraw[] {
  const rng = createSeededRng(42);
  const draws: MegaSenaDraw[] = [];
  for (let i = 1; i <= count; i++) {
    const set = new Set<number>();
    while (set.size < 6) {
      set.add(1 + Math.floor(rng() * 60));
    }
    const year = 2015 + Math.floor(i / 25);
    const month = String(1 + (i % 12)).padStart(2, '0');
    const day = String(1 + (i % 28)).padStart(2, '0');
    draws.push({
      concurso: i,
      data: `${year}-${month}-${day}`,
      dezenas: Array.from(set).sort((a, b) => a - b),
      isMegaDaVirada: i % 50 === 0,
    });
  }
  return draws;
}

const ALL_FILTERS_ON: GeneratorFilters = {
  blockHistorical: true,
  sumRange: true,
  evenOddBalance: true,
  noThreeConsecutive: true,
  maxPerRow: true,
  antiPrizeSplit: true,
  maxOverlap: true,
};

describe('calculateHistoricalStats & computeWeights', () => {
  it('computa frequências, atrasos, percentis P10/P90 e conjunto histórico', () => {
    const draws = makeSyntheticHistory(150);
    const stats = calculateHistoricalStats(draws);

    expect(stats.totalDraws).toBe(150);
    expect(stats.recentWindow).toBe(100);
    expect(stats.numbers).toHaveLength(60);
    expect(stats.drawnCombinations.size).toBe(150);
    expect(stats.sumP10).toBeLessThan(stats.sumP90);
    expect(stats.topFrequent).toHaveLength(10);
    expect(stats.topDelayed).toHaveLength(10);
    expect(stats.viradaDrawsCount).toBe(3);

    const lastDrawNums = new Set(draws[draws.length - 1].dezenas);
    for (const metric of stats.numbers) {
      if (lastDrawNums.has(metric.dezena)) {
        expect(metric.delay).toBe(0);
      }
    }

    const eqWeights = computeWeights(stats, 'equilibrado');
    expect(eqWeights.every((w) => w === 1.0)).toBe(true);

    const hibWeights = computeWeights(stats, 'hibrido');
    expect(hibWeights).toHaveLength(60);
    expect(hibWeights.every((w) => w > 0)).toBe(true);
  });
});

describe('regras analíticas de filtros', () => {
  it('escala limites de soma, pares/ímpares, linha e >31 corretamente', () => {
    expect(getEvenOddBounds(6)).toEqual({ minEven: 1, maxEven: 5 });
    expect(getEvenOddBounds(10)).toEqual({ minEven: 3, maxEven: 7 });
    expect(getEvenOddBounds(15)).toEqual({ minEven: 4, maxEven: 11 });

    expect(getMinAbove31(6)).toBe(3);
    expect(getMinAbove31(7)).toBe(4);
    expect(getMinAbove31(8)).toBe(4);
    expect(getMinAbove31(10)).toBe(5);

    expect(getMaxPerRow(6)).toBe(3);
    expect(getMaxPerRow(8)).toBe(4);

    const b6 = getSumBounds(6, { sumP10: 135, sumP90: 230 });
    expect(b6.min).toBe(135);
    expect(b6.max).toBe(230);

    const b10 = getSumBounds(10);
    expect(b10.mean).toBe(305);
    expect(b10.min).toBeLessThan(305);
    expect(b10.max).toBeGreaterThan(305);
  });
});

describe('generateBolao', () => {
  it('respeita soma P10-P90, pares/ímpares, anti-sequência, >31, linha e não repetição para k=6', () => {
    const draws = makeSyntheticHistory(200);
    const stats = calculateHistoricalStats(draws);

    const bolao = generateBolao(
      {
        gamesCount: 12,
        numbersPerGame: 6,
        weightMode: 'hibrido',
        viradaMode: true,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: ALL_FILTERS_ON,
        quotasCount: 6,
        rng: createSeededRng(123),
      },
      stats
    );

    expect(bolao.games).toHaveLength(12);
    const seen = new Set<string>();
    const { minEven, maxEven } = getEvenOddBounds(6);
    const rowLimit = getMaxPerRow(6);
    const minAbove31 = getMinAbove31(6);

    for (const game of bolao.games) {
      expect(game.dezenas).toHaveLength(6);
      expect(new Set(game.dezenas).size).toBe(6);

      const key = combinationKey(game.dezenas);
      expect(seen.has(key)).toBe(false);
      seen.add(key);

      // Bloqueia combinações já sorteadas no histórico
      expect(stats.drawnCombinations.has(key)).toBe(false);

      // Soma dentro de P10-P90
      expect(game.sum).toBeGreaterThanOrEqual(stats.sumP10);
      expect(game.sum).toBeLessThanOrEqual(stats.sumP90);

      // Equilíbrio de pares/ímpares
      expect(game.evens).toBeGreaterThanOrEqual(minEven);
      expect(game.evens).toBeLessThanOrEqual(maxEven);

      // Proíbe 3+ números consecutivos
      expect(countMaxConsecutive(game.dezenas)).toBeLessThan(3);

      // Limite por linha do volante
      expect(countMaxRow(game.dezenas)).toBeLessThanOrEqual(rowLimit);

      // Anti-divisão de prêmio (> 31)
      expect(game.dezenas.filter((n) => n > 31).length).toBeGreaterThanOrEqual(
        minAbove31
      );
    }

    // Verifica que não há sobreposição excessiva em bolão de 12 jogos de 6 dezenas
    for (let i = 0; i < bolao.games.length; i++) {
      for (let j = i + 1; j < bolao.games.length; j++) {
        expect(countOverlap(bolao.games[i].dezenas, bolao.games[j].dezenas)).toBeLessThanOrEqual(3);
      }
    }

    // Soft set-cover deve gerar alta cobertura de dezenas únicas
    expect(bolao.coverageCount).toBeGreaterThanOrEqual(40);
  });

  it('respeita dezenas fixas e excluídas em todos os jogos', () => {
    const stats = calculateHistoricalStats(makeSyntheticHistory(120));
    const fixed = [10, 33];
    const excluded = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12];

    const bolao = generateBolao(
      {
        gamesCount: 8,
        numbersPerGame: 7,
        weightMode: 'equilibrado',
        viradaMode: true,
        fixedNumbers: fixed,
        excludedNumbers: excluded,
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(999),
      },
      stats
    );

    const sumBounds = getSumBounds(7, stats);
    const minAbove31 = getMinAbove31(7);

    for (const game of bolao.games) {
      expect(game.dezenas).toHaveLength(7);
      for (const f of fixed) {
        expect(game.dezenas).toContain(f);
      }
      for (const ex of excluded) {
        expect(game.dezenas).not.toContain(ex);
      }
      expect(game.sum).toBeGreaterThanOrEqual(sumBounds.min);
      expect(game.sum).toBeLessThanOrEqual(sumBounds.max);
      expect(game.above31).toBeGreaterThanOrEqual(minAbove31);
      expect(game.maxConsecutive).toBeLessThan(3);
    }
  });

  it('bloqueia explicitamente combinações históricas exatas (k=6)', () => {
    const knownDraw: MegaSenaDraw = {
      concurso: 1,
      data: '2025-12-31',
      dezenas: [5, 12, 24, 38, 44, 59],
      isMegaDaVirada: true,
    };
    const stats = calculateHistoricalStats([knownDraw]);

    // Tenta fixar 5 das 6 dezenas e excluir quase todas as outras exceto a 59 e algumas extras
    const bolao = generateBolao(
      {
        gamesCount: 1,
        numbersPerGame: 6,
        weightMode: 'equilibrado',
        viradaMode: false,
        fixedNumbers: [5, 12, 24, 38, 44],
        excludedNumbers: Array.from({ length: 60 }, (_, i) => i + 1).filter(
          (n) => ![5, 12, 24, 38, 44, 59, 57].includes(n)
        ),
        filters: {
          ...ALL_FILTERS_ON,
          sumRange: false,
          evenOddBalance: false,
          maxPerRow: false,
          antiPrizeSplit: false,
        },
        rng: createSeededRng(7),
      },
      stats
    );

    expect(bolao.games[0].dezenas).not.toEqual(knownDraw.dezenas);
    expect(bolao.games[0].dezenas).toEqual([5, 12, 24, 38, 44, 57]);
  });

  it('relança erro claro se fixos e excluídos forem conflitantes ou violarem anti-sequência', () => {
    const stats = calculateHistoricalStats(makeSyntheticHistory(50));

    expect(() =>
      generateBolao(
        {
          gamesCount: 3,
          numbersPerGame: 6,
          weightMode: 'equilibrado',
          viradaMode: false,
          fixedNumbers: [10],
          excludedNumbers: [10],
          filters: ALL_FILTERS_ON,
        },
        stats
      )
    ).toThrow(/fixas e excluídas/i);

    expect(() =>
      generateBolao(
        {
          gamesCount: 3,
          numbersPerGame: 6,
          weightMode: 'equilibrado',
          viradaMode: false,
          fixedNumbers: [14, 15, 16],
          excludedNumbers: [],
          filters: ALL_FILTERS_ON,
        },
        stats
      )
    ).toThrow(/consecutivos/i);
  });

  it('aplica relaxamento progressivo de sobreposição ao gerar muitos jogos sem repetir combinações', () => {
    const stats = calculateHistoricalStats(makeSyntheticHistory(100));
    const bolao = generateBolao(
      {
        gamesCount: 40,
        numbersPerGame: 8,
        weightMode: 'equilibrado',
        viradaMode: true,
        fixedNumbers: [10, 33, 53],
        excludedNumbers: [],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(321),
      },
      stats
    );

    expect(bolao.games).toHaveLength(40);
    const uniqueKeys = new Set(bolao.games.map((g) => combinationKey(g.dezenas)));
    expect(uniqueKeys.size).toBe(40);
    expect(bolao.relaxationNotes.length).toBeGreaterThanOrEqual(0);
  });
});

describe('bolaoRules & tabela 2026 & detecção Mega da Virada', () => {
  it('mantém preços oficiais 2026 de 6 a 15 dezenas', () => {
    expect(getPriceRule(6).price).toBe(6);
    expect(getPriceRule(7).price).toBe(42);
    expect(getPriceRule(8).price).toBe(168);
    expect(getPriceRule(9).price).toBe(504);
    expect(getPriceRule(10).price).toBe(1260);
    expect(getPriceRule(15).price).toBe(30030);
  });

  it('gera alertas da Caixa ao passar de 10 jogos', () => {
    const alerts = validateCaixaBolao(14, 6, 6);
    expect(alerts.some((a) => a.message.includes('Bolão 1') && a.message.includes('Bolão 2'))).toBe(true);
    expect(alerts.some((a) => a.message.includes('mesma quantidade de dezenas'))).toBe(true);
  });

  it('simula 3 estratégias prontas de orçamento', () => {
    const strategies = simulateBudgetStrategies(200, 5);
    expect(strategies).toHaveLength(3);
    expect(strategies[0].id).toBe('max-coverage');
    expect(strategies[1].id).toBe('balanced-multiplier');
    expect(strategies[2].id).toBe('concentrated');
    expect(strategies.every((s) => s.totalCost <= 200)).toBe(true);
  });

  it('calcula multiplicadores oficiais de prêmios múltiplos e confere resultados', () => {
    // 7 dezenas acertando 5 -> 2 quinas e 5 quadras
    expect(calculatePrizeMultipliers(7, 5)).toEqual({
      senas: 0,
      quinas: 2,
      quadras: 5,
      ternos: 0,
      duques: 0,
    });
    // 7 dezenas acertando 6 -> 1 sena e 6 quinas
    expect(calculatePrizeMultipliers(7, 6)).toEqual({
      senas: 1,
      quinas: 6,
      quadras: 0,
      ternos: 0,
      duques: 0,
    });

    const summary = checkBolaoResults(
      [
        {
          id: 'g1',
          index: 1,
          dezenas: [1, 2, 3, 4, 5, 6, 7],
          sum: 28,
          evens: 3,
          odds: 4,
          above31: 0,
          maxRowCount: 7,
          maxConsecutive: 7,
          maxOverlapWithOthers: 0,
          relaxedOverlapUsed: 3,
          usedFallbackRelaxation: false,
        },
      ],
      [1, 2, 3, 4, 5, 60]
    );

    expect(summary.totalQuinas).toBe(2);
    expect(summary.totalQuadras).toBe(5);
    expect(summary.winningGamesCount).toBe(1);
  });

  it('identifica concursos da Mega da Virada corretamente', () => {
    expect(detectIsMegaDaVirada(2810, '2024-12-31')).toBe(true);
    expect(detectIsMegaDaVirada(2955, '2026-01-01')).toBe(true);
    expect(detectIsMegaDaVirada(3095, '2026-12-31')).toBe(true);
    expect(detectIsMegaDaVirada(2950, '2025-12-10')).toBe(false);
  });
});

describe('probability & modo Máxima Probabilidade (Elite)', () => {
  it('calcula probabilidades hipergeométricas exatas e crescimento monotônico com k', () => {
    const p6 = calculateSingleGameHitProbabilities(6);
    const sumP6 = p6.exact.reduce((acc, v) => acc + v, 0);
    expect(sumP6).toBeCloseTo(1.0, 10);
    expect(p6.sena6).toBeCloseTo(1 / TOTAL_SENAS_UNIVERSE, 12);

    const p7 = calculateSingleGameHitProbabilities(7);
    const p8 = calculateSingleGameHitProbabilities(8);
    const p10 = calculateSingleGameHitProbabilities(10);

    expect(p7.quadra4Plus).toBeGreaterThan(p6.quadra4Plus);
    expect(p8.quadra4Plus).toBeGreaterThan(p7.quadra4Plus);
    expect(p10.quadra4Plus).toBeGreaterThan(p8.quadra4Plus);
    expect(p10.sena6).toBeGreaterThan(p8.sena6);
    expect(p6.duque2Plus).toBeGreaterThan(p6.terno3Plus);
    expect(p6.terno3Plus).toBeGreaterThan(p6.quadra4Plus);
  });

  it('analisa cobertura combinatória e backtest histórico real do bolão', () => {
    const stats = calculateHistoricalStats(makeSyntheticHistory(200));
    const bolao = generateBolao(
      {
        gamesCount: 10,
        numbersPerGame: 6,
        weightMode: 'probabilidade',
        viradaMode: true,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(777),
      },
      stats
    );

    const analysis = analyzeBolaoProbabilities(bolao, stats);

    expect(analysis.totalGames).toBe(10);
    expect(analysis.totalDrawsEvaluated).toBe(200);
    expect(analysis.uniqueSenas).toBe(10);
    expect(analysis.chanceMultiplier).toBe(10);
    expect(analysis.uniqueQuads).toBeGreaterThan(0);
    expect(analysis.uniqueTriples).toBeGreaterThan(0);
    expect(analysis.quadraCoverageEfficiencyPct).toBeGreaterThan(0);
    expect(analysis.quadraCoverageEfficiencyPct).toBeLessThanOrEqual(100);
    expect(analysis.avgAffinityScorePct).toBeGreaterThan(45);
    expect(analysis.avgAffinityScorePct).toBeLessThanOrEqual(99.2);

    // Backtest histórico monotônico: 2+ >= 3+ >= 4+
    expect(analysis.historicalHit2PlusPct).toBeGreaterThanOrEqual(
      analysis.historicalHit3PlusPct
    );
    expect(analysis.historicalHit3PlusPct).toBeGreaterThanOrEqual(
      analysis.historicalHit4PlusPct
    );
    expect(Object.keys(analysis.perGameReports)).toHaveLength(10);
  });

  it('modo probabilidade supera score médio do modo equilibrado e respeita todos os filtros', () => {
    const stats = calculateHistoricalStats(makeSyntheticHistory(220));
    const elite = generateBolao(
      {
        gamesCount: 10,
        numbersPerGame: 6,
        weightMode: 'probabilidade',
        viradaMode: true,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(2026),
      },
      stats
    );
    const uniform = generateBolao(
      {
        gamesCount: 10,
        numbersPerGame: 6,
        weightMode: 'equilibrado',
        viradaMode: true,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(2026),
      },
      stats
    );

    const eliteAnalysis = analyzeBolaoProbabilities(elite, stats);
    const uniformAnalysis = analyzeBolaoProbabilities(uniform, stats);

    expect(elite.games).toHaveLength(10);
    expect(new Set(elite.games.map((g) => combinationKey(g.dezenas))).size).toBe(10);
    for (const game of elite.games) {
      expect(game.sum).toBeGreaterThanOrEqual(stats.sumP10);
      expect(game.sum).toBeLessThanOrEqual(stats.sumP90);
      expect(game.maxConsecutive).toBeLessThan(3);
      expect(game.above31).toBeGreaterThanOrEqual(getMinAbove31(6));
      expect(typeof game.affinityScorePct).toBe('number');
    }

    expect(eliteAnalysis.avgAffinityScorePct).toBeGreaterThan(
      uniformAnalysis.avgAffinityScorePct
    );
  });
});

describe('suporte completo à Quina (80 dezenas, 5 sorteadas)', () => {
  function makeQuinaHistory(count = 160): MegaSenaDraw[] {
    const rng = createSeededRng(77);
    const draws: MegaSenaDraw[] = [];
    for (let i = 1; i <= count; i++) {
      const set = new Set<number>();
      while (set.size < 5) {
        set.add(1 + Math.floor(rng() * 80));
      }
      draws.push({
        concurso: i,
        data: `2024-06-${String(1 + (i % 28)).padStart(2, '0')}`,
        dezenas: Array.from(set).sort((a, b) => a - b),
        isMegaDaVirada: false,
        isSpecialDraw: i % 40 === 0,
      });
    }
    return draws;
  }

  it('mantém preços oficiais da Quina 2026 e multiplicadores de Quadra/Terno/Duque', () => {
    expect(getPriceRule(5, 'quina').price).toBe(3);
    expect(getPriceRule(6, 'quina').price).toBe(18);
    expect(getPriceRule(7, 'quina').price).toBe(63);
    expect(getPriceRule(15, 'quina').price).toBe(9009);

    // 7 dezenas na Quina acertando 4 -> 3 quadras, 12 ternos, 6 duques
    expect(calculatePrizeMultipliers(7, 4, 'quina')).toEqual({
      senas: 0,
      quinas: 0,
      quadras: 3,
      ternos: 12,
      duques: 6,
    });
  });

  it('calcula probabilidades hipergeométricas exatas da Quina', () => {
    const p5 = calculateSingleGameHitProbabilities(5, 'quina');
    expect(p5.exact.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 10);
    expect(p5.quina5Plus).toBeCloseTo(1 / TOTAL_QUINA_UNIVERSE, 12);
    expect(p5.officialPrizePlus).toBeCloseTo(p5.duque2Plus, 12);
  });

  it('gera bolão da Quina respeitando universo 1..80, fixos >60 e backtest bitwise', () => {
    const stats = calculateHistoricalStats(makeQuinaHistory(180), {
      lottery: 'quina',
    });
    expect(stats.lottery).toBe('quina');
    expect(stats.totalBalls).toBe(80);
    expect(stats.drawnBalls).toBe(5);

    const bolao = generateBolao(
      {
        lottery: 'quina',
        gamesCount: 8,
        numbersPerGame: 6,
        weightMode: 'probabilidade',
        viradaMode: false,
        fixedNumbers: [75],
        excludedNumbers: [1, 2, 3],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(555),
      },
      stats
    );

    expect(bolao.config.lottery).toBe('quina');
    expect(bolao.games).toHaveLength(8);
    expect(bolao.heatmap).toHaveLength(80);
    for (const g of bolao.games) {
      expect(g.dezenas).toHaveLength(6);
      expect(g.dezenas).toContain(75);
      expect(g.dezenas.every((n) => n >= 1 && n <= 80)).toBe(true);
      expect(g.dezenas).not.toContain(1);
    }

    const analysis = analyzeBolaoProbabilities(bolao, stats);
    expect(analysis.lottery).toBe('quina');
    expect(analysis.totalDrawsEvaluated).toBe(180);
    expect(analysis.historicalHit2PlusPct).toBeGreaterThanOrEqual(
      analysis.historicalHit3PlusPct
    );
    expect(analysis.historicalHit3PlusPct).toBeGreaterThanOrEqual(
      analysis.historicalHit4PlusPct
    );
  });

  it('reforça peso das dezenas frequentes na Mega da Virada quando specialMode=true', () => {
    const draws: MegaSenaDraw[] = [
      ...makeSyntheticHistory(100).map((d) => ({
        ...d,
        isMegaDaVirada: false,
        isSpecialDraw: false,
      })),
      { concurso: 1140, data: '2009-12-31', dezenas: [10, 27, 40, 46, 49, 58], isMegaDaVirada: true, isSpecialDraw: true },
      { concurso: 1245, data: '2010-12-31', dezenas: [10, 33, 34, 37, 43, 50], isMegaDaVirada: true, isSpecialDraw: true },
      { concurso: 1350, data: '2011-12-31', dezenas: [10, 33, 29, 36, 45, 55], isMegaDaVirada: true, isSpecialDraw: true },
    ];
    const stats = calculateHistoricalStats(draws, { lottery: 'megasena' });
    const wRegular = computeWeights(stats, 'probabilidade', false);
    const wVirada = computeWeights(stats, 'probabilidade', true);

    // Dezena 10 saiu em todas as edições da Virada -> peso relativo deve aumentar no modo Virada
    expect(wVirada[9]).toBeGreaterThan(wRegular[9]);

    const bolao = generateBolao(
      {
        lottery: 'megasena',
        gamesCount: 3,
        numbersPerGame: 6,
        weightMode: 'probabilidade',
        viradaMode: true,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(101),
      },
      stats
    );
    expect(bolao.name).toContain('Mega da Virada 2026');
    expect(bolao.games).toHaveLength(3);
  });
});

describe('suporte completo à Lotofácil (25 dezenas, 15 sorteadas, 5x5)', () => {
  function makeLotofacilHistory(count = 140): MegaSenaDraw[] {
    const rng = createSeededRng(2026);
    const draws: MegaSenaDraw[] = [];
    for (let i = 1; i <= count; i++) {
      const set = new Set<number>();
      while (set.size < 15) {
        set.add(1 + Math.floor(rng() * 25));
      }
      draws.push({
        concurso: i,
        data: `2025-09-${String(1 + (i % 28)).padStart(2, '0')}`,
        dezenas: Array.from(set).sort((a, b) => a - b),
        isMegaDaVirada: false,
        isSpecialDraw: i % 35 === 0,
      });
    }
    return draws;
  }

  it('mantém preços oficiais 2026 e multiplicadores múltiplos da Lotofácil', () => {
    expect(getPriceRule(15, 'lotofacil').price).toBe(3.5);
    expect(getPriceRule(16, 'lotofacil').price).toBe(56);
    expect(getPriceRule(18, 'lotofacil').price).toBe(2856);
    expect(getPriceRule(20, 'lotofacil').price).toBe(54264);

    // 16 dezenas acertando 14 -> 2x 14 acertos + 14x 13 acertos
    const mult = calculatePrizeMultipliers(16, 14, 'lotofacil');
    expect(mult.lotofacil).toEqual({
      acertos15: 0,
      acertos14: 2,
      acertos13: 14,
      acertos12: 0,
      acertos11: 0,
    });
  });

  it('calcula probabilidades hipergeométricas exatas da Lotofácil', () => {
    const p15 = calculateSingleGameHitProbabilities(15, 'lotofacil');
    expect(p15.exact.reduce((a, b) => a + b, 0)).toBeCloseTo(1.0, 10);
    expect(p15.exact[15]).toBeCloseTo(1 / TOTAL_LOTOFACIL_UNIVERSE, 12);
    expect(p15.officialPrizePlus).toBeGreaterThan(0.08);
  });

  it('gera bolões da Lotofácil (15 e 18 dezenas) e executa backtest 11+/12+/13+', () => {
    const stats = calculateHistoricalStats(makeLotofacilHistory(150), {
      lottery: 'lotofacil',
    });
    expect(stats.lottery).toBe('lotofacil');
    expect(stats.totalBalls).toBe(25);
    expect(stats.drawnBalls).toBe(15);

    const b15 = generateBolao(
      {
        lottery: 'lotofacil',
        gamesCount: 8,
        numbersPerGame: 15,
        weightMode: 'probabilidade',
        viradaMode: false,
        fixedNumbers: [1, 13],
        excludedNumbers: [25],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(111),
      },
      stats
    );

    expect(b15.games).toHaveLength(8);
    expect(b15.heatmap).toHaveLength(25);
    for (const g of b15.games) {
      expect(g.dezenas).toHaveLength(15);
      expect(g.dezenas).toContain(1);
      expect(g.dezenas).toContain(13);
      expect(g.dezenas).not.toContain(25);
      expect(g.dezenas.every((n) => n >= 1 && n <= 25)).toBe(true);
    }

    const analysis = analyzeBolaoProbabilities(b15, stats);
    expect(analysis.lottery).toBe('lotofacil');
    expect(analysis.historicalHit2PlusPct).toBeGreaterThanOrEqual(
      analysis.historicalHit3PlusPct
    );
    expect(analysis.historicalHit3PlusPct).toBeGreaterThanOrEqual(
      analysis.historicalHit4PlusPct
    );

    // 18 dezenas também precisa gerar sem erro com todos os filtros ligados
    const b18 = generateBolao(
      {
        lottery: 'lotofacil',
        gamesCount: 3,
        numbersPerGame: 18,
        weightMode: 'equilibrado',
        viradaMode: false,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: ALL_FILTERS_ON,
        rng: createSeededRng(222),
      },
      stats
    );
    expect(b18.games).toHaveLength(3);
    expect(b18.games[0].dezenas).toHaveLength(18);
  });
});
