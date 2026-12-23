'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

/** Back to where the rider came from; opened from a shared link there's nowhere to go back to, so to `fallback`. */
export default function BackButton({ fallback }: { fallback: string }) {
    const router = useRouter();
    return (
        <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
            className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-accent active:scale-90"
            aria-label="Volver"
        >
            <ArrowLeft className="h-5 w-5" />
        </button>
    );
}
