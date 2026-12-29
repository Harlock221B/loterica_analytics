import { describe, expect, it } from 'vitest';
import { generateMathematicalWheel, getWheelPresets } from './wheeling';

function combinationsOf<T>(arr: T[], r: number): T[][] {
  const out: T[][] = [];
  const helper = (start: number, cur: T[]) => {
    if (cur.length === r) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i <= arr.length - (r - cur.length); i++) {
      cur.push(arr[i]);
      helper(i + 1, cur);
      cur.pop();
    }
  };
  helper(0, []);
  return out;
}

describe('generateMathematicalWheel', () => {
  it('expõe presets válidos para Mega-Sena, Quina e Lotofácil', () => {
    expect(getWheelPresets('megasena').length).toBeGreaterThanOrEqual(3);
    expect(getWheelPresets('quina').length).toBeGreaterThanOrEqual(3);
    expect(getWheelPresets('lotofacil').length).toBeGreaterThanOrEqual(3);
  });

  it('garante matematicamente 100% na Mega-Sena (M=8, k=6, Quadra se 4)', () => {
    const pool = [4, 10, 17, 25, 33, 41, 49, 58];
    const res = generateMathematicalWheel({
      lottery: 'megasena',
      pool,
      k: 6,
      guaranteeHits: 4,
      ifHits: 4,
      maxGames: 20,
    });

    expect(res.exactVerification).toBe(true);
    expect(res.coveragePct).toBe(100);

    // Prova exaustiva: todo subconjunto de 4 números do pool tem >= 4 acertos em ao menos 1 jogo
    const subsets = combinationsOf(pool, 4);
    for (const sub of subsets) {
      const hit = res.games.some((g) => sub.filter((n) => g.includes(n)).length >= 4);
      expect(hit).toBe(true);
    }
  });

  it('garante matematicamente 100% na Mega-Sena (M=10, k=6, Quadra se 5)', () => {
    const pool = [1, 7, 13, 19, 25, 31, 37, 43, 49, 55];
    const res = generateMathematicalWheel({
      lottery: 'megasena',
      pool,
      k: 6,
      guaranteeHits: 4,
      ifHits: 5,
      maxGames: 30,
    });

    expect(res.exactVerification).toBe(true);
    expect(res.coveragePct).toBe(100);
    expect(res.games.length).toBeLessThanOrEqual(30);
  });

  it('garante matematicamente 100% na Quina (M=7, k=5, Terno se 3)', () => {
    const pool = [5, 14, 28, 39, 51, 66, 79];
    const res = generateMathematicalWheel({
      lottery: 'quina',
      pool,
      k: 5,
      guaranteeHits: 3,
      ifHits: 3,
      maxGames: 15,
    });

    expect(res.exactVerification).toBe(true);
    expect(res.coveragePct).toBe(100);
  });

  it('garante 100% na Lotofácil (M=17, k=15, 13 pts se 15)', () => {
    const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
    const res = generateMathematicalWheel({
      lottery: 'lotofacil',
      pool,
      k: 15,
      guaranteeHits: 13,
      ifHits: 15,
      maxGames: 20,
    });

    expect(res.exactVerification).toBe(true);
    expect(res.coveragePct).toBe(100);
    expect(res.games.every((g) => g.length === 15)).toBe(true);
  });
});
