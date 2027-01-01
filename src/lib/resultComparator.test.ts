import { describe, expect, it } from 'vitest';
import { calculateHistoricalStats } from './generator';
import { buildBolaoFromGameLists } from './manualImport';
import {
  compareResultAcrossBoloes,
  compareResultWithSystemSuggestions,
} from './resultComparator';
import { SEED_MAISMILIONARIA_DRAWS } from './seedHistory';
import type { MegaSenaDraw } from './types';

function makeMegaDraws(count = 120): MegaSenaDraw[] {
  let s = 42;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const draws: MegaSenaDraw[] = [];
  for (let i = 1; i <= count; i++) {
    const set = new Set<number>();
    while (set.size < 6) set.add(1 + Math.floor(rng() * 60));
    draws.push({
      concurso: i,
      data: `2026-01-${String(1 + (i % 28)).padStart(2, '0')}`,
      dezenas: Array.from(set).sort((a, b) => a - b),
      isMegaDaVirada: false,
      isSpecialDraw: false,
    });
  }
  return draws;
}

describe('resultComparator', () => {
  it('compara múltiplos bolões da Mega-Sena com cobertura e ordenação', () => {
    const bolaoA = buildBolaoFromGameLists({
      id: 'b-a',
      lottery: 'megasena',
      name: 'Bolão Família',
      gamesDezenas: [
        [4, 10, 20, 31, 40, 50], // 3 acertos
        [1, 2, 3, 4, 5, 6], // 1 acerto
      ],
    });
    const bolaoB = buildBolaoFromGameLists({
      id: 'b-b',
      lottery: 'megasena',
      name: 'Bolão Trabalho',
      gamesDezenas: [
        [4, 10, 20, 30, 41, 51], // Quadra (4 acertos)
      ],
    });

    const drawn = [4, 10, 20, 30, 42, 59];
    const report = compareResultAcrossBoloes([bolaoA, bolaoB], drawn, 'megasena');

    expect(report.totalBoloes).toBe(2);
    expect(report.totalGames).toBe(3);
    expect(report.totalWinningGames).toBe(1);
    expect(report.bestHits).toBe(4);
    expect(report.bestGame?.bolaoName).toBe('Bolão Trabalho');
    expect(report.perBolao[0].bolao.id).toBe('b-b'); // ordenado por winningCount desc
    expect(report.totals.totalQuadras).toBe(1);

    const cov4 = report.drawnNumberCoverage.find((c) => c.numero === 4);
    const cov59 = report.drawnNumberCoverage.find((c) => c.numero === 59);
    expect(cov4?.gamesCount).toBe(3);
    expect(cov59?.gamesCount).toBe(0);
  });

  it('compara +Milionária contabilizando dezenas e trevos sorteados', () => {
    const bolaoMM = buildBolaoFromGameLists({
      id: 'mm-1',
      lottery: 'maismilionaria',
      name: 'Bolão +Milionária',
      gamesDezenas: [
        [5, 12, 23, 34, 41, 48], // 6+2 -> Faixa 1
        [5, 12, 19, 25, 39, 49], // 2+1 -> Faixa 10
      ],
      gamesTrevos: [
        [2, 5],
        [2, 6],
      ],
    });

    const report = compareResultAcrossBoloes(
      [bolaoMM],
      [5, 12, 23, 34, 41, 48],
      'maismilionaria',
      [2, 5]
    );

    expect(report.totalWinningGames).toBe(2);
    expect(report.totals.maismilionariaTotals.f1).toBe(1);
    expect(report.totals.maismilionariaTotals.f10).toBe(1);
    expect(report.drawnTrevoCoverage).toEqual([
      { numero: 2, gamesCount: 2, pctOfGames: 100 },
      { numero: 5, gamesCount: 1, pctOfGames: 50 },
    ]);
  });

  it('compara resultado com os 8 palpites sugeridos do sistema (4 estratégias)', () => {
    const draws = makeMegaDraws(120);
    const stats = calculateHistoricalStats(draws, { lottery: 'megasena' });
    const rep = compareResultWithSystemSuggestions(
      stats,
      draws,
      draws[draws.length - 1].dezenas,
      'megasena',
      [],
      { k: 6, seed: 2026 }
    );

    expect(rep.items).toHaveLength(8);
    expect(rep.strategyStats).toHaveLength(4);
    expect(rep.bestHits).toBeGreaterThanOrEqual(0);

    const mmStats = calculateHistoricalStats(SEED_MAISMILIONARIA_DRAWS, {
      lottery: 'maismilionaria',
    });
    const mmRep = compareResultWithSystemSuggestions(
      mmStats,
      SEED_MAISMILIONARIA_DRAWS,
      [17, 21, 26, 34, 37, 41],
      'maismilionaria',
      [1, 6],
      { k: 6, seed: 2026 }
    );
    expect(mmRep.items).toHaveLength(8);
    expect(mmRep.strategyStats).toHaveLength(4);
  });
});
