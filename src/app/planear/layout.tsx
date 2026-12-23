import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Planear un viaje',
    description: 'Compara las formas de llegar en TransMilenio y SITP, con la hora real de cada bus',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
