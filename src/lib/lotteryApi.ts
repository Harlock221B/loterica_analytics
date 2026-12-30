import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getLotterySpec } from './bolaoRules';
import {
  OFFICIAL_LOTOFACIL_INDEPENDENCIA_CONCURSOS,
  OFFICIAL_MEGA_DA_VIRADA_CONCURSOS,
  OFFICIAL_QUINA_SAO_JOAO_CONCURSOS,
  SEED_LOTOFACIL_DRAWS,
  SEED_MAISMILIONARIA_DRAWS,
  SEED_MEGA_DA_VIRADA_DRAWS,
  SEED_QUINA_DRAWS,
} from './seedHistory';
import type {
  HistoricalApiResponse,
  HistoryDataSource,
  LotteryType,
  MegaSenaDraw,
} from './types';

// Endpoints Mega-Sena
const MEGA_PRIMARY_URL = 'https://resultadomega.com.br/api/concursos.json';
const MEGA_FALLBACK_URL = 'https://loteriascaixa-api.herokuapp.com/api/megasena';
const MEGA_MIRROR_URL =
  'https://raw.githubusercontent.com/guilhermeasn/loteria.json/master/data/megasena.json';

// Endpoints Quina
const QUINA_PRIMARY_URL = 'https://loteriascaixa-api.herokuapp.com/api/quina';
const QUINA_MIRROR_URL =
  'https://raw.githubusercontent.com/guilhermeasn/loteria.json/master/data/quina.json';
const QUINA_LATEST_URL = 'https://loteriascaixa-api.herokuapp.com/api/quina/latest';

// Endpoints Lotofácil
const LOTOFACIL_PRIMARY_URL = 'https://loteriascaixa-api.herokuapp.com/api/lotofacil';
const LOTOFACIL_MIRROR_URL =
  'https://raw.githubusercontent.com/guilhermeasn/loteria.json/master/data/lotofacil.json';
const LOTOFACIL_LATEST_URL =
  'https://loteriascaixa-api.herokuapp.com/api/lotofacil/latest';

// Endpoints +Milionária
const MAISMILIONARIA_PRIMARY_URL =
  'https://loteriascaixa-api.herokuapp.com/api/maismilionaria';
const MAISMILIONARIA_MIRROR_URL =
  'https://raw.githubusercontent.com/guilhermeasn/loteria.json/master/data/maismilionaria.json';
const MAISMILIONARIA_LATEST_URL =
  'https://loteriascaixa-api.herokuapp.com/api/maismilionaria/latest';

export const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'megabolao-cache')
  : path.join(process.cwd(), '.cache');

function getCacheFile(lottery: LotteryType): string {
  return path.join(CACHE_DIR, `${lottery}-historico.json`);
}

interface CachedPayload {
  lottery: LotteryType;
  draws: MegaSenaDraw[];
  source: HistoryDataSource;
  fetchedAtMs: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __lotteryCacheByType: Partial<Record<LotteryType, CachedPayload>> | undefined;
}

type PrimaryRawTuple = [number | string, string, Array<number | string>];

interface FallbackRawDraw {
  concurso?: number | string;
  data?: string;
  dezenas?: Array<number | string>;
  trevos?: Array<number | string>;
  trevosSorteados?: Array<number | string>;
  observacao?: string | null;
  especial?: boolean;
  tipoJogo?: string;
}

function normalizeTrevos(raw?: Array<number | string>): number[] | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const nums = raw.map((n) => Number.parseInt(String(n), 10));
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > 6)) return undefined;
  const unique = Array.from(new Set(nums));
  if (unique.length !== 2) return undefined;
  return unique.sort((a, b) => a - b);
}

function getMemCacheStore(): Partial<Record<LotteryType, CachedPayload>> {
  if (!globalThis.__lotteryCacheByType) {
    globalThis.__lotteryCacheByType = {};
  }
  return globalThis.__lotteryCacheByType;
}

function normalizeDateToIso(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const [, day, month, year] = brMatch;
    return `${year}-${month}-${day}`;
  }
  return trimmed;
}

