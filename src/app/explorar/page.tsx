'use client';

import { Suspense, useDeferredValue, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AppHeader from '@/components/layout/AppHeader';
import ExploreHome from '@/components/explorar/ExploreHome';
import SearchResults from '@/components/explorar/SearchResults';
import CompareTray from '@/components/transit/CompareTray';
import SearchField from '@/components/ui/SearchField';
import { useAddress } from '@/hooks/useAddress';
import { useAppStore } from '@/stores/app';

function Explorar() {
    const [text, setText] = useState(useSearchParams().get('q') ?? '');
    const query = useDeferredValue(text.trim());
    const addSearch = useAppStore((s) => s.addSearch);

    // Coming back from a route finds the search as it was, and it can be shared
    useAddress(text.trim() ? `/explorar?q=${encodeURIComponent(text.trim())}` : '/explorar');

    return (
        <div className="safe-bottom">
            <AppHeader title="Explorar" width="narrow" />
            <div className="sticky top-[calc(59px+env(safe-area-inset-top))] z-30 bg-background/95 px-4 py-3 backdrop-blur lg:top-20 lg:mx-auto lg:max-w-3xl lg:px-8 lg:pt-0">
                <SearchField value={text} onChange={setText} onSubmit={() => addSearch(query)} placeholder="Ruta, estación o paradero" />
            </div>
            <main className="px-4 lg:mx-auto lg:max-w-3xl lg:px-8">
                {query
                    // Whoever opens a result found what they were looking for: that's a search worth remembering
                    ? <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest('a')) addSearch(query); }}><SearchResults text={query} /></div>
                    : <ExploreHome onSearch={setText} />}
            </main>
            <CompareTray />
        </div>
    );
}

export default function ExplorarPage() {
    return (
        <Suspense fallback={null}>
            <Explorar />
        </Suspense>
    );
}
