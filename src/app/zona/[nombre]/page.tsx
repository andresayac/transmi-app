import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AppHeader from '@/components/layout/AppHeader';
import CompareTray from '@/components/transit/CompareTray';
import RouteRow from '@/components/transit/RouteRow';
import { byCode, slugOf } from '@/lib/routes';
import { getZones, routesInZone } from '@/lib/server/transit';

type Props = { params: Promise<{ nombre: string }> };

/** /zona/fontibon-calle-26 */
async function find({ params }: Props) {
    const { nombre } = await params;
    return (await getZones()).find((zone) => slugOf(zone.nombre) === nombre) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const zone = await find(props);
    const title = `Zona ${zone.nombre}`;
    const description = `Las rutas del SITP en ${zone.nombre}, con sus horarios y sus buses en vivo.`;
    return { title, description, openGraph: { title, description, siteName: 'TransMi' } };
}

export default async function ZonePage(props: Props) {
    const zone = await find(props);
    const routes = (await routesInZone(zone.id)).sort(byCode);
    return (
        <div className="safe-bottom">
            <AppHeader title={zone.nombre} back="/explorar" width="narrow" />
            <main className="px-4 pt-4 lg:mx-auto lg:max-w-3xl lg:px-8 lg:pt-0">
                <p className="text-15 text-muted-foreground">{routes.length} rutas del SITP en esta zona</p>
                {routes.map((route) => <RouteRow key={route.id} route={route} />)}
            </main>
            <CompareTray />
        </div>
    );
}
