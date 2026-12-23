import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import AppHeader from '@/components/layout/AppHeader';
import CompareTray from '@/components/transit/CompareTray';
import RouteRow from '@/components/transit/RouteRow';
import { routeHref } from '@/lib/routes';
import { getRoutesWithCode } from '@/lib/server/transit';

type Props = { params: Promise<{ codigo: string }> };

async function find({ params }: Props) {
    const ways = await getRoutesWithCode(decodeURIComponent((await params).codigo));
    if (!ways.length) notFound();
    return ways;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const [{ codigo }] = await find(props);
    return { title: `Ruta ${codigo}`, description: `Los sentidos de la ruta ${codigo}, con sus buses en vivo.` };
}

/** /ruta/B13: which way? */
export default async function RouteCodePage(props: Props) {
    const ways = await find(props);
    if (ways.length === 1) redirect(routeHref(ways[0]));
    return (
        <div className="safe-bottom">
            <AppHeader title={`Ruta ${ways[0].codigo}`} back="/explorar" width="narrow" />
            <main className="px-4 pt-4 lg:mx-auto lg:max-w-3xl lg:px-8">
                <p className="text-15 text-muted-foreground">¿Hacia dónde vas?</p>
                {ways.map((route) => <RouteRow key={route.id} route={route} />)}
            </main>
            <CompareTray />
        </div>
    );
}
