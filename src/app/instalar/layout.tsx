import type { Metadata } from 'next';

const title = 'Instala TransMi';
const description = 'Tenla en tu pantalla de inicio en menos de un minuto, sin tienda de aplicaciones y gratis';

export const metadata: Metadata = {
    title,
    description,
    openGraph: { title, description, siteName: 'TransMi', images: ['/icon-512.png'] },
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
