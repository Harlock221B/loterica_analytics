export type LotteryType = 'megasena' | 'quina' | 'lotofacil' | 'maismilionaria';

export interface LotterySpec {
  id: LotteryType;
  name: string;
  shortName: string;
  specialName: string;
  specialShortName: string;
  totalBalls: number; // 60 (Mega-Sena) | 80 (Quina) | 25 (Lotofácil)
  drawnBalls: number; // 6 | 5 | 15
  minNumbersPerGame: number; // 6 | 5 | 15
  maxNumbersPerGame: number; // 15 | 15 | 20
  gridRows: number; // 6 | 8 | 5
  gridCols: number; // 10 | 10 | 5
  minPrizeHits: number; // 4 (Quadra) | 2 (Duque) | 11 (11 acertos)
  antiSplitThreshold: number; // 31 (Mega/Quina) | 12 (Lotofácil)
  simpleBetPrice: number; // 6.0 | 3.0 | 3.5
  minBolaoReceiptPrice: number; // 18.0 | 15.0 | 14.0
  maxGamesPerReceipt: number; // 10 | 10 | 10
  gamesPerSheet: number; // 3 (Mega/Lotofácil) | 5 (Quina) | 2 (+Milionária)
  expectedAppearancePct: number; // 10.0 | 6.25 | 60.0 | 12.0
  expectedCycleDraws: number; // 10 | 16 | 1.67 | 8.33
  trevosTotal?: number; // 6 (+Milionária)
  trevosDrawn?: number; // 2 (+Milionária)
  minTrevosPerGame?: number; // 2 (+Milionária)
  maxTrevosPerGame?: number; // 6 (+Milionária)
}

export interface MegaSenaDraw {
  concurso: number;
  data: string; // ISO YYYY-MM-DD
  dezenas: number[]; // sorted ascending
  trevos?: number[]; // 2 trevos sorteados de 1 a 6 (+Milionária)
  isMegaDaVirada: boolean; // mantido por retrocompatibilidade (= isSpecialDraw na Mega)
  isSpecialDraw?: boolean; // Mega da Virada, Quina de São João ou Lotofácil da Independência
}

export type LotteryDraw = MegaSenaDraw;

export type HistoryDataSource =
  | 'resultadomega'
  | 'loteriascaixa'
  | 'github-mirror'
  | 'seed';

export interface HistoricalApiResponse {
  lottery: LotteryType;
  draws: MegaSenaDraw[];
  source: HistoryDataSource;
  fromCache: boolean;
  cacheLayer: 'memory' | 'file' | 'network' | 'fallback-cache' | 'seed';
  fetchedAt: string; // ISO timestamp
  expiresAt: string; // ISO timestamp
  staleWarning?: string;
}

export type WeightMode =
  | 'probabilidade'
  | 'hibrido'
  | 'equilibrado'
  | 'quentes'
  | 'atrasados';

export interface GeneratorFilters {
  blockHistorical: boolean;
  sumRange: boolean;
  evenOddBalance: boolean;
  noThreeConsecutive: boolean;
  maxPerRow: boolean;
  antiPrizeSplit: boolean;
  maxOverlap: boolean;
}

export interface GeneratorConfig {
  lottery?: LotteryType;
  name?: string;
  gamesCount: number; // 1..50
  numbersPerGame: number; // 6..15 (Mega) | 5..15 (Quina) | 15..20 (Lotofácil) | 6..12 (+Milionária)
  trevosPerGame?: number; // 2..6 (+Milionária)
  fixedTrevos?: number[];
  excludedTrevos?: number[];
  weightMode: WeightMode;
  viradaMode: boolean; // usado como "modo especial" (Virada / São João / Independência)
  fixedNumbers: number[];
  excludedNumbers: number[];
  filters: GeneratorFilters;
  customMaxOverlap?: number;
  quotasCount?: number;
  rng?: () => number;
}

