'use client';

import SettingsView from '@/components/ajustes/SettingsView';
import AppHeader from '@/components/layout/AppHeader';
import { useHydrated } from '@/stores/app';

export default function AjustesPage() {
    const hydrated = useHydrated();
    return (
        <div className="safe-bottom">
            <AppHeader title="Ajustes" back="/favoritos" width="narrow" />
            <main className="px-4 pt-5 lg:mx-auto lg:max-w-3xl lg:px-8 lg:pt-0">
                {hydrated ? <SettingsView /> : <div className="skeleton h-96 rounded-2xl" />}
            </main>
        </div>
    );
}
