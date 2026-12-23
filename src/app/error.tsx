'use client';

import { TriangleAlert } from 'lucide-react';
import MessagePage, { messageAction } from '@/components/layout/MessagePage';

/** A screen that broke while drawing. If it had the navigation bar, the bar stays. */
export default function ErrorPage() {
    return (
        <MessagePage icon={TriangleAlert} title="Algo falló en esta pantalla" text="Fue un error de TransMi. Tus lugares, tus rutas y tu viaje siguen guardados en este dispositivo.">
            {/* A whole reload, not retry(): it also fixes a tab left open from before an update, whose files are gone */}
            <button type="button" onClick={() => window.location.reload()} className={messageAction}>Volver a cargar</button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- leaving a broken screen, start clean */}
            <a href="/" className="mt-3 py-2 text-14 font-semibold text-muted-foreground">Ir al inicio</a>
        </MessagePage>
    );
}
