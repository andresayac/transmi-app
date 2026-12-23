import 'server-only';

/** What a promise gives, or `otherwise` when it fails or takes longer than this: for what an answer is good without. */
export async function within<T, U>(ms: number, promise: Promise<T>, otherwise: U): Promise<T | U> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<U>((resolve) => { timer = setTimeout(() => resolve(otherwise), ms); });
    try {
        return await Promise.race([promise.catch(() => otherwise), late]);
    } finally {
        clearTimeout(timer);
    }
}
