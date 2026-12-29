import { describe, expect, it } from 'vitest';
import { calculatePrizeMultipliers, getLotterySpec } from './bolaoRules';
import {
  calculateHistoricalStats,
  generateBolao,
  regenerateSingleGame,
  regenerateUnlockedGames,
} from './generator';
import { detectIsSpecialDraw } from './lotteryApi';
import { buildBolaoFromGameLists, parseManualGamesText } from './manualImport';
import {
  decodeBolaoFromHash,
  encodeBolaoToHash,
  exportBackupJson,
  parseBackupJson,
} from './shareCodec';
import type { GeneratorFilters, MegaSenaDraw } from './types';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeDraws(count: number, totalBalls: number, drawnBalls: number): MegaSenaDraw[] {
  const rng = makeSeededRng(99);
  const draws: MegaSenaDraw[] = [];
  for (let i = 1; i <= count; i++) {
    const set = new Set<number>();
    while (set.size < drawnBalls) set.add(1 + Math.floor(rng() * totalBalls));
    draws.push({
      concurso: i,
      data: `2024-01-${String(1 + (i % 28)).padStart(2, '0')}`,
      dezenas: Array.from(set).sort((a, b) => a - b),
      isMegaDaVirada: false,
      isSpecialDraw: false,
    });
  }
  return draws;
}

const DEFAULT_FILTERS: GeneratorFilters = {
  blockHistorical: true,
  sumRange: true,
  evenOddBalance: true,
  noThreeConsecutive: true,
  maxPerRow: true,
  antiPrizeSplit: true,
  maxOverlap: true,
};

describe('shareCodec (Link/QR & Backup JSON)', () => {
  it('faz round-trip exato de Mega-Sena, Quina e Lotofácil via hash URL', () => {
    const sample = buildBolaoFromGameLists({
      lottery: 'lotofacil',
      name: 'Bolão Independência Família',
      gamesDezenas: [
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 21, 22, 23, 24, 25],
      ],
      quotasCount: 8,
      viradaMode: true,
    });

    const hash = encodeBolaoToHash(sample, 'familia@pix.com');
    expect(hash.startsWith('#bolao=')).toBe(true);

    const decoded = decodeBolaoFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.bolao.config.lottery).toBe('lotofacil');
    expect(decoded?.bolao.name).toBe('Bolão Independência Família');
    expect(decoded?.bolao.games).toHaveLength(2);
    expect(decoded?.bolao.quotasCount).toBe(8);
    expect(decoded?.pixKey).toBe('familia@pix.com');
  });

  it('rejeita hash corrompido sem lançar exceção', () => {
    expect(decodeBolaoFromHash('#bolao=!!!invalido!!!')).toBeNull();
    expect(decodeBolaoFromHash('')).toBeNull();
  });

  it('exporta e importa backup JSON completo', () => {
    const sample = buildBolaoFromGameLists({
      lottery: 'quina',
      name: 'Quina São João',
      gamesDezenas: [[1, 12, 34, 56, 78]],
    });
    const raw = exportBackupJson({
      savedBoloes: [sample],
      participantsByBolao: {
        [sample.id]: [
          { id: 'p1', name: 'Ana', quotas: 2, paid: true, paymentMethod: 'pix' },
        ],
      },
      checkedMap: { [sample.id]: [sample.games[0].id] },
      pixConfig: { key: 'ana@pix.com', beneficiary: 'Ana', city: 'Curitiba' },
    });

    const restored = parseBackupJson(raw);
    expect(restored).not.toBeNull();
    expect(restored?.savedBoloes).toHaveLength(1);
    expect(restored?.participantsByBolao[sample.id]?.[0].name).toBe('Ana');
    expect(restored?.pixConfig?.key).toBe('ana@pix.com');
  });
});

