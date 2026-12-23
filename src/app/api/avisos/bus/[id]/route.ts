import { NextResponse } from 'next/server';
import { cancelBusAlert, cancelSchema } from '@/lib/server/busAlerts/store';

export const runtime = 'nodejs';

// DELETE /api/avisos/bus/:id { key } → { result }
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const parsed = cancelSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
    const result = await cancelBusAlert(id, parsed.data.key);
    return NextResponse.json({ result }, { status: { ok: 200, not_found: 404, forbidden: 403 }[result], headers: { 'Cache-Control': 'no-store' } });
}
