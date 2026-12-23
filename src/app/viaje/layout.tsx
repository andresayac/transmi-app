import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Tu viaje',
    description: 'Tu viaje paso a paso, con aviso antes de bajarte',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
