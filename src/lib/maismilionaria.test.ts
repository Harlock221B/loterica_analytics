import { describe, expect, it } from 'vitest';
import {
  calculatePrizeMultipliers,
  checkBolaoResults,
  getLotterySpec,
  getMaisMilionariaPrice,
  getPriceRule,
} from './bolaoRules';
import { calculateHistoricalStats, generateBolao } from './generator';
import { parseManualGamesText } from './manualImport';
import {
  calculateSingleGameHitProbabilities,
  TOTAL_MAISMILIONARIA_UNIVERSE,
} from './probability';
import { SEED_MAISMILIONARIA_DRAWS } from './seedHistory';
import {
  analyzeChosenSequence,
  generateSuggestedSequences,
} from './sequenceAnalyzer';
import { decodeBolaoFromHash, encodeBolaoToHash } from './shareCodec';
import type { GeneratorFilters } from './types';

const ALL_FILTERS: GeneratorFilters = {
  blockHistorical: true,
  sumRange: true,
  evenOddBalance: true,
  noThreeConsecutive: true,
  maxPerRow: true,
  antiPrizeSplit: true,
  maxOverlap: true,
};

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('+Milionária suporte completo', () => {
  it('define spec e tabela oficial de preços (números × trevos)', () => {
    const spec = getLotterySpec('maismilionaria');
    expect(spec.totalBalls).toBe(50);
    expect(spec.drawnBalls).toBe(6);
    expect(spec.gridRows).toBe(5);
    expect(spec.gridCols).toBe(10);
    expect(spec.gamesPerSheet).toBe(2);
    expect(spec.trevosTotal).toBe(6);
    expect(spec.trevosDrawn).toBe(2);

    expect(getMaisMilionariaPrice(6, 2)).toBe(6);
    expect(getMaisMilionariaPrice(6, 3)).toBe(18);
    expect(getMaisMilionariaPrice(7, 2)).toBe(42);
    expect(getMaisMilionariaPrice(7, 3)).toBe(126);
    expect(getPriceRule(6, 'maismilionaria', 6).price).toBe(90); // 15 combinações × R$ 6
  });

  it('calcula probabilidades matemáticas exatas (6+2 = 1 / 238.360.500)', () => {
    const prob = calculateSingleGameHitProbabilities(6, 'maismilionaria', 2);
    expect(Math.round(1 / prob.sena6)).toBe(TOTAL_MAISMILIONARIA_UNIVERSE);
    // Probabilidade matemática exata de ganhar qualquer uma das 10 faixas (6+2): ~8,78% (1 em ~11,4)
    expect(prob.officialPrizePlus).toBeGreaterThan(0.085);
    expect(prob.officialPrizePlus).toBeLessThan(0.092);
  });

  it('calcula multiplicadores exatos nas 10 faixas (7 dez. + 3 trevos acertando 6+2)', () => {
    const m = calculatePrizeMultipliers(7, 6, 'maismilionaria', 3, 2);
    expect(m.maismilionaria).toBeDefined();
    expect(m.maismilionaria?.f1).toBe(1); // 1 × (6+2)
    expect(m.maismilionaria?.f2).toBe(2); // 2 × (6+1)
    expect(m.maismilionaria?.f3).toBe(6); // 6 × (5+2)
    expect(m.maismilionaria?.f4).toBe(12); // 12 × (5+1)
  });

  it('confere jogos com dezenas + trevos (mm1..mm10)', () => {
    const summary = checkBolaoResults(
      [
        {
          id: 'g1',
          index: 1,
          dezenas: [1, 2, 3, 4, 5, 6],
          trevos: [1, 2],
          sum: 21,
          evens: 3,
          odds: 3,
          above31: 0,
          maxRowCount: 6,
          maxConsecutive: 6,
          maxOverlapWithOthers: 0,
          relaxedOverlapUsed: 3,
          usedFallbackRelaxation: false,
        },
        {
          id: 'g2',
          index: 2,
          dezenas: [1, 2, 10, 20, 30, 40],
          trevos: [1, 5],
          sum: 103,
          evens: 5,
          odds: 1,
          above31: 1,
          maxRowCount: 2,
          maxConsecutive: 2,
          maxOverlapWithOthers: 0,
          relaxedOverlapUsed: 3,
          usedFallbackRelaxation: false,
        },
      ],
      [1, 2, 3, 4, 5, 6],
      'maismilionaria',
      [1, 2]
    );

    expect(summary.results[0].tier).toBe('mm1');
    expect(summary.results[1].tier).toBe('mm10'); // 2 dezenas + 1 trevo
    expect(summary.winningGamesCount).toBe(2);
    expect(summary.maismilionariaTotals?.f1).toBe(1);
    expect(summary.maismilionariaTotals?.f10).toBe(1);
  });

  it('computa trevoStats, gera bolão com trevos, analisa e preserva trevos no link QR', () => {
    const stats = calculateHistoricalStats(SEED_MAISMILIONARIA_DRAWS, {
      lottery: 'maismilionaria',
    });
    expect(stats.trevoStats).toHaveLength(6);

    const bolao = generateBolao(
      {
        lottery: 'maismilionaria',
        gamesCount: 3,
        numbersPerGame: 6,
        trevosPerGame: 3,
        weightMode: 'hibrido',
        viradaMode: false,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: ALL_FILTERS,
        rng: makeSeededRng(101),
      },
      stats
    );

    expect(bolao.games).toHaveLength(3);
    expect(bolao.games.every((g) => g.trevos?.length === 3)).toBe(true);
    expect(bolao.totalCost).toBe(54); // 3 jogos × R$ 18 (6+3)

    const hash = encodeBolaoToHash(bolao);
    const decoded = decodeBolaoFromHash(hash, stats);
    expect(decoded?.bolao.config.lottery).toBe('maismilionaria');
    expect(decoded?.bolao.games[0].trevos).toEqual(bolao.games[0].trevos);

    const report = analyzeChosenSequence(
      [5, 14, 22, 33, 41, 49],
      stats,
      SEED_MAISMILIONARIA_DRAWS,
      false,
      [2, 5]
    );
    expect(report.tierRows).toHaveLength(10);
    expect(report.trevos).toEqual([2, 5]);

    const suggestions = generateSuggestedSequences(stats, SEED_MAISMILIONARIA_DRAWS, {
      k: 6,
      countPerStrategy: 1,
      seed: 77,
    });
    expect(suggestions).toHaveLength(4);
    expect(suggestions.every((s) => s.analysis.trevos?.length === 2)).toBe(true);

    const manual = parseManualGamesText('04 12 23 35 42 49 + T: 1 5', 'maismilionaria');
    expect(manual.validGames).toEqual([[4, 12, 23, 35, 42, 49]]);
    expect(manual.validTrevos).toEqual([[1, 5]]);
  });
});
