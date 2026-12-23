import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FileText } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';
import CompareTray from '@/components/transit/CompareTray';
import LineDiagram from '@/components/transit/LineDiagram';
import RouteRow from '@/components/transit/RouteRow';
import ShareButton from '@/components/ui/ShareButton';
import { readableOn } from '@/lib/color';
import { byCode, stopHref, troncalHref } from '@/lib/routes';
import { getRoutes, getTroncales, getTroncalStations } from '@/lib/server/transit';

type Props = { params: Promise<{ letra: string }> };

/** /troncal/A */
async function find({ params }: Props) {
    const { letra } = await params;
    return (await getTroncales()).find((t) => t.letra.toLowerCase() === letra.toLowerCase()) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const troncal = await find(props);
    const title = `Troncal ${troncal.letra} · ${troncal.nombre}`;
    const description = `Las estaciones de la troncal ${troncal.nombre} en orden, y las rutas que van hacia ella.`;
    return { title, description, openGraph: { title, description, siteName: 'TransMi' } };
}

export default async function TroncalPage(props: Props) {
    const troncal = await find(props);
    const [stations, routes] = await Promise.all([getTroncalStations(troncal.id), getRoutes().catch(() => [])]);
    // The letter of a TransMilenio route is the troncal where it ends
    const towards = routes.filter((r) => r.tipoServicio === 'TransMilenio' && r.codigo.toUpperCase().startsWith(troncal.letra) && /^[A-Z]\d+$/i.test(r.codigo)).sort(byCode);

    const closed = stations.filter((s) => s.closed).length;

    return (
        <div className="safe-bottom">
            <AppHeader
                title={`Troncal ${troncal.nombre}`}
                back="/explorar"
                width="narrow"
                right={<ShareButton title={`Troncal ${troncal.nombre}`} text={`Las estaciones de la troncal ${troncal.nombre}`} path={troncalHref(troncal.letra)} label={`Compartir la troncal ${troncal.nombre}`} />}
            />
            <main className="space-y-7 px-4 pt-4 lg:mx-auto lg:max-w-3xl lg:px-8 lg:pt-0">
                <div className="flex items-center gap-3">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-signage text-34 font-bold" style={{ backgroundColor: troncal.color, color: readableOn(troncal.color) }}>{troncal.letra}</span>
                    <div>
                        <p className="text-15">
                            {stations.length} estaciones, en orden
                            {closed > 0 && <span className="text-muted-foreground"> ({closed} {closed === 1 ? 'cerrada' : 'cerradas'} por ahora)</span>}
                        </p>
                        {troncal.ruta_esquema_pdf && (
                            <a href={troncal.ruta_esquema_pdf} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-14 text-muted-foreground underline underline-offset-4 hover:text-foreground">
                                <FileText className="h-4 w-4" aria-hidden /> Esquema oficial (PDF)
                            </a>
                        )}
                    </div>
                </div>

                <LineDiagram
                    color={troncal.color}
                    rowHeight={56}
                    stops={stations.map((s) => ({
                        id: s.id,
                        name: s.nombre,
                        sub: s.closed ? 'Cerrada por ahora' : s.direccion,
                        isPortal: /portal/i.test(s.nombre),
                        active: !s.closed,
                        href: s.closed ? undefined : stopHref(s.codigo),
                    }))}
                />

                {towards.length > 0 && (
                    <section aria-labelledby="rutas-hacia">
                        <h2 id="rutas-hacia" className="font-signage text-24 font-bold leading-tight">Rutas que van hacia aquí</h2>
                        <p className="text-13 text-muted-foreground">Las que empiezan por {troncal.letra}: la letra dice en qué troncal terminan.</p>
                        {towards.map((route) => <RouteRow key={route.id} route={route} />)}
                    </section>
                )}
            </main>
            <CompareTray />
        </div>
    );
}
