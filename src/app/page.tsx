'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calculator,
  Clover,
  Dices,
  Grid3X3,
  HelpCircle,
  Moon,
  RefreshCw,
  ScanSearch,
  SearchCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { BeginnerGuideBanner } from '@/components/BeginnerGuideBanner';
import { BolaoGeneratorView } from '@/components/BolaoGeneratorView';
import { BrandLogo } from '@/components/BrandLogo';
import { BudgetAndParticipantsView } from '@/components/BudgetAndParticipantsView';
import { PrintMirrorSheet } from '@/components/PrintMirrorSheet';
import { ResultCheckerView } from '@/components/ResultCheckerView';
import { SequenceAnalyzerView } from '@/components/SequenceAnalyzerView';
import { ShareAndPrintBar } from '@/components/ShareAndPrintBar';
import { StatsDashboard } from '@/components/StatsDashboard';
import { VolanteMirrorView } from '@/components/VolanteMirrorView';
import { getLotterySpec } from '@/lib/bolaoRules';
import { calculateHistoricalStats, generateBolao } from '@/lib/generator';
import {
  SEED_LOTOFACIL_DRAWS,
  SEED_MAISMILIONARIA_DRAWS,
  SEED_MEGA_DA_VIRADA_DRAWS,
  SEED_QUINA_DRAWS,
} from '@/lib/seedHistory';
import {
  decodeBolaoFromHash,
  exportBackupJson,
  parseBackupJson,
} from '@/lib/shareCodec';
import {
  type BudgetConfig,
  DEFAULT_BUDGET_CONFIG,
  loadFromStorage,
  saveToStorage,
  STORAGE_KEYS,
} from '@/lib/storage';
import type {
  BudgetStrategy,
  GeneratedBolao,
  HistoricalApiResponse,
  LotteryType,
  Participant,
  PixConfig,
  WeightMode,
} from '@/lib/types';

type TabId = 'dashboard' | 'analyzer' | 'generator' | 'budget' | 'volante' | 'checker';
type ThemeMode = 'light' | 'dark';

