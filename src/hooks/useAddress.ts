'use client';

import { useEffect } from 'react';

/** Browsers stop listening to a page that changes its address on every keystroke */
const PAUSE_MS = 300;

/** Keeps the address of the page up to date as the rider types, without adding steps to "back". */
export function useAddress(url: string) {
    useEffect(() => {
        const stop = () => {
            clearTimeout(timer);
            document.removeEventListener('click', write, true);
        };
        const write = () => {
            stop();
            if (window.location.pathname + window.location.search !== url) window.history.replaceState(null, '', url);
        };
        const timer = setTimeout(write, PAUSE_MS);
        // Changing the address while a link opens cancels it: it has to be before the link hears the click
        document.addEventListener('click', write, true);
        return stop;
    }, [url]);
}
