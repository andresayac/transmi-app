'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CircleCheck, CircleX, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface Toast {
    id: number;
    message: string;
    type: ToastType;
}

interface ToastContextType {
    show: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType>({ show: () => { } });

export function useToast() {
    return useContext(ToastContext);
}

/** Only the icon has color: the text always reads against the bar, in both themes. */
const LOOK: Record<ToastType, { icon: typeof Info; color: string }> = {
    success: { icon: CircleCheck, color: 'text-emerald-400 dark:text-emerald-700' },
    error: { icon: CircleX, color: 'text-red-400 dark:text-red-700' },
    warning: { icon: TriangleAlert, color: 'text-amber-400 dark:text-amber-700' },
    info: { icon: Info, color: 'text-sky-400 dark:text-sky-700' },
};

/** Enough to read it: longer messages and errors stay longer. */
const readingMs = (message: string, type: ToastType) => Math.min(8000, (type === 'error' || type === 'warning' ? 4500 : 3000) + Math.max(0, message.length - 40) * 50);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const lastId = useRef(0);

    const show = useCallback((message: string, type: ToastType = 'info') => {
        const id = ++lastId.current;
        setToasts((prev) => [...prev, { id, message, type }]);
        setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), readingMs(message, type));
    }, []);

    return (
        <ToastContext.Provider value={{ show }}>
            {children}
            {/* Always on the page: screen readers only announce what changes inside a region they already know */}
            <div
                role="status"
                aria-live="polite"
                className="fixed top-0 left-0 right-0 z-[100] flex flex-col items-center px-4 pt-[max(env(safe-area-inset-top),12px)] pointer-events-none lg:left-[var(--rail)]"
            >
                {toasts.map((toast) => {
                    const { icon: Icon, color } = LOOK[toast.type];
                    return (
                        <div key={toast.id} className="toast-in mb-2 flex max-w-md items-center gap-2.5 rounded-2xl bg-foreground py-3 pl-4 pr-5 text-14 font-medium leading-snug text-background shadow-lg">
                            <Icon className={cn('h-5 w-5 shrink-0', color)} aria-hidden />
                            <span>{toast.message}</span>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}
