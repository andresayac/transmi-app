import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StationView from '@/components/estacion/StationView';
import { getStation } from '@/lib/server/transit';

type Props = { params: Promise<{ codigo: string }> };

/** /estacion/TM0002, /estacion/151A01 */
async function find({ params }: Props) {
    return (await getStation(decodeURIComponent((await params).codigo))) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
    const station = await find(props);
    const title = `${station.sistema === 'TransMilenio' ? 'Estación' : 'Paradero'} ${station.nombre}`;
    const description = `Los próximos buses en ${station.nombre} (${station.direccion}) y las rutas que paran ahí.`;
    return { title, description, openGraph: { title, description, siteName: 'TransMi' } };
}

export default async function StationPage(props: Props) {
    const station = await find(props);
    return <StationView key={station.id} station={station} />;
}
