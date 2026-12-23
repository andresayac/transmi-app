import { Search, X } from 'lucide-react';

/** A search box with its magnifying glass and a button to clear it. */
export default function SearchField({ value, onChange, onSubmit, placeholder, id }: {
    value: string;
    onChange: (value: string) => void;
    onSubmit?: () => void;
    placeholder: string;
    id?: string;
}) {
    return (
        <form className="relative" role="search" onSubmit={(e) => { e.preventDefault(); onSubmit?.(); }}>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
            <input
                id={id}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="h-12 w-full rounded-2xl bg-secondary pl-11 pr-11 text-16 outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring"
            />
            {value && (
                <button type="button" onClick={() => onChange('')} className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-accent" aria-label="Borrar búsqueda">
                    <X className="h-4 w-4" />
                </button>
            )}
        </form>
    );
}
