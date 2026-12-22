import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Explorar rutas y estaciones',
    description: 'Rutas, troncales, estaciones y puntos de recarga de Bogotá',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