function normalizeNumbers(
  raw: Array<number | string>,
  lottery: LotteryType
): number[] | null {
  const spec = getLotterySpec(lottery);
  if (!Array.isArray(raw) || raw.length !== spec.drawnBalls) return null;
  const nums = raw.map((n) => Number.parseInt(String(n), 10));
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > spec.totalBalls)) {
    return null;
  }
  const unique = Array.from(new Set(nums));
  if (unique.length !== spec.drawnBalls) return null;
  return unique.sort((a, b) => a - b);
}

/**
 * Identifica se um concurso da Mega-Sena pertence à Mega da Virada.
 */
export function detectIsMegaDaVirada(
  concurso: number,
  isoDate: string,
  meta?: { observacao?: string | null; especial?: boolean; tipoJogo?: string },
  yearsWithDec31Draw?: Set<number>
): boolean {
  if (OFFICIAL_MEGA_DA_VIRADA_CONCURSOS.has(concurso)) return true;

  const obs = (meta?.observacao ?? '').toLowerCase();
  const tipo = (meta?.tipoJogo ?? '').toLowerCase();
  if (obs.includes('virada') || tipo.includes('virada')) return true;

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!dateMatch) return false;
  const year = Number.parseInt(dateMatch[1], 10);
  const month = Number.parseInt(dateMatch[2], 10);
  const day = Number.parseInt(dateMatch[3], 10);

  if (month === 12 && day === 31 && year >= 2008) return true;

  if (
    month === 1 &&
    day >= 1 &&
    day <= 5 &&
    year >= 2010 &&
    concurso % 5 === 0
  ) {
    const prevYearHadDec31 = yearsWithDec31Draw?.has(year - 1) ?? false;
    if (!prevYearHadDec31) return true;
  }

  return false;
}

/**
 * Identifica se um concurso é especial (Mega da Virada ou Quina de São João).
 */
export function detectIsSpecialDraw(
  lottery: LotteryType,
  concurso: number,
  isoDate: string,
  meta?: { observacao?: string | null; especial?: boolean; tipoJogo?: string },
  yearsWithDec31Draw?: Set<number>
): boolean {
  if (lottery === 'megasena') {
    return detectIsMegaDaVirada(concurso, isoDate, meta, yearsWithDec31Draw);
  }
  if (lottery === 'maismilionaria') {
    return false;
  }

  if (lottery === 'lotofacil') {
    if (OFFICIAL_LOTOFACIL_INDEPENDENCIA_CONCURSOS.has(concurso)) return true;
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!dateMatch) return false;
    const year = Number.parseInt(dateMatch[1], 10);
    const month = Number.parseInt(dateMatch[2], 10);
    if (year < 2027 || month !== 9) return false;
    const obs = (meta?.observacao ?? '').toLowerCase();
    const tipo = (meta?.tipoJogo ?? '').toLowerCase();
    return (
      (obs.includes('independ') || tipo.includes('independ')) &&
      !obs.includes('acumul') &&
      !obs.includes('próximo') &&
      !obs.includes('proximo')
    );
  }

  if (OFFICIAL_QUINA_SAO_JOAO_CONCURSOS.has(concurso)) return true;

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!dateMatch) return false;
  const year = Number.parseInt(dateMatch[1], 10);
  const month = Number.parseInt(dateMatch[2], 10);
  const day = Number.parseInt(dateMatch[3], 10);
  if (year < 2027) return false;

  const obs = (meta?.observacao ?? '').toLowerCase();
  const tipo = (meta?.tipoJogo ?? '').toLowerCase();
  const mentionsSaoJoao =
    (obs.includes('joão') || obs.includes('joao') || tipo.includes('joao')) &&
    !obs.includes('acumul') &&
    !obs.includes('próximo') &&
    !obs.includes('proximo');
  return month === 6 && (day === 24 || (day >= 20 && mentionsSaoJoao));
}

