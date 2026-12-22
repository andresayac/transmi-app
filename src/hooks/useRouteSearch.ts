'use client';

import { useState, useCallback, useRef } from 'react';
import { whyFailed } from '@/lib/api';
import { searchRoutes } from '@/services/transmilenio';
import { RouteSearchResult } from '@/types/route';

export function useRouteSearch() {
    const [results, setResults] = useState<RouteSearchResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const latest = useRef(0);

    const search = useCallback(async (term: string) => {
        if (!term.trim()) return;

        const mine = ++latest.current;
        setSearchTerm(term);
        setLoading(true);
        setError(null);

        const [routes, failure]: [RouteSearchResult[], string | null] = await searchRoutes(term).then(
            (found) => [found, null],
            (err) => [[], whyFailed(err, 'buscar rutas')],
        );
        // A slow answer to an earlier search doesn't replace the current one
        if (mine !== latest.current) return;
        setResults(routes);
        setError(failure);
        setLoading(false);
    }, []);

    return { results, loading, error, searchTerm, search, setSearchTerm };
}