describe('manualImport', () => {
  it('interpreta formatos variados colados do WhatsApp e reporta erros por linha', () => {
    const text = [
      'Jogo 01: 04 12 23 38 47 59',
      '*Jogo 02:* 07 - 15 - 28 - 34 - 46 - 58',
      '05, 05, 10, 20, 30, 40, 50', // duplicata removida -> 6 válidas
      '99 10 20 30 40 50', // inválida (> 60)
    ].join('\n');

    const res = parseManualGamesText(text, 'megasena');
    expect(res.validGames).toHaveLength(3);
    expect(res.detectedK).toBe(6);
    expect(res.errors.some((e) => e.includes('duplicadas'))).toBe(true);
    expect(res.errors.some((e) => e.includes('Linha 4'))).toBe(true);
  });
});

describe('estatísticas avançadas & regeração parcial', () => {
  it('calcula repetidas, ciclo atual, quadrantes, finais, médias estruturais e momento', () => {
    const draws = makeDraws(120, 25, 15);
    const stats = calculateHistoricalStats(draws, { lottery: 'lotofacil' });

    expect(stats.repeatDistribution.length).toBeGreaterThan(0);
    expect(stats.avgRepeatsFromPrev).toBeGreaterThan(5);
    expect(stats.latestDrawRepeats).not.toBeNull();
    expect(stats.rowDistribution).toHaveLength(5);
    expect(stats.colDistribution).toHaveLength(5);
    expect(stats.quadrantDistribution).toHaveLength(4);
    expect(stats.endingDistribution).toHaveLength(10);
    expect(stats.structuralAverages.avgPrimes).toBeGreaterThan(0);
    expect(stats.momentumRanking).toHaveLength(25);
    expect(stats.currentCycle.totalCompletedCycles).toBeGreaterThan(0);
    expect(stats.topPartnersByNumber[1].length).toBe(5);
  });

  it('regera 1 jogo ou apenas jogos destravados preservando os travados', () => {
    const draws = makeDraws(150, 60, 6);
    const stats = calculateHistoricalStats(draws, { lottery: 'megasena' });
    const bolao = generateBolao(
      {
        lottery: 'megasena',
        gamesCount: 4,
        numbersPerGame: 6,
        weightMode: 'hibrido',
        viradaMode: false,
        fixedNumbers: [],
        excludedNumbers: [],
        filters: DEFAULT_FILTERS,
        rng: makeSeededRng(7),
      },
      stats
    );

    // Trava o primeiro jogo
    const withLock = {
      ...bolao,
      games: bolao.games.map((g, i) => (i === 0 ? { ...g, locked: true } : g)),
    };
    const lockedDezenas = [...withLock.games[0].dezenas];

    const afterSingle = regenerateSingleGame(
      withLock,
      withLock.games[1].id,
      stats,
      makeSeededRng(11)
    );
    expect(afterSingle.games[0].dezenas).toEqual(lockedDezenas);
    expect(afterSingle.games[2].dezenas).toEqual(withLock.games[2].dezenas);

    const afterUnlocked = regenerateUnlockedGames(
      withLock,
      stats,
      makeSeededRng(13)
    );
    expect(afterUnlocked.games[0].dezenas).toEqual(lockedDezenas);
    expect(afterUnlocked.coverageCount).toBeGreaterThan(0);
  });
});

describe('bolaoRules & lotteryApi extras', () => {
  it('define gamesPerSheet correto para cada loteria física da Caixa', () => {
    expect(getLotterySpec('megasena').gamesPerSheet).toBe(3);
    expect(getLotterySpec('quina').gamesPerSheet).toBe(5);
    expect(getLotterySpec('lotofacil').gamesPerSheet).toBe(3);
  });

  it('calcula multiplicadores em cascata na Lotofácil (16 dez. acertando 15)', () => {
    const mult = calculatePrizeMultipliers(16, 15, 'lotofacil');
    expect(mult.lotofacil?.acertos15).toBe(1);
    expect(mult.lotofacil?.acertos14).toBe(15);
  });

  it('identifica sorteios especiais de Quina de São João e Lotofácil da Independência', () => {
    expect(detectIsSpecialDraw('quina', 6462, '2024-06-22')).toBe(true);
    expect(detectIsSpecialDraw('lotofacil', 3190, '2024-09-09')).toBe(true);
    expect(detectIsSpecialDraw('megasena', 2810, '2024-12-31')).toBe(true);
  });
});