function finalizeDraws(
  lottery: LotteryType,
  entries: Array<{
    concurso: number;
    data: string;
    dezenas: number[];
    trevos?: number[];
    meta?: { observacao?: string | null; especial?: boolean; tipoJogo?: string };
  }>
): MegaSenaDraw[] {
  const byConcurso = new Map<
    number,
    {
      concurso: number;
      data: string;
      dezenas: number[];
      trevos?: number[];
      meta?: { observacao?: string | null; especial?: boolean; tipoJogo?: string };
    }
  >();

  for (const entry of entries) {
    if (!Number.isInteger(entry.concurso) || entry.concurso <= 0) continue;
    byConcurso.set(entry.concurso, entry);
  }

  const yearsWithDec31 = new Set<number>();
  if (lottery === 'megasena') {
    for (const item of byConcurso.values()) {
      const m = /^(\d{4})-12-31$/.exec(item.data);
      if (m) yearsWithDec31.add(Number.parseInt(m[1], 10));
    }
  }

  return Array.from(byConcurso.values())
    .sort((a, b) => a.concurso - b.concurso)
    .map((item) => {
      const special = detectIsSpecialDraw(
        lottery,
        item.concurso,
        item.data,
        item.meta,
        yearsWithDec31
      );
      return {
        concurso: item.concurso,
        data: item.data,
        dezenas: item.dezenas,
        ...(item.trevos ? { trevos: item.trevos } : {}),
        isMegaDaVirada: lottery === 'megasena' ? special : false,
        isSpecialDraw: special,
      };
    });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 12_000): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MegaBolaoAnalytics/2.0',
      },
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ao consultar ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchMegaPrimary(): Promise<MegaSenaDraw[]> {
  const payload = await fetchJsonWithTimeout(MEGA_PRIMARY_URL, 12_000);
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new Error('Formato inesperado da API primária da Mega-Sena.');
  }

  const parsed: Array<{ concurso: number; data: string; dezenas: number[] }> = [];
  for (const row of payload as PrimaryRawTuple[]) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const concurso = Number.parseInt(String(row[0]), 10);
    const data = normalizeDateToIso(String(row[1]));
    const dezenas = normalizeNumbers(row[2], 'megasena');
    if (!Number.isInteger(concurso) || !dezenas) continue;
    parsed.push({ concurso, data, dezenas });
  }

  const finalized = finalizeDraws('megasena', parsed);
  if (finalized.length < 100) {
    throw new Error(`API primária Mega-Sena retornou poucos concursos (${finalized.length}).`);
  }
  return finalized;
}

async function fetchLoteriasCaixaList(
  url: string,
  lottery: LotteryType,
  timeoutMs: number
): Promise<MegaSenaDraw[]> {
  const payload = await fetchJsonWithTimeout(url, timeoutMs);
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new Error(`Formato inesperado da API LoteriasCaixa (${lottery}).`);
  }

  const parsed: Array<{
    concurso: number;
    data: string;
    dezenas: number[];
    trevos?: number[];
    meta?: { observacao?: string | null; especial?: boolean; tipoJogo?: string };
  }> = [];

  for (const row of payload as FallbackRawDraw[]) {
    if (!row || typeof row !== 'object') continue;
    const concurso = Number.parseInt(String(row.concurso ?? ''), 10);
    const data = normalizeDateToIso(String(row.data ?? ''));
    const dezenas = row.dezenas ? normalizeNumbers(row.dezenas, lottery) : null;
    if (!Number.isInteger(concurso) || !dezenas) continue;
    const trevos =
      lottery === 'maismilionaria'
        ? normalizeTrevos(row.trevos ?? row.trevosSorteados)
        : undefined;
    parsed.push({
      concurso,
      data,
      dezenas,
      ...(trevos ? { trevos } : {}),
      meta: {
        observacao: row.observacao,
        especial: row.especial,
        tipoJogo: row.tipoJogo,
      },
    });
  }

  const finalized = finalizeDraws(lottery, parsed);
  const minRequired = lottery === 'maismilionaria' ? 20 : 100;
  if (finalized.length < minRequired) {
    throw new Error(`API LoteriasCaixa (${lottery}) retornou poucos concursos (${finalized.length}).`);
  }
  return finalized;
}

