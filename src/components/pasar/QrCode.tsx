import { encode } from 'uqr';

/** Cameras need the white around it */
const QUIET = 3;

/** Always black on white, in both themes: many cameras don't read it the other way around. */
export default function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
    const { data, size } = encode(text, { border: 0 });
    const side = size + QUIET * 2;
    const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x + QUIET} ${y + QUIET}h1v1h-1z`] : []))).join('');
    return (
        <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}>
            <rect width={side} height={side} fill="#fff" />
            <path d={path} fill="#000" />
        </svg>
    );
}
