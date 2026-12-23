'use client';

import { Share2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { shareLink } from '@/utils/share';
import { cn } from '@/lib/utils';

/** Shares a link of TransMi, or copies it where the phone has no share menu. */
export default function ShareButton({ title, text, path, label, className }: { title: string; text: string; path: string; label: string; className?: string }) {
    const toast = useToast();

    const share = async () => {
        const result = await shareLink({ title, text, path });
        if (result === 'copied') toast.show('Enlace copiado', 'success');
        else if (result === 'failed') toast.show('No se pudo compartir el enlace', 'error');
    };

    return (
        <button type="button" onClick={share} aria-label={label} className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-accent active:scale-90', className)}>
            <Share2 className="h-[18px] w-[18px]" />
        </button>
    );
}
