import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Ajustes',
    description: 'Tema, movilidad, avisos y datos guardados en este dispositivo',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
