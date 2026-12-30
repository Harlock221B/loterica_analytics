import { getLotterySpec } from './bolaoRules';
import { buildBolaoFromGameLists } from './manualImport';
import type {
  GeneratedBolao,
  HistoricalStats,
  LotteryType,
  Participant,
  PixConfig,
} from './types';

interface CompactSharedPayload {
  v: 1;
  l: LotteryType;
  n: string;
  k: number;
  q: number;
  s?: 1;
  g: number[][];
  t?: number[][];
  p?: string;
}

export interface BackupPayload {
  app: 'megabolao-analytics';
  version: 2;
  exportedAt: string;
  savedBoloes: GeneratedBolao[];
  participantsByBolao: Record<string, Participant[]>;
  checkedMap: Record<string, string[]>;
  pixConfig?: PixConfig;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(b64url.length / 4) * 4, '=');
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

/**
 * Codifica um bolão em um hash compactado URL-safe (`#bolao=...`).
 */
export function encodeBolaoToHash(bolao: GeneratedBolao, pixKey?: string): string {
  const payload: CompactSharedPayload = {
    v: 1,
    l: bolao.config.lottery ?? 'megasena',
    n: bolao.name.slice(0, 80),
    k: bolao.config.numbersPerGame,
    q: bolao.quotasCount,
    ...(bolao.config.viradaMode ? { s: 1 } : {}),
    g: bolao.games.map((game) => game.dezenas),
    ...(bolao.config.lottery === 'maismilionaria'
      ? { t: bolao.games.map((game) => game.trevos ?? [1, 2]) }
      : {}),
    ...(pixKey && pixKey.trim() ? { p: pixKey.trim().slice(0, 77) } : {}),
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `#bolao=${bytesToBase64Url(bytes)}`;
}

/**
 * Decodifica um hash `#bolao=...` e reconstrói um `GeneratedBolao` validado.
 */
export function decodeBolaoFromHash(
  rawHash: string,
  stats?: HistoricalStats
): { bolao: GeneratedBolao; pixKey?: string } | null {
  try {
    const trimmed = rawHash.trim();
    const prefix = trimmed.startsWith('#bolao=')
      ? '#bolao='
      : trimmed.startsWith('bolao=')
      ? 'bolao='
      : '';
    if (!prefix) return null;

    const encoded = trimmed.slice(prefix.length).split('&')[0];
    if (!encoded) return null;

    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<CompactSharedPayload>;

    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.g) || parsed.g.length === 0) {
      return null;
    }

    const lottery: LotteryType =
      parsed.l === 'quina'
        ? 'quina'
        : parsed.l === 'lotofacil'
        ? 'lotofacil'
        : parsed.l === 'maismilionaria'
        ? 'maismilionaria'
        : 'megasena';
    const spec = getLotterySpec(lottery);

    const games = parsed.g
      .slice(0, 50)
      .filter((row): row is number[] => Array.isArray(row))
      .map((row) =>
        Array.from(
          new Set(
            row
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 1 && n <= spec.totalBalls)
          )
        ).sort((a, b) => a - b)
      )
      .filter((row) => row.length >= spec.minNumbersPerGame && row.length <= spec.maxNumbersPerGame);

    if (games.length === 0) return null;

    const safeName =
      typeof parsed.n === 'string' && parsed.n.trim()
        ? parsed.n.trim().slice(0, 80)
        : `Bolão ${spec.name} (Compartilhado)`;
    const quotasCount =
      typeof parsed.q === 'number' && Number.isFinite(parsed.q)
        ? Math.max(1, Math.min(100, Math.floor(parsed.q)))
        : 6;

    const bolao = buildBolaoFromGameLists({
      lottery,
      name: safeName,
      gamesDezenas: games,
      ...(lottery === 'maismilionaria' && Array.isArray(parsed.t)
        ? { gamesTrevos: parsed.t }
        : {}),
      quotasCount,
      viradaMode: parsed.s === 1,
      stats: stats && stats.lottery === lottery ? stats : undefined,
      sourceLabel: 'Importado via Link / QR Code',
    });

    return {
      bolao,
      pixKey: typeof parsed.p === 'string' && parsed.p.trim() ? parsed.p.trim() : undefined,
    };
  } catch {
    return null;
  }
}

export function exportBackupJson(data: Omit<BackupPayload, 'app' | 'version' | 'exportedAt'>): string {
  const payload: BackupPayload = {
    app: 'megabolao-analytics',
    version: 2,
    exportedAt: new Date().toISOString(),
    savedBoloes: data.savedBoloes,
    participantsByBolao: data.participantsByBolao,
    checkedMap: data.checkedMap,
    pixConfig: data.pixConfig,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawJson: string): BackupPayload | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.savedBoloes)) {
      return null;
    }
    const validBoloes = parsed.savedBoloes.filter(
      (b): b is GeneratedBolao =>
        Boolean(b && typeof b.id === 'string' && Array.isArray(b.games) && b.config)
    );

    const participantsByBolao: Record<string, Participant[]> = {};
    if (parsed.participantsByBolao && typeof parsed.participantsByBolao === 'object') {
      for (const [k, v] of Object.entries(parsed.participantsByBolao)) {
        if (Array.isArray(v)) {
          participantsByBolao[k] = v.filter(
            (p): p is Participant =>
              Boolean(p && typeof p.id === 'string' && typeof p.name === 'string')
          );
        }
      }
    }

    const checkedMap: Record<string, string[]> = {};
    if (parsed.checkedMap && typeof parsed.checkedMap === 'object') {
      for (const [k, v] of Object.entries(parsed.checkedMap)) {
        if (Array.isArray(v)) {
          checkedMap[k] = v.filter((id): id is string => typeof id === 'string');
        }
      }
    }

    const pixConfig: PixConfig | undefined =
      parsed.pixConfig && typeof parsed.pixConfig.key === 'string'
        ? {
            key: parsed.pixConfig.key,
            beneficiary: String(parsed.pixConfig.beneficiary ?? ''),
            city: String(parsed.pixConfig.city ?? ''),
          }
        : undefined;

    return {
      app: 'megabolao-analytics',
      version: 2,
      exportedAt:
        typeof parsed.exportedAt === 'string'
          ? parsed.exportedAt
          : new Date().toISOString(),
      savedBoloes: validBoloes,
      participantsByBolao,
      checkedMap,
      pixConfig,
    };
  } catch {
    return null;
  }
}
