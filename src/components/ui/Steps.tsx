/** Numbered steps to follow in another app or menu. */
export default function Steps({ steps }: { steps: React.ReactNode[] }) {
    return (
        <ol className="space-y-3">
            {steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-13 font-bold text-background tabular">{i + 1}</span>
                    <div className="min-w-0 flex-1 pt-0.5 text-15">{step}</div>
                </li>
            ))}
        </ol>
    );
}
