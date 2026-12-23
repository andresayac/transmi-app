'use client';

import { useState } from 'react';
import { Loader2, MessageCircle } from 'lucide-react';
import { whatsappUrl } from '@/lib/contact';
import { useAppStore } from '@/stores/app';
import type { ShareLink } from './useShareLink';

const PRIMARY = 'inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border text-15 font-semibold transition hover:bg-accent active:scale-[0.98]';

/** The trusted contact's WhatsApp with the link written. The rider sends it: TransMi doesn't write to anybody. */
export function TellContact({ link }: { link: ShareLink }) {
    const contact = useAppStore((s) => s.trustedContact);
    const by = useAppStore((s) => s.settings.shareName);
    const [told, setTold] = useState(false);
    if (!contact) return null;
    if (link.creating) return <p className={`${PRIMARY} text-muted-foreground`} role="status"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Preparando el mensaje para {contact.name}…</p>;

    const href = whatsappUrl(contact.phone, `${link.message} ${link.url(by)}`);
    const open = { href, target: '_blank', rel: 'noreferrer', onClick: () => setTold(true) };
    if (told) {
        return (
            <p className="text-14 text-muted-foreground">
                Abriste el mensaje para {contact.name}. <a {...open} className="font-semibold text-foreground underline underline-offset-4">Enviarlo otra vez</a>
            </p>
        );
    }
    return <a {...open} className={PRIMARY}><MessageCircle className="h-4 w-4" aria-hidden /> Avisarle a {contact.name}</a>;
}

/** Once there: the message that whoever was waiting wants. */
export function TellArrival({ destination }: { destination: string }) {
    const contact = useAppStore((s) => s.trustedContact);
    if (!contact) return null;
    return (
        <a href={whatsappUrl(contact.phone, `Ya llegué a ${destination}.`)} target="_blank" rel="noreferrer" className={`mt-5 ${PRIMARY}`}>
            <MessageCircle className="h-4 w-4" aria-hidden /> Avisarle a {contact.name} que llegaste
        </a>
    );
}