async function fetchGithubMirror(
  url: string,
  lottery: LotteryType,
  latestUrl?: string
): Promise<MegaSenaDraw[]> {
  const payload = await fetchJsonWithTimeout(url, 15_000);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error(`Formato inesperado do espelho GitHub (${lottery}).`);
  }

  const parsed: Array<{ concurso: number; data: string; dezenas: number[] }> = [];
  for (const [key, rawNums] of Object.entries(payload as Record<string, Array<number | string>>)) {
    const concurso = Number.parseInt(key, 10);
    if (!Number.isInteger(concurso)) continue;
    const dezenas = normalizeNumbers(rawNums, lottery);
    if (!dezenas) continue;
    parsed.push({ concurso, data: '', dezenas });
  }

  if (latestUrl) {
    try {
      const latestRaw = (await fetchJsonWithTimeout(latestUrl, 4_000)) as FallbackRawDraw;
      if (latestRaw && typeof latestRaw === 'object') {
        const conc = Number.parseInt(String(latestRaw.concurso ?? ''), 10);
        const dezenas = latestRaw.dezenas
          ? normalizeNumbers(latestRaw.dezenas, lottery)
          : null;
        if (Number.isInteger(conc) && dezenas) {
          parsed.push({
            concurso: conc,
            data: normalizeDateToIso(String(latestRaw.data ?? '')),
            dezenas,
          });
        }
      }
    } catch {
      // Anexar o último concurso é opcional; segue com o espelho completo
    }
  }

  const finalized = finalizeDraws(lottery, parsed);
  if (finalized.length < 100) {
    throw new Error(`Espelho GitHub (${lottery}) retornou poucos concursos (${finalized.length}).`);
  }
  return finalized;
}

async function readFileCache(lottery: LotteryType): Promise<CachedPayload | null> {
  try {
    const raw = await readFile(getCacheFile(lottery), 'utf-8');
    const parsed = JSON.parse(raw) as CachedPayload;
    if (
      !parsed ||
      !Array.isArray(parsed.draws) ||
      parsed.draws.length === 0 ||
      typeof parsed.fetchedAtMs !== 'number'
    ) {
      return null;
    }
    return { ...parsed, lottery };
  } catch {
    return null;
  }
}

async function writeFileCache(payload: CachedPayload): Promise<void> {
  try {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(getCacheFile(payload.lottery), JSON.stringify(payload), 'utf-8');
  } catch {
    // Em ambientes read-only segue apenas com cache em memória
  }
}

function buildResponse(
  payload: CachedPayload,
  fromCache: boolean,
  cacheLayer: HistoricalApiResponse['cacheLayer'],
  staleWarning?: string
): HistoricalApiResponse {
  return {
    lottery: payload.lottery,
    draws: payload.draws,
    source: payload.source,
    fromCache,
    cacheLayer,
    fetchedAt: new Date(payload.fetchedAtMs).toISOString(),
    expiresAt: new Date(payload.fetchedAtMs + CACHE_TTL_MS).toISOString(),
    ...(staleWarning ? { staleWarning } : {}),
  };
}