export interface SumBucket {
  range: string;
  min: number;
  max: number;
  count: number;
  percentage: number;
}

export interface EvenOddBucket {
  label: string;
  evens: number;
  odds: number;
  count: number;
  percentage: number;
}

export interface PairAffinityMetric {
  a: number;
  b: number;
  count: number;
  ratePct: number;
}

export interface NumberMetric {
  dezena: number;
  globalFreq: number;
  recentFreq: number; // últimos 100 concursos (ou total se < 100)
  delay: number; // concursos desde a última aparição
  lastConcurso: number | null;
  appearanceRatePct: number; // média teórica 10.0% (Mega) | 6.25% (Quina)
  recentRatePct: number;
  cyclePressurePct: number; // 1 - exp(-delay / expectedCycleDraws) em %
  viradaFreq: number; // ocorrências em concursos especiais (Virada / São João)
  probabilityScorePct: number; // score composto 0..99.9%
}

export interface RepeatDistributionBucket {
  repeats: number;
  count: number;
  percentage: number;
}

export interface CycleStats {
  cycleNumber: number;
  drawsInCycle: number;
  missingNumbers: number[];
  avgCycleLength: number;
  totalCompletedCycles: number;
}

export interface GridLineDistribution {
  index: number;
  label: string;
  count: number;
  avgPerDraw: number;
  pct: number;
}

export interface QuadrantDistribution {
  id: string;
  label: string;
  count: number;
  avgPerDraw: number;
  pct: number;
}

export interface EndingDistribution {
  digit: number;
  label: string;
  count: number;
  pct: number;
}

export interface StructuralAverages {
  avgPrimes: number;
  avgFrame: number;
  avgCore: number;
  avgFibonacci: number;
  avgAboveThreshold: number;
}

export interface MomentumMetric {
  dezena: number;
  recentRatePct: number;
  globalRatePct: number;
  deltaPct: number;
  delay: number;
  globalFreq: number;
}

export interface TrevoMetric {
  trevo: number;
  globalFreq: number;
  recentFreq: number;
  delay: number;
  appearanceRatePct: number;
}

export interface HistoricalStats {
  lottery: LotteryType;
  totalBalls: number;
  drawnBalls: number;
  totalDraws: number;
  recentWindow: number;
  latestDraw: MegaSenaDraw | null;
  earliestDraw: MegaSenaDraw | null;
  numbers: NumberMetric[]; // 0..totalBalls-1
  trevoStats?: TrevoMetric[]; // 0..5 (+Milionária)
  topFrequent: NumberMetric[];
  topDelayed: NumberMetric[];
  topProbable: NumberMetric[];
  pairMatrix: number[][]; // totalBalls x totalBalls
  maxPairFreq: number;
  topPairs: PairAffinityMetric[];
  topPartnersByNumber: Record<number, PairAffinityMetric[]>;
  drawBitTriples: Uint32Array; // [b0, b1, b2, ...] cobrindo dezenas 1..90
  sumMean: number;
  sumStdDev: number;
  sumMedian: number;
  sumP10: number;
  sumP90: number;
  sumMin: number;
  sumMax: number;
  sumHistogram: SumBucket[];
  evenOddDistribution: EvenOddBucket[];
  repeatDistribution: RepeatDistributionBucket[];
  avgRepeatsFromPrev: number;
  latestDrawRepeats: number | null;
  currentCycle: CycleStats;
  rowDistribution: GridLineDistribution[];
  colDistribution: GridLineDistribution[];
  quadrantDistribution: QuadrantDistribution[];
  endingDistribution: EndingDistribution[];
  structuralAverages: StructuralAverages;
  momentumRanking: MomentumMetric[];
  drawnCombinations: Set<string>;
  drawnMasks: bigint[];
  viradaDrawsCount: number; // total de concursos especiais (Virada / São João)
  viradaDraws: MegaSenaDraw[];
}

