'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Settings } from 'lucide-react';
import Mobility from '@/components/guardados/Mobility';
import Places from '@/components/guardados/Places';
import SavedRoutes from '@/components/guardados/SavedRoutes';
import AppHeader from '@/components/layout/AppHeader';
import { useHydrated } from '@/stores/app';

export default function GuardadosPage() {
    const router = useRouter();
    const hydrated = useHydrated();

    // Settings used to be at the end of this page: links from before still work
    useEffect(() => {
        if (window.location.hash === '#ajustes') router.replace('/ajustes');
    }, [router]);

    return (
        <div className="safe-bottom">
            <AppHeader
                title="Guardados"
                right={(
                    <Link href="/ajustes" className="flex h-10 items-center gap-2 rounded-full px-2.5 text-14 font-medium transition hover:bg-accent active:scale-95 lg:border lg:border-border lg:px-4" aria-label="Ajustes">
                        <Settings className="h-5 w-5 lg:h-4 lg:w-4" /> <span className="hidden lg:inline">Ajustes</span>
                    </Link>
                )}
            />
            {hydrated ? (
                <main className="space-y-9 px-4 pt-5 lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-2 lg:items-start lg:gap-x-12 lg:space-y-0 lg:px-8 lg:pt-4">
                    <Places />
                    <div className="space-y-9">
                        <SavedRoutes />
                        <Mobility />
                    </div>
                </main>
            ) : (
                <div className="space-y-3 px-4 pt-6 lg:mx-auto lg:max-w-6xl lg:px-8">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-14 rounded-xl" />)}</div>
            )}
        </div>
    );
}