export async function getHistoricalDraws(options?: {
  lottery?: LotteryType;
  forceRefresh?: boolean;
}): Promise<HistoricalApiResponse> {
  const lottery: LotteryType =
    options?.lottery === 'quina'
      ? 'quina'
      : options?.lottery === 'lotofacil'
      ? 'lotofacil'
      : options?.lottery === 'maismilionaria'
      ? 'maismilionaria'
      : 'megasena';
  const forceRefresh = options?.forceRefresh ?? false;
  const now = Date.now();
  const memStore = getMemCacheStore();

  if (!forceRefresh) {
    const mem = memStore[lottery];
    if (mem && now - mem.fetchedAtMs < CACHE_TTL_MS) {
      return buildResponse(mem, true, 'memory');
    }

    const disk = await readFileCache(lottery);
    if (disk && now - disk.fetchedAtMs < CACHE_TTL_MS) {
      memStore[lottery] = disk;
      return buildResponse(disk, true, 'file');
    }
  }

  const errors: string[] = [];

  if (lottery === 'megasena') {
    try {
      const draws = await fetchMegaPrimary();
      const fresh: CachedPayload = { lottery, draws, source: 'resultadomega', fetchedAtMs: Date.now() };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Erro API primária Mega-Sena');
    }

    try {
      const draws = await fetchLoteriasCaixaList(MEGA_FALLBACK_URL, 'megasena', 15_000);
      const fresh: CachedPayload = { lottery, draws, source: 'loteriascaixa', fetchedAtMs: Date.now() };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Erro fallback LoteriasCaixa Mega-Sena');
    }

    try {
      const draws = await fetchGithubMirror(MEGA_MIRROR_URL, 'megasena');
      const fresh: CachedPayload = { lottery, draws, source: 'github-mirror', fetchedAtMs: Date.now() };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Erro espelho GitHub Mega-Sena');
    }
  } else if (lottery === 'maismilionaria') {
    try {
      const draws = await fetchLoteriasCaixaList(
        MAISMILIONARIA_PRIMARY_URL,
        'maismilionaria',
        20_000
      );
      const fresh: CachedPayload = {
        lottery,
        draws,
        source: 'loteriascaixa',
        fetchedAtMs: Date.now(),
      };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(
        err instanceof Error ? err.message : 'Erro API LoteriasCaixa +Milionária'
      );
    }

    try {
      const draws = await fetchGithubMirror(
        MAISMILIONARIA_MIRROR_URL,
        'maismilionaria',
        MAISMILIONARIA_LATEST_URL
      );
      const fresh: CachedPayload = {
        lottery,
        draws,
        source: 'github-mirror',
        fetchedAtMs: Date.now(),
      };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(
        err instanceof Error ? err.message : 'Erro espelho GitHub +Milionária'
      );
    }
  } else if (lottery === 'lotofacil') {
    try {
      const draws = await fetchLoteriasCaixaList(LOTOFACIL_PRIMARY_URL, 'lotofacil', 20_000);
      const fresh: CachedPayload = { lottery, draws, source: 'loteriascaixa', fetchedAtMs: Date.now() };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Erro API LoteriasCaixa Lotofácil');
    }

    try {
      const draws = await fetchGithubMirror(
        LOTOFACIL_MIRROR_URL,
        'lotofacil',
        LOTOFACIL_LATEST_URL
      );
      const fresh: CachedPayload = { lottery, draws, source: 'github-mirror', fetchedAtMs: Date.now() };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Erro espelho GitHub Lotofácil');
    }
  } else {
    // Quina: tenta LoteriasCaixa primeiro, depois espelho GitHub (histórico completo + /latest)
    try {
      const draws = await fetchLoteriasCaixaList(QUINA_PRIMARY_URL, 'quina', 20_000);
      const fresh: CachedPayload = { lottery, draws, source: 'loteriascaixa', fetchedAtMs: Date.now() };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Erro API LoteriasCaixa Quina');
    }

    try {
      const draws = await fetchGithubMirror(QUINA_MIRROR_URL, 'quina', QUINA_LATEST_URL);
      const fresh: CachedPayload = { lottery, draws, source: 'github-mirror', fetchedAtMs: Date.now() };
      memStore[lottery] = fresh;
      await writeFileCache(fresh);
      return buildResponse(fresh, false, 'network');
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Erro espelho GitHub Quina');
    }
  }

  // Fallback para cache antigo (stale-while-error)
  const staleMem = memStore[lottery];
  if (staleMem && staleMem.draws.length > 0) {
    return buildResponse(
      staleMem,
      true,
      'fallback-cache',
      `APIs temporariamente indisponíveis. Exibindo cache salvo (${errors.join('; ')}).`
    );
  }

  const staleDisk = await readFileCache(lottery);
  if (staleDisk && staleDisk.draws.length > 0) {
    memStore[lottery] = staleDisk;
    return buildResponse(
      staleDisk,
      true,
      'fallback-cache',
      `APIs temporariamente indisponíveis. Exibindo cache em disco (${errors.join('; ')}).`
    );
  }

  const seedDraws =
    lottery === 'quina'
      ? SEED_QUINA_DRAWS
      : lottery === 'lotofacil'
      ? SEED_LOTOFACIL_DRAWS
      : lottery === 'maismilionaria'
      ? SEED_MAISMILIONARIA_DRAWS
      : SEED_MEGA_DA_VIRADA_DRAWS;
  const spec = getLotterySpec(lottery);
  const seedPayload: CachedPayload = {
    lottery,
    draws: seedDraws,
    source: 'seed',
    fetchedAtMs: Date.now(),
  };
  return buildResponse(
    seedPayload,
    true,
    'seed',
    `Sem conexão com as APIs externas no momento. Exibindo snapshot histórico da ${spec.specialName}. Clique em "Atualizar Dados" quando houver acesso à rede.`
  );
}
