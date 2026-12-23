import Link from 'next/link';
import { MapPin } from 'lucide-react';
import MessagePage, { messageAction } from '@/components/layout/MessagePage';

/** A shared-trip link that can't be shown: unreadable, unknown or expired. */
export default function LinkProblem({ title, text }: { title: string; text: string }) {
    return (
        <MessagePage icon={MapPin} title={title} text={text}>
            <Link href="/" className={messageAction}>Abrir TransMi</Link>
        </MessagePage>
    );
}
