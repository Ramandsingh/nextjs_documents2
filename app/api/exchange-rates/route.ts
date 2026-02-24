import { NextRequest, NextResponse } from 'next/server';

// In-memory cache: { [baseCurrency]: { rates, timestamp } }
const cache: Record<string, { rates: Record<string, number>; timestamp: number }> = {};
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export async function GET(request: NextRequest) {
  const base = request.nextUrl.searchParams.get('base')?.toUpperCase() || 'AUD';

  // Check cache
  const cached = cache[base];
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return NextResponse.json({
      base,
      rates: cached.rates,
      cached: true,
      last_updated: new Date(cached.timestamp).toISOString(),
    });
  }

  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${base}`, {
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      throw new Error(`Exchange rate API returned ${res.status}`);
    }

    const data = await res.json();

    if (data.result !== 'success') {
      throw new Error('Exchange rate API returned non-success result');
    }

    const rates: Record<string, number> = data.rates;

    // Update cache
    cache[base] = { rates, timestamp: Date.now() };

    return NextResponse.json({
      base,
      rates,
      cached: false,
      last_updated: data.time_last_update_utc || new Date().toISOString(),
    });
  } catch (error) {
    // If we have stale cache, return it rather than failing
    if (cached) {
      return NextResponse.json({
        base,
        rates: cached.rates,
        cached: true,
        stale: true,
        last_updated: new Date(cached.timestamp).toISOString(),
      });
    }

    return NextResponse.json(
      { error: 'Failed to fetch exchange rates' },
      { status: 502 }
    );
  }
}
