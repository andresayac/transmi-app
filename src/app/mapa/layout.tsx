import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Mapa en vivo',
    description: 'Buses, estaciones y rutas de Bogotá en vivo sobre el mapa',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
