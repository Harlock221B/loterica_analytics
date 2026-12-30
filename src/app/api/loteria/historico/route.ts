import { NextRequest, NextResponse } from 'next/server';
import { getLotterySpec } from '@/lib/bolaoRules';
import { CACHE_TTL_MS, getHistoricalDraws } from '@/lib/lotteryApi';
import {
  SEED_LOTOFACIL_DRAWS,
  SEED_MAISMILIONARIA_DRAWS,
  SEED_MEGA_DA_VIRADA_DRAWS,
  SEED_QUINA_DRAWS,
} from '@/lib/seedHistory';
import type { HistoricalApiResponse, LotteryType } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function parseLottery(raw: string | null): LotteryType {
  if (raw === 'quina') return 'quina';
  if (raw === 'lotofacil') return 'lotofacil';
  if (raw === 'maismilionaria') return 'maismilionaria';
  return 'megasena';
}

export async function GET(request: NextRequest) {
  const forceParam = request.nextUrl.searchParams.get('force');
  const forceRefresh = forceParam === 'true' || forceParam === '1';
  const lottery = parseLottery(request.nextUrl.searchParams.get('loteria'));

  try {
    const data = await getHistoricalDraws({ lottery, forceRefresh });
    const cacheHeader =
      !forceRefresh && data.cacheLayer !== 'seed'
        ? 'public, s-maxage=21600, stale-while-revalidate=86400'
        : 'no-store';
    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control': cacheHeader,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Erro interno ao consultar o histórico da loteria.';
    const spec = getLotterySpec(lottery);
    const now = Date.now();
    const fallback: HistoricalApiResponse = {
      lottery,
      draws:
        lottery === 'quina'
          ? SEED_QUINA_DRAWS
          : lottery === 'lotofacil'
          ? SEED_LOTOFACIL_DRAWS
          : lottery === 'maismilionaria'
          ? SEED_MAISMILIONARIA_DRAWS
          : SEED_MEGA_DA_VIRADA_DRAWS,
      source: 'seed',
      fromCache: true,
      cacheLayer: 'seed',
      fetchedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + CACHE_TTL_MS).toISOString(),
      staleWarning: `Falha temporária no servidor (${message}). Exibindo snapshot local da ${spec.specialName}. Clique em "Atualizar" para tentar novamente.`,
    };
    return NextResponse.json(fallback, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  }
}
