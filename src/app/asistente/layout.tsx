import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Asistente',
    description: 'Pregunta cómo llegar, cuándo pasa tu bus o cuánto saldo tienes',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
