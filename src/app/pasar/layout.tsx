import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Pasar a otro teléfono',
    description: 'Lleva tus lugares, rutas, viajes y ajustes de TransMi a otro teléfono con un código',
};

export default function PasarLayout({ children }: { children: React.ReactNode }) {
    return children;
}