export interface GeneratedGame {
  id: string;
  index: number;
  dezenas: number[];
  trevos?: number[]; // 2..6 trevos (+Milionária)
  sum: number;
  evens: number;
  odds: number;
  above31: number;
  maxRowCount: number;
  maxConsecutive: number;
  maxOverlapWithOthers: number;
  relaxedOverlapUsed: number;
  usedFallbackRelaxation: boolean;
  affinityScorePct?: number;
  locked?: boolean;
}

export interface PixConfig {
  key: string;
  beneficiary: string;
  city: string;
}

export interface GeneratedBolao {
  id: string;
  name: string;
  createdAt: string;
  config: Omit<GeneratorConfig, 'rng'>;
  games: GeneratedGame[];
  coverageCount: number; // unique numbers 1..totalBalls
  heatmap: number[]; // length totalBalls
  totalCost: number;
  quotasCount: number;
  costPerQuota: number;
  maxOverlapAllowedBase: number;
  maxOverlapAchieved: number;
  relaxationNotes: string[];
  statsSourceLabel: string;
}

export interface Participant {
  id: string;
  name: string;
  quotas: number;
  paid: boolean;
  paymentMethod: 'pix' | 'dinheiro' | 'outro';
  paidAt?: string;
  note?: string;
}

export interface BetPriceRule {
  dezenas: number;
  simpleEquiv: number;
  price: number;
  minBolaoGames: number;
  minBolaoPrice: number;
  minQuotas: number;
  maxQuotas: number;
  minQuotaPrice: number;
}

export interface CaixaAlert {
  level: 'warning' | 'info' | 'error';
  title: string;
  message: string;
}

export interface BudgetStrategyItem {
  dezenas: number;
  gamesCount: number;
  unitPrice: number;
  subtotal: number;
  simpleEquivTotal: number;
}

export interface BudgetStrategy {
  id: 'max-coverage' | 'balanced-multiplier' | 'concentrated';
  title: string;
  subtitle: string;
  description: string;
  items: BudgetStrategyItem[];
  totalCost: number;
  remainingBudget: number;
  totalSimpleEquiv: number;
  totalGames: number;
  primaryNumbersPerGame: number;
  primaryGamesCount: number;
  costPerParticipant: number;
  highlights: string[];
}

export interface MaisMilionariaTotals {
  f1: number; // 6+2
  f2: number; // 6+1/0
  f3: number; // 5+2
  f4: number; // 5+1/0
  f5: number; // 4+2
  f6: number; // 4+1/0
  f7: number; // 3+2
  f8: number; // 3+1
  f9: number; // 2+2
  f10: number; // 2+1
}

export interface PrizeTierBreakdown {
  senas: number;
  quinas: number;
  quadras: number;
  ternos: number;
  duques: number;
  lotofacil?: {
    acertos15: number;
    acertos14: number;
    acertos13: number;
    acertos12: number;
    acertos11: number;
  };
  maismilionaria?: MaisMilionariaTotals;
}

export interface GameCheckResult {
  gameId: string;
  gameIndex: number;
  dezenas: number[];
  trevos?: number[];
  matched: number[];
  matchedTrevos?: number[];
  hits: number;
  trevoHits?: number;
  tier:
    | 'sena'
    | 'quina'
    | 'quadra'
    | 'terno'
    | 'duque'
    | 'loto15'
    | 'loto14'
    | 'loto13'
    | 'loto12'
    | 'loto11'
    | 'mm1'
    | 'mm2'
    | 'mm3'
    | 'mm4'
    | 'mm5'
    | 'mm6'
    | 'mm7'
    | 'mm8'
    | 'mm9'
    | 'mm10'
    | 'none';
  multipliers: PrizeTierBreakdown;
}

