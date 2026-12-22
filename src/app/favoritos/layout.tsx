import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Guardados y ajustes',
    description: 'Tus lugares, rutas guardadas y ajustes de TransMi',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
