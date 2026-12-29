import { describe, expect, it } from 'vitest';
import { calculateHistoricalStats } from './generator';
import {
  analyzeChosenSequence,
  generateSuggestedSequences,
  optimizeChosenSequence,
} from './sequenceAnalyzer';
import type { MegaSenaDraw } from './types';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeDraws(count: number, totalBalls: number, drawnBalls: number): MegaSenaDraw[] {
  const rng = makeSeededRng(123);
  const draws: MegaSenaDraw[] = [];
  for (let i = 1; i <= count; i++) {
    const set = new Set<number>();
    while (set.size < drawnBalls) set.add(1 + Math.floor(rng() * totalBalls));
    draws.push({
      concurso: i,
      data: `2025-02-${String(1 + (i % 28)).padStart(2, '0')}`,
      dezenas: Array.from(set).sort((a, b) => a - b),
      isMegaDaVirada: i % 50 === 0,
      isSpecialDraw: i % 50 === 0,
    });
  }
  return draws;
}

describe('sequenceAnalyzer', () => {
  it('analisa sequência da Mega-Sena (6 e 8 dez.) e detecta sorteio exato', () => {
    const draws = makeDraws(180, 60, 6);
    const stats = calculateHistoricalStats(draws, { lottery: 'megasena' });

    const exactDraw = draws[50];
    const reportExact = analyzeChosenSequence(exactDraw.dezenas, stats, draws, false);
    expect(reportExact.alreadyDrawnExact).toBe(true);
    expect(reportExact.exactMatchConcurso).toBe(exactDraw.concurso);
    expect(reportExact.bestHistoricalDraw?.hits).toBe(6);
    expect(reportExact.totalChecks).toBe(8);
    expect(reportExact.perNumber).toHaveLength(6);
    expect(reportExact.tierRows.length).toBe(5);

    const multi = [4, 11, 19, 28, 35, 42, 51, 59];
    const reportMulti = analyzeChosenSequence(multi, stats, draws, false);
    expect(reportMulti.k).toBe(8);
    expect(reportMulti.simpleEquiv).toBe(28);
    expect(reportMulti.betPrice).toBe(168);
    expect(reportMulti.perNumber).toHaveLength(8);
  });

  it('analisa Quina (5 dez.) e Lotofácil (15 e 17 dez.)', () => {
    const qDraws = makeDraws(150, 80, 5);
    const qStats = calculateHistoricalStats(qDraws, { lottery: 'quina' });
    const qRep = analyzeChosenSequence([7, 22, 41, 58, 76], qStats, qDraws);
    expect(qRep.lottery).toBe('quina');
    expect(qRep.tierRows.map((r) => r.hits)).toEqual([5, 4, 3, 2]);
    expect(qRep.officialPrizePct).toBeGreaterThan(0);

    const lDraws = makeDraws(150, 25, 15);
    const lStats = calculateHistoricalStats(lDraws, { lottery: 'lotofacil' });
    const lRep = analyzeChosenSequence(
      [1, 2, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 21, 23],
      lStats,
      lDraws
    );
    expect(lRep.lottery).toBe('lotofacil');
    expect(lRep.tierRows.map((r) => r.hits)).toEqual([15, 14, 13, 12, 11]);
    expect(lRep.officialPrizePct).toBeGreaterThan(5);

    const lMulti = analyzeChosenSequence(
      [1, 2, 3, 4, 5, 7, 8, 9, 10, 12, 14, 15, 17, 19, 21, 23, 25],
      lStats,
      lDraws
    );
    expect(lMulti.k).toBe(17);
    expect(lMulti.simpleEquiv).toBe(136);
  });

  it('otimiza uma sequência ruim ([1,2,3,4,5,6]) melhorando score e critérios', () => {
    const draws = makeDraws(200, 60, 6);
    const stats = calculateHistoricalStats(draws, { lottery: 'megasena' });
    const opt = optimizeChosenSequence([1, 2, 3, 4, 5, 6], stats, draws);

    expect(opt.improved).toBe(true);
    expect(opt.optimizedScore).toBeGreaterThan(opt.originalScore);
    expect(opt.swappedOut.length).toBeGreaterThan(0);
    expect(opt.swappedIn.length).toBe(opt.swappedOut.length);
    expect(opt.optimizedDezenas).toHaveLength(6);
  });

  it('gera sequências únicas para todas as 4 estratégias nas 3 loterias', () => {
    const configs: Array<{ lot: 'megasena' | 'quina' | 'lotofacil'; n: number; d: number }> = [
      { lot: 'megasena', n: 60, d: 6 },
      { lot: 'quina', n: 80, d: 5 },
      { lot: 'lotofacil', n: 25, d: 15 },
    ];

    for (const cfg of configs) {
      const draws = makeDraws(120, cfg.n, cfg.d);
      const stats = calculateHistoricalStats(draws, { lottery: cfg.lot });
      const cards = generateSuggestedSequences(stats, draws, {
        k: cfg.d,
        countPerStrategy: 2,
        seed: 2026,
      });

      expect(cards).toHaveLength(8);
      const strategies = new Set(cards.map((c) => c.strategyId));
      expect(strategies).toEqual(new Set(['elite', 'cycle', 'momentum', 'antisplit']));

      const keys = new Set(cards.map((c) => c.analysis.dezenas.join('-')));
      expect(keys.size).toBe(8);
    }
  });
});
