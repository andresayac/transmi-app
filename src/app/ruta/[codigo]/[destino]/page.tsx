import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import RouteView from '@/components/ruta/RouteView';
import { routeAt } from '@/lib/routes';
import { getRoutesWithCode } from '@/lib/server/transit';

type Props = { params: Promise<{ codigo: string; destino: string }> };

/** /ruta/B13/portal-norte. A destination that changed its name goes to the list of the ones there are. */
async function find({ params }: Props) {
    const { codigo, destino } = await params;
    const code = decodeURIComponent(codigo);
    const ways = await getRoutesWithCode(code);
    if (!ways.length) notFound();
    const route = routeAt(ways, code, destino);
    if (!route) redirect(`/ruta/${encodeURIComponent(ways[0].codigo)}`);
    return { route, others: ways.filter((r) => r.id !== route.id) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const { route } = await find(props);
    const title = `Ruta ${route.codigo} · ${route.nombre}`;
    const description = `Buses en vivo, paradas y horarios de la ruta ${route.codigo} hacia ${route.nombre}, en Bogotá.`;
    return { title, description, openGraph: { title, description, siteName: 'TransMi' } };
}

export default async function RoutePage(props: Props) {
    const { route, others } = await find(props);
    return <RouteView key={route.id} route={route} others={others} />;
}
