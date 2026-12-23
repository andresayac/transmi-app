import { routeHref, type RouteName } from '@/lib/routes';

/** With the phone's share menu, or copied where there's none. "copied" is the only one the screen has to announce. */
export async function shareLink({ title, text, path }: { title: string; text: string; path: string }): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
        try {
            await navigator.share({ title, text, url });
            return 'shared';
        } catch (err) {
            if ((err as Error).name === 'AbortError') return 'cancelled';
        }
    }
    try {
        await navigator.clipboard.writeText(url);
        return 'copied';
    } catch {
        return 'failed';
    }
}

/** What's said about a route when it's shared. */
export const routeShare = (route: RouteName) => ({
    title: `Ruta ${route.codigo} · ${route.nombre}`,
    text: `La ruta ${route.codigo} hacia ${route.nombre}, con sus buses en vivo`,
    path: routeHref(route),
});
