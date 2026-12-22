import { NextResponse } from 'next/server';
import { respond } from '@/lib/server/respond';
import { searchStops } from '@/lib/server/transit';

// GET /api/paradas?search=portal — stations and zonal stops by name, code or address
export async function GET(request: Request) {
    const search = new URL(request.url).searchParams.get('search')?.trim();
    if (!search) return NextResponse.json({ listParadas: [] });
    return respond('las paradas', async () => ({ listParadas: await searchStops(search) }), 300);
}