export default function HomePage() {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [selectedLottery, setSelectedLottery] = useState<LotteryType>('megasena');
  const [specialMode, setSpecialMode] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState(false);

  const [apiCache, setApiCache] = useState<
    Partial<Record<LotteryType, HistoricalApiResponse>>
  >({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [savedBoloes, setSavedBoloes] = useState<GeneratedBolao[]>([]);
  const [activeBolaoId, setActiveBolaoId] = useState<string | null>(null);
  const [checkedMap, setCheckedMap] = useState<Record<string, string[]>>({});
  const [participantsByBolao, setParticipantsByBolao] = useState<
    Record<string, Participant[]>
  >({});
  const [pixConfig, setPixConfig] = useState<PixConfig>({
    key: '',
    beneficiary: '',
    city: 'Sao Paulo',
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig>(DEFAULT_BUDGET_CONFIG);
  const [presetRequest, setPresetRequest] = useState<{
    gamesCount: number;
    numbersPerGame: number;
    weightMode?: WeightMode;
    token: number;
  } | null>(null);
  const [analyzerSeedNumbers, setAnalyzerSeedNumbers] = useState<number[] | null>(null);
  const [showBeginnerGuide, setShowBeginnerGuide] = useState<boolean>(true);

  const spec = getLotterySpec(selectedLottery);
  const isVirada = selectedLottery === 'megasena' && specialMode;
  const isQuina = selectedLottery === 'quina';
  const isLotofacil = selectedLottery === 'lotofacil';
  const isMaisMilionaria = selectedLottery === 'maismilionaria';

  const fetchHistory = useCallback(
    async (lottery: LotteryType, force = false): Promise<HistoricalApiResponse | null> => {
      if (force) setRefreshing(true);
      else setLoading(true);
      setFetchError(null);

      const url = `/api/loteria/historico?loteria=${lottery}${force ? '&force=true' : ''}`;
      try {
        let lastError: Error | null = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) {
              throw new Error(`HTTP ${res.status} ao carregar histórico.`);
            }
            const data = (await res.json()) as HistoricalApiResponse;
            setApiCache((prev) => ({ ...prev, [lottery]: data }));
            lastError = null;
            return data;
          } catch (err) {
            lastError =
              err instanceof Error ? err : new Error('Falha ao consultar API local.');
            if (attempt === 0) {
              await new Promise((resolve) => setTimeout(resolve, 700));
            }
          }
        }
        if (lastError) {
          setFetchError(lastError.message);
        }
        return null;
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    const storedTheme = loadFromStorage<ThemeMode>(STORAGE_KEYS.theme, 'light');
    const initialTheme: ThemeMode = storedTheme === 'dark' ? 'dark' : 'light';
    setTheme(initialTheme);
    document.documentElement.classList.toggle('dark', initialTheme === 'dark');

    const storedLottery = loadFromStorage<LotteryType>(
      STORAGE_KEYS.selectedLottery,
      'megasena'
    );
    const initialLottery: LotteryType =
      storedLottery === 'quina'
        ? 'quina'
        : storedLottery === 'lotofacil'
        ? 'lotofacil'
        : storedLottery === 'maismilionaria'
        ? 'maismilionaria'
        : 'megasena';
    const storedHideGuide = loadFromStorage<boolean>(
      STORAGE_KEYS.hideBeginnerGuide,
      false
    );
    setShowBeginnerGuide(!storedHideGuide);
    const storedSpecialMode = loadFromStorage<boolean>(
      STORAGE_KEYS.specialMode,
      false
    );

    const storedBoloes = loadFromStorage<GeneratedBolao[]>(STORAGE_KEYS.savedBoloes, []);
    const storedActiveId = loadFromStorage<string | null>(STORAGE_KEYS.activeBolaoId, null);
    const storedChecked = loadFromStorage<Record<string, string[]>>(
      STORAGE_KEYS.checkedGames,
      {}
    );
    const storedParticipantsByBolao = loadFromStorage<Record<string, Participant[]>>(
      STORAGE_KEYS.participantsByBolao,
      {}
    );
    const legacyParticipants = loadFromStorage<Participant[]>(
      STORAGE_KEYS.participants,
      []
    );
    const initialParticipantsByBolao =
      Object.keys(storedParticipantsByBolao).length > 0
        ? storedParticipantsByBolao
        : legacyParticipants.length > 0
        ? { [storedActiveId ?? storedBoloes[0]?.id ?? '__default__']: legacyParticipants }
        : {};
    const storedPix = loadFromStorage<PixConfig>(STORAGE_KEYS.pixConfig, {
      key: '',
      beneficiary: '',
      city: 'Sao Paulo',
    });
    const storedBudget = loadFromStorage<BudgetConfig>(
      STORAGE_KEYS.budgetConfig,
      DEFAULT_BUDGET_CONFIG
    );

    let nextLottery = initialLottery;
    let nextSpecial = Boolean(storedSpecialMode);
    let nextBoloes = storedBoloes;
    let nextActiveId = storedActiveId ?? storedBoloes[0]?.id ?? null;
    let nextPix = storedPix;

    // Importa automaticamente se a URL contiver #bolao=...
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#bolao=')) {
      const decoded = decodeBolaoFromHash(window.location.hash);
      if (decoded) {
        nextBoloes = [decoded.bolao, ...storedBoloes].slice(0, 30);
        nextActiveId = decoded.bolao.id;
        nextLottery = decoded.bolao.config.lottery ?? 'megasena';
        nextSpecial = Boolean(decoded.bolao.config.viradaMode);
        if (decoded.pixKey && !storedPix.key) {
          nextPix = { ...storedPix, key: decoded.pixKey };
        }
        setToastMessage(`Bolão "${decoded.bolao.name}" importado via Link / QR Code!`);
        setActiveTab('volante');
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}`
        );
      }
    }

    setSelectedLottery(nextLottery);
    setSpecialMode(nextSpecial);
    setSavedBoloes(nextBoloes);
    setActiveBolaoId(nextActiveId);
    setCheckedMap(storedChecked);
    setParticipantsByBolao(initialParticipantsByBolao);
    setPixConfig(nextPix);
    setBudgetConfig(storedBudget);
    setHydrated(true);

    void fetchHistory(nextLottery, false);
  }, [fetchHistory]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.theme, theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.selectedLottery, selectedLottery);
  }, [selectedLottery, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.specialMode, specialMode);
  }, [specialMode, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.savedBoloes, savedBoloes);
  }, [savedBoloes, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.activeBolaoId, activeBolaoId);
  }, [activeBolaoId, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.checkedGames, checkedMap);
  }, [checkedMap, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.participantsByBolao, participantsByBolao);
  }, [participantsByBolao, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.pixConfig, pixConfig);
  }, [pixConfig, hydrated]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.budgetConfig, budgetConfig);
  }, [budgetConfig, hydrated]);

  const handleSelectLotteryMode = (next: LotteryType, nextSpecial: boolean) => {
    setSelectedLottery(next);
    setSpecialMode(nextSpecial);
    setFetchError(null);
    if (!apiCache[next]) {
      void fetchHistory(next, false);
    }
  };

  const apiData = apiCache[selectedLottery] ?? null;
  const fallbackSeed =
    selectedLottery === 'quina'
      ? SEED_QUINA_DRAWS
      : selectedLottery === 'lotofacil'
      ? SEED_LOTOFACIL_DRAWS
      : selectedLottery === 'maismilionaria'
      ? SEED_MAISMILIONARIA_DRAWS
      : SEED_MEGA_DA_VIRADA_DRAWS;
  const draws = apiData?.draws ?? fallbackSeed;

  const allStats = useMemo(
    () => calculateHistoricalStats(draws, { lottery: selectedLottery }),
    [draws, selectedLottery]
  );
  const specialStats = useMemo(() => {
    const onlySpecial = draws.filter((d) => d.isSpecialDraw ?? d.isMegaDaVirada);
    const seedSpecial = fallbackSeed.filter((d) => d.isSpecialDraw ?? d.isMegaDaVirada);
    const base = onlySpecial.length > 0 ? onlySpecial : seedSpecial;
    return calculateHistoricalStats(base, {
      lottery: selectedLottery,
      recentWindow: base.length || 16,
    });
  }, [draws, selectedLottery, fallbackSeed]);

  const lotteryBoloes = useMemo(
    () =>
      savedBoloes.filter(
        (b) => (b.config.lottery ?? 'megasena') === selectedLottery
      ),
    [savedBoloes, selectedLottery]
  );

  const activeBolao = useMemo(
    () =>
      lotteryBoloes.find((b) => b.id === activeBolaoId) ??
      lotteryBoloes[0] ??
      null,
    [lotteryBoloes, activeBolaoId]
  );

  const activeCheckedIds = useMemo(
    () => (activeBolao ? checkedMap[activeBolao.id] ?? [] : []),
    [activeBolao, checkedMap]
  );

  const activeParticipantsKey = activeBolao?.id ?? '__default__';
  const activeParticipants = useMemo(
    () => participantsByBolao[activeParticipantsKey] ?? [],
    [participantsByBolao, activeParticipantsKey]
  );

  const handleChangeParticipants = (nextList: Participant[]) => {
    setParticipantsByBolao((prev) => ({
      ...prev,
      [activeParticipantsKey]: nextList,
    }));
  };

  const handleBolaoGenerated = (bolao: GeneratedBolao) => {
    setSavedBoloes((prev) => [bolao, ...prev].slice(0, 30));
    setActiveBolaoId(bolao.id);
  };

  const handleUpdateBolao = (updated: GeneratedBolao) => {
    setSavedBoloes((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  };

  const handleDeleteBolao = (id: string) => {
    setSavedBoloes((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (activeBolaoId === id) {
        const nextSame = next.find(
          (b) => (b.config.lottery ?? 'megasena') === selectedLottery
        );
        setActiveBolaoId(nextSame?.id ?? null);
      }
      return next;
    });
    setCheckedMap((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setParticipantsByBolao((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const handleGenerateMixedStrategy = (strategy: BudgetStrategy) => {
    const created: GeneratedBolao[] = [];
    strategy.items.forEach((item, idx) => {
      if (item.gamesCount <= 0) return;
      try {
        const bolao = generateBolao(
          {
            lottery: selectedLottery,
            name: `${strategy.title} — Recibo ${idx + 1} (${item.gamesCount}x ${item.dezenas} dez.)`,
            gamesCount: item.gamesCount,
            numbersPerGame: item.dezenas,
            weightMode: 'probabilidade',
            viradaMode: specialMode,
            fixedNumbers: [],
            excludedNumbers: [],
            filters: {
              blockHistorical: true,
              sumRange: true,
              evenOddBalance: true,
              noThreeConsecutive: true,
              maxPerRow: true,
              antiPrizeSplit: true,
              maxOverlap: true,
            },
            quotasCount: Math.max(1, budgetConfig.participantsCount),
          },
          allStats
        );
        created.push(bolao);
      } catch {
        // Ignora caso algum sub-recibo exceda limites
      }
    });
    if (created.length > 0) {
      setSavedBoloes((prev) => [...created, ...prev].slice(0, 30));
      setActiveBolaoId(created[0].id);
      setToastMessage(
        `${created.length} recibos gerados automaticamente para "${strategy.title}"!`
      );
      setActiveTab('generator');
    }
  };

  const handleExportBackup = () =>
    exportBackupJson({
      savedBoloes,
      participantsByBolao,
      checkedMap,
      pixConfig,
    });

  const handleImportBackup = (rawJson: string): { ok: boolean; message: string } => {
    const parsed = parseBackupJson(rawJson);
    if (!parsed) {
      return { ok: false, message: 'Arquivo JSON inválido ou incompatível.' };
    }
    setSavedBoloes(parsed.savedBoloes.slice(0, 30));
    setParticipantsByBolao(parsed.participantsByBolao);
    setCheckedMap(parsed.checkedMap);
    if (parsed.pixConfig) setPixConfig(parsed.pixConfig);
    if (parsed.savedBoloes.length > 0) {
      setActiveBolaoId(parsed.savedBoloes[0].id);
    }
    setToastMessage(`Backup restaurado (${parsed.savedBoloes.length} bolões)!`);
    return {
      ok: true,
      message: `${parsed.savedBoloes.length} bolões restaurados com sucesso!`,
    };
  };

  const handleToggleGameChecked = (gameId: string) => {
    if (!activeBolao) return;
    setCheckedMap((prev) => {
      const current = new Set(prev[activeBolao.id] ?? []);
      if (current.has(gameId)) current.delete(gameId);
      else current.add(gameId);
      return { ...prev, [activeBolao.id]: Array.from(current) };
    });
  };

  const handleToggleManyChecked = (gameIds: string[], checked: boolean) => {
    if (!activeBolao) return;
    setCheckedMap((prev) => {
      const current = new Set(prev[activeBolao.id] ?? []);
      for (const id of gameIds) {
        if (checked) current.add(id);
        else current.delete(id);
      }
      return { ...prev, [activeBolao.id]: Array.from(current) };
    });
  };

  const handleApplyStrategyToGenerator = (
    gamesCount: number,
    numbersPerGame: number,
    weightMode?: WeightMode
  ) => {
    setPresetRequest({ gamesCount, numbersPerGame, weightMode, token: Date.now() });
    setActiveTab('generator');
  };

  const handleAnalyzeNumbers = (numbers: number[]) => {
    setAnalyzerSeedNumbers([...numbers]);
    setActiveTab('analyzer');
  };

  const handleSaveFromAnalyzer = (bolao: GeneratedBolao, openVolante = false) => {
    handleBolaoGenerated(bolao);
    setToastMessage(`Bolão "${bolao.name}" salvo com sucesso!`);
    if (openVolante) setActiveTab('volante');
  };

  const tabs: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Início & Números', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'analyzer', label: 'Palpites & Raio-X', icon: <ScanSearch className="h-4 w-4" /> },
    { id: 'generator', label: 'Criar Bolão', icon: <Dices className="h-4 w-4" /> },
    { id: 'budget', label: 'Dividir Valor', icon: <Calculator className="h-4 w-4" /> },
    { id: 'volante', label: 'Volante no Papel', icon: <Grid3X3 className="h-4 w-4" /> },
    { id: 'checker', label: 'Conferir Prêmio', icon: <SearchCheck className="h-4 w-4" /> },
  ];

  const handleDismissGuide = () => {
    setShowBeginnerGuide(false);
    saveToStorage(STORAGE_KEYS.hideBeginnerGuide, true);
  };

  const handleShowGuide = () => {
    setShowBeginnerGuide(true);
    saveToStorage(STORAGE_KEYS.hideBeginnerGuide, false);
  };

  const sourceBadge = apiData
    ? apiData.source === 'resultadomega'
      ? 'ResultadoMega'
      : apiData.source === 'loteriascaixa'
      ? 'LoteriasCaixa API'
      : apiData.source === 'github-mirror'
      ? 'Espelho GitHub'
      : 'Snapshot Offline'
    : 'Carregando...';

  const activeTabClass = isMaisMilionaria
    ? 'bg-sky-600 text-white shadow-sm'
    : isLotofacil
    ? 'bg-purple-600 text-white shadow-sm'
    : isQuina
    ? 'bg-indigo-600 text-white shadow-sm'
    : isVirada
    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm'
    : 'bg-emerald-600 text-white shadow-sm';

  return (
    <>
      <div
        className={`no-print min-h-screen transition-colors duration-200 ${
          isMaisMilionaria
            ? 'bg-[radial-gradient(ellipse_at_top,_rgba(2,132,199,0.10),_transparent_50%),_#f3f6f8] dark:bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.15),_transparent_50%),_#0f172a]'
            : isLotofacil
            ? 'bg-[radial-gradient(ellipse_at_top,_rgba(147,51,234,0.09),_transparent_50%),_#f3f6f8] dark:bg-[radial-gradient(ellipse_at_top,_rgba(168,85,247,0.14),_transparent_50%),_#0f172a]'
            : isQuina
            ? 'bg-[radial-gradient(ellipse_at_top,_rgba(79,70,229,0.08),_transparent_50%),_#f3f6f8] dark:bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.14),_transparent_50%),_#0f172a]'
            : isVirada
            ? 'bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.10),_transparent_50%),_#f6f7f4] dark:bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.14),_transparent_50%),_#0f172a]'
            : 'bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.09),_transparent_50%),_#f3f6f8] dark:bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.14),_transparent_50%),_#0f172a]'
        }`}
      >
        {/* Header limpo, luminoso e moderno */}
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 shadow-sm backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <BrandLogo lottery={selectedLottery} specialMode={specialMode} size="md" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                      MegaBolão{' '}
                      <span
                        className={
                          isMaisMilionaria
                            ? 'text-sky-600 dark:text-sky-400'
                            : isLotofacil
                            ? 'text-purple-600 dark:text-purple-400'
                            : isQuina
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : isVirada
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        Analytics
                      </span>
                    </h1>
                    {specialMode && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                        <Sparkles className="h-3 w-3" /> {spec.specialName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isVirada ? (
                      <>
                        <strong className="font-semibold text-amber-700 dark:text-amber-300">
                          {allStats.viradaDrawsCount} edições Virada
                        </strong>{' '}
                        + base{' '}
                        <strong className="font-semibold text-slate-700 dark:text-slate-200">
                          {allStats.totalDraws.toLocaleString('pt-BR')} concursos
                        </strong>
                      </>
                    ) : isQuina && specialMode ? (
                      <>
                        <strong className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {allStats.viradaDrawsCount} edições São João
                        </strong>{' '}
                        + base{' '}
                        <strong className="font-semibold text-slate-700 dark:text-slate-200">
                          {allStats.totalDraws.toLocaleString('pt-BR')} concursos
                        </strong>
                      </>
                    ) : isLotofacil && specialMode ? (
                      <>
                        <strong className="font-semibold text-purple-700 dark:text-purple-300">
                          {allStats.viradaDrawsCount} edições Independência
                        </strong>{' '}
                        + base{' '}
                        <strong className="font-semibold text-slate-700 dark:text-slate-200">
                          {allStats.totalDraws.toLocaleString('pt-BR')} concursos
                        </strong>
                      </>
                    ) : (
                      <>
                        <strong className="font-semibold text-slate-800 dark:text-slate-100">
                          {allStats.totalDraws.toLocaleString('pt-BR')} concursos
                        </strong>{' '}
                        da {spec.name}
                      </>
                    )}{' '}
                    • {sourceBadge}
                    {apiData?.fromCache ? ' (cache 6h)' : ''}
                  </p>
                </div>
              </div>

              {/* Seletor global das 5 modalidades */}
              <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => handleSelectLotteryMode('megasena', false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    selectedLottery === 'megasena' && !specialMode
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300'
                  }`}
                >
                  Mega-Sena
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLotteryMode('megasena', true)}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    isVirada
                      ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm'
                      : 'text-amber-700 hover:text-amber-800 dark:text-amber-300 dark:hover:text-amber-200'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Virada
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLotteryMode('maismilionaria', false)}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    isMaisMilionaria
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-sky-700 hover:text-sky-800 dark:text-sky-300 dark:hover:text-sky-200'
                  }`}
                >
                  <Clover className="h-3.5 w-3.5" />
                  +Milionária
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLotteryMode('quina', false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    isQuina
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-indigo-700 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-indigo-200'
                  }`}
                >
                  Quina
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLotteryMode('lotofacil', false)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    isLotofacil
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-purple-700 hover:text-purple-800 dark:text-purple-300 dark:hover:text-purple-200'
                  }`}
                >
                  Lotofácil
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ShareAndPrintBar
                activeBolao={activeBolao}
                participants={activeParticipants}
                pixConfig={pixConfig}
                compact
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
              />
              {!showBeginnerGuide && (
                <button
                  type="button"
                  onClick={handleShowGuide}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                  title="Mostrar guia passo a passo para iniciantes"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Como usar?
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchHistory(selectedLottery, true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title="Forçar atualização da API (ignora cache de 6h)"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? 'Atualizando...' : 'Atualizar'}
              </button>
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
                title="Alternar entre tema Claro e Noturno Suave"
              >
                {theme === 'light' ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-slate-600" />
                    Suave
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-300" />
                    Claro
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Navegação em abas */}
          <div className="mx-auto max-w-7xl overflow-x-auto px-4 sm:px-6">
            <nav className="flex gap-1.5 pb-2.5">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                const isVolante = tab.id === 'volante';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                      isActive
                        ? activeTabClass
                        : isVolante
                        ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                    {isVolante && activeBolao && (
                      <span
                        className={`ml-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                          isActive
                            ? 'bg-white/25 text-white'
                            : 'bg-amber-200/80 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200'
                        }`}
                      >
                        {activeCheckedIds.length}/{activeBolao.games.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        {/* Conteúdo Principal */}
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {showBeginnerGuide && (
            <BeginnerGuideBanner
              lotteryName={isVirada ? 'Mega da Virada' : spec.name}
              onGoAnalyzer={() => setActiveTab('analyzer')}
              onGoGenerator={() => setActiveTab('generator')}
              onGoBudget={() => setActiveTab('budget')}
              onGoVolante={() => setActiveTab('volante')}
              onGoChecker={() => setActiveTab('checker')}
              onDismiss={handleDismissGuide}
            />
          )}

          {isMaisMilionaria && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200">
              <Clover className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                <strong>Como funciona a +Milionária:</strong> você escolhe de{' '}
                <strong>6 a 12 números</strong> (de 01 a 50) +{' '}
                <strong>2 a 6 Trevos da Sorte</strong> (de 01 a 06). São{' '}
                <strong>10 faixas de prêmio</strong> e prêmio principal mínimo de{' '}
                <strong>R$ 10 milhões</strong>!
              </span>
            </div>
          )}

          {toastMessage && (
            <div className="mb-5 flex items-center justify-between gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900 shadow-sm dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
              <span>✓ {toastMessage}</span>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="text-emerald-700 hover:underline dark:text-emerald-300"
              >
                Fechar
              </button>
            </div>
          )}

          {(apiData?.staleWarning || fetchError) && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{apiData?.staleWarning ?? fetchError}</span>
            </div>
          )}

          {loading && !apiData ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
              <RefreshCw className="mb-3 h-8 w-8 animate-spin text-emerald-600 dark:text-emerald-400" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Carregando histórico completo da {spec.name}...
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Consultando `/api/loteria/historico?loteria={selectedLottery}` com cache de 6 horas.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <StatsDashboard
                  lottery={selectedLottery}
                  allDraws={draws}
                  allStats={allStats}
                  specialStats={specialStats}
                  specialMode={specialMode}
                  onToggleSpecialMode={setSpecialMode}
                  isDark={theme === 'dark'}
                  onQuickHighProb={() =>
                    handleApplyStrategyToGenerator(
                      6,
                      spec.minNumbersPerGame,
                      'probabilidade'
                    )
                  }
                  onOpenAnalyzer={() => setActiveTab('analyzer')}
                />
              )}

              {activeTab === 'analyzer' && (
                <SequenceAnalyzerView
                  lottery={selectedLottery}
                  stats={allStats}
                  allDraws={draws}
                  specialMode={specialMode}
                  savedBoloes={lotteryBoloes}
                  seedNumbers={analyzerSeedNumbers}
                  onClearSeedNumbers={() => setAnalyzerSeedNumbers(null)}
                  onSaveBolao={handleSaveFromAnalyzer}
                />
              )}

              {activeTab === 'generator' && (
                <BolaoGeneratorView
                  lottery={selectedLottery}
                  stats={allStats}
                  specialMode={specialMode}
                  onToggleSpecialMode={setSpecialMode}
                  savedBoloes={lotteryBoloes}
                  activeBolao={activeBolao}
                  onSelectBolao={setActiveBolaoId}
                  onDeleteBolao={handleDeleteBolao}
                  onUpdateBolao={handleUpdateBolao}
                  onBolaoGenerated={handleBolaoGenerated}
                  onAnalyzeGame={handleAnalyzeNumbers}
                  onOpenVolante={() => setActiveTab('volante')}
                  presetRequest={presetRequest}
                />
              )}

              {activeTab === 'budget' && (
                <BudgetAndParticipantsView
                  lottery={selectedLottery}
                  budgetConfig={budgetConfig}
                  onChangeBudgetConfig={setBudgetConfig}
                  participants={activeParticipants}
                  onChangeParticipants={handleChangeParticipants}
                  allBoloes={savedBoloes}
                  participantsByBolao={participantsByBolao}
                  pixConfig={pixConfig}
                  onChangePixConfig={setPixConfig}
                  activeBolao={activeBolao}
                  onApplyStrategyToGenerator={handleApplyStrategyToGenerator}
                  onGenerateMixedStrategy={handleGenerateMixedStrategy}
                />
              )}

              {activeTab === 'volante' && (
                <VolanteMirrorView
                  bolao={activeBolao}
                  checkedGameIds={activeCheckedIds}
                  onToggleGameChecked={handleToggleGameChecked}
                  onToggleManyChecked={handleToggleManyChecked}
                  onGoToGenerator={() => setActiveTab('generator')}
                />
              )}

              {activeTab === 'checker' && (
                <ResultCheckerView
                  lottery={selectedLottery}
                  activeBolao={activeBolao}
                  savedBoloes={lotteryBoloes}
                  stats={allStats}
                  specialMode={specialMode}
                  allDraws={draws}
                  latestDraw={allStats.latestDraw}
                  specialDraws={allStats.viradaDraws}
                  participants={activeParticipants}
                  participantsByBolao={participantsByBolao}
                  onSelectBolao={setActiveBolaoId}
                  onRefreshApi={() => fetchHistory(selectedLottery, true)}
                  refreshing={refreshing}
                />
              )}
            </>
          )}
        </main>

        <footer className="mt-10 border-t border-slate-200 bg-white/70 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          MegaBolão Analytics • Mega-Sena, Virada, +Milionária, Quina &amp; Lotofácil • Dados salvos
          localmente no seu navegador. Jogue com responsabilidade (+18).
        </footer>
      </div>

      <PrintMirrorSheet
        bolao={activeBolao}
        participants={activeParticipants}
        checkedGameIds={activeCheckedIds}
      />
    </>
  );
}
