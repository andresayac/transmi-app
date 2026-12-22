import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Conéctala a tu IA',
    description: 'Usa los datos en vivo de TransMi desde Claude, ChatGPT o Gemini',
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
