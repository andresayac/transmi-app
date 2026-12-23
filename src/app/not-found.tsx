import type { Metadata } from 'next';
import Link from 'next/link';
import { SignpostBig } from 'lucide-react';
import MessagePage, { messageAction } from '@/components/layout/MessagePage';

export const metadata: Metadata = { title: 'Página no encontrada' };

export default function NotFound() {
    return (
        <MessagePage icon={SignpostBig} title="Esta página no existe" text="El enlace está incompleto o es de una versión anterior de TransMi.">
            <Link href="/" className={messageAction}>Ir al inicio</Link>
            <Link href="/explorar" className="mt-3 py-2 text-14 font-semibold text-muted-foreground">Buscar una ruta o estación</Link>
        </MessagePage>
    );
}
