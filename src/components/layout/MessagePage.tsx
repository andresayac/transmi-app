import type { LucideIcon } from 'lucide-react';

/** The main action of a message page. */
export const messageAction = 'mt-6 h-12 px-6 rounded-full bg-foreground text-background font-signage text-20 font-bold inline-flex items-center active:scale-95 transition';

/** A whole screen that only has something to say: what happened and what to do next. */
export default function MessagePage({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children: React.ReactNode }) {
    return (
        <main className="min-h-dvh flex flex-col items-center justify-center px-8 text-center">
            <Icon className="w-10 h-10 mb-4" />
            <h1 className="font-signage text-30 font-bold leading-tight">{title}</h1>
            <p className="mt-2 text-15 text-muted-foreground max-w-xs">{text}</p>
            {children}
        </main>
    );
}
