import { cn } from '@/lib/utils';

export default function Switch({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            onClick={() => onChange(!checked)}
            className={cn('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-foreground' : 'bg-secondary ring-1 ring-border')}
        >
            <span className={cn('absolute left-1 top-1 h-5 w-5 rounded-full transition-transform', checked ? 'translate-x-5 bg-background' : 'bg-muted-foreground')} />
        </button>
    );
}