export interface BolaoCheckSummary {
  drawnNumbers: number[];
  drawnTrevos?: number[];
  results: GameCheckResult[];
  totalSenas: number;
  totalQuinas: number;
  totalQuadras: number;
  totalTernos: number;
  totalDuques: number;
  totalLoto15?: number;
  totalLoto14?: number;
  totalLoto13?: number;
  totalLoto12?: number;
  totalLoto11?: number;
  maismilionariaTotals?: MaisMilionariaTotals;
  winningGamesCount: number;
}

export interface TierProbability {
  hits: number;
  exactProb: number;
  cumulativeProb: number; // P(X >= hits)
}

export interface SingleGameHitProbabilities {
  lottery: LotteryType;
  k: number;
  exact: number[]; // index 0..drawnBalls
  duque2Plus: number;
  terno3Plus: number;
  quadra4Plus: number;
  quina5Plus: number;
  sena6: number;
  officialPrizePlus: number; // 4+ na Mega, 2+ na Quina
}

export interface GameProbabilityReport {
  gameId: string;
  gameIndex: number;
  affinityScorePct: number;
  hit2PlusCount: number;
  hit2PlusPct: number;
  hit3PlusCount: number;
  hit3PlusPct: number;
  hit4PlusCount: number;
  hit4PlusPct: number;
  primaryTierLabel: string;
  primaryTierPct: number;
  highTierLabel: string;
  highTierCount: number;
  maxHistoricalHit: number;
  bestConcurso: number | null;
}

export interface HistoricalHitTierStat {
  label: string;
  minHits: number;
  drawsCount: number;
  pct: number;
}

export interface BolaoProbabilityAnalysis {
  lottery: LotteryType;
  totalGames: number;
  numbersPerGame: number;
  totalDrawsEvaluated: number;
  avgAffinityScorePct: number;
  // Cobertura combinatória real
  uniquePairs: number;
  uniqueTriples: number;
  uniqueQuads: number;
  uniqueSenas: number; // combinações únicas do prêmio principal (C(k,6) na Mega, C(k,5) na Quina)
  totalPairSlots: number;
  totalTripleSlots: number;
  totalQuadSlots: number;
  pairCoverageOfUniversePct: number;
  tripleCoverageOfUniversePct: number;
  quadCoverageOfUniversePct: number;
  ternoCoverageEfficiencyPct: number;
  quadraCoverageEfficiencyPct: number;
  // Probabilidade matemática do bolão
  chanceMultiplier: number; // Nx mais chance do prêmio principal que 1 jogo simples
  mathDuque2PlusPct: number;
  mathTerno3PlusPct: number;
  mathQuadra4PlusPct: number;
  mathQuina5PlusPct: number;
  mathSena6Pct: number;
  mathOfficialPrizePct: number; // 4+ na Mega, 2+ na Quina, 11+ na Lotofácil
  mathDuqueOdds: string;
  mathTernoOdds: string;
  mathQuadraOdds: string;
  mathQuinaOdds: string;
  mathSenaOdds: string;
  mathOfficialPrizeOdds: string;
  mathLoto12PlusPct?: number;
  mathLoto13PlusPct?: number;
  mathLoto14PlusPct?: number;
  mathLoto15Pct?: number;
  mathLoto12Odds?: string;
  mathLoto13Odds?: string;
  mathLoto14Odds?: string;
  mathLoto15Odds?: string;
  summaryRecordBadge: string;
  // Backtest histórico real (melhor acerto do bolão por concurso)
  historicalTiers: HistoricalHitTierStat[];
  historicalHit2PlusCount: number;
  historicalHit2PlusPct: number;
  historicalHit3PlusCount: number;
  historicalHit3PlusPct: number;
  historicalHit4PlusCount: number;
  historicalHit4PlusPct: number;
  historicalTotalQuadras: number;
  historicalTotalQuinas: number;
  historicalTotalSenas: number;
  bestHistoricalHit: {
    hits: number;
    concurso: number | null;
    data: string | null;
  };
  perGameReports: Record<string, GameProbabilityReport>;
}
