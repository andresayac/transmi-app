/** Something that couldn't be loaded, and the button to try again. */
export default function LoadProblem({ text, advice = 'Revisa tu conexión e intenta de nuevo.', onRetry }: { text: string; advice?: string; onRetry: () => void }) {
    return (
        <div className="rounded-2xl bg-secondary p-4" role="alert">
            <p className="text-14">{text} {advice}</p>
            <button type="button" onClick={onRetry} className="mt-3 h-10 rounded-full bg-foreground px-4 text-14 font-semibold text-background transition active:scale-95">Reintentar</button>
        </div>
    );
}
