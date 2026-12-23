import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

function Text({ title, hint }: { title: string; hint?: React.ReactNode }) {
    return (
        <span className="min-w-0">
            <span className="block text-15 font-medium">{title}</span>
            {hint && <span className="block text-13 text-muted-foreground">{hint}</span>}
        </span>
    );
}

/** One setting: what it does on the left, its control on the right. */
export default function SettingRow({ title, hint, children }: { title: string; hint?: React.ReactNode; children: React.ReactNode }) {
    return <div className="flex flex-wrap items-center justify-between gap-3 py-3 [&>span:first-child]:flex-1">{<Text title={title} hint={hint} />}{children}</div>;
}

/** One that has its own page. */
export function SettingLink({ href, title, hint }: { href: string; title: string; hint: string }) {
    return (
        <Link href={href} className="flex items-center justify-between gap-3 py-3 active:opacity-70">
            <Text title={title} hint={hint} />
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
    );
}
