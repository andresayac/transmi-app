import { badRequest, num, respond } from '@/lib/server/respond';
import { rateLimit, tooMany } from '@/lib/server/rateLimit';
import { planTrip } from '@/lib/server/transit';
import type { PlanPlace, PlanResponse } from '@/types/transit';

const limit = rateLimit('plan', 300);

// GET /api/plan?fromLat&fromLng&fromName&toLat&toLng&toName[&date=yyyy-MM-dd&time=HH:mm[&llegar=1]]
export async function GET(request: Request) {
    const { searchParams: q } = new URL(request.url);
    const fromLat = num(q.get('fromLat')), fromLng = num(q.get('fromLng'));
    const toLat = num(q.get('toLat')), toLng = num(q.get('toLng'));
    if (fromLat === null || fromLng === null || toLat === null || toLng === null) {
        return badRequest('Faltan las coordenadas de origen o destino');
    }
    const date = q.get('date') || undefined, time = q.get('time') || undefined;
    if ((date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) || (time && !/^\d{2}:\d{2}(:\d{2})?$/.test(time))) return badRequest('La fecha o la hora no son válidas');
    const wait = limit(request);
    if (wait) return tooMany('Planeaste muchos viajes seguidos.', wait);

    const from: PlanPlace = { name: q.get('fromName') || 'Origen', lat: fromLat, lng: fromLng };
    const to: PlanPlace = { name: q.get('toName') || 'Destino', lat: toLat, lng: toLng };

    return respond('el plan de viaje', async (): Promise<PlanResponse> => {
        const itineraries = await planTrip(from, to, { date, time, arriveBy: q.get('llegar') === '1' });
        return { itineraries, from, to, requestedAt: new Date().toISOString() };
    }); // Never cached on the way: a plan is about this minute's buses
}
