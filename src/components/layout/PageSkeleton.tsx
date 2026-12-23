import SystemStripe from '@/components/brand/SystemStripe';

/** A page of Explorar on its way: the header, a title with its buttons and a list. */
export default function PageSkeleton() {
    return (
        <div aria-busy="true" aria-label="Cargando">
            <div className="h-14 lg:h-20" />
            <SystemStripe animated className="lg:hidden" />
            <div className="space-y-5 px-4 pt-5 lg:mx-auto lg:max-w-3xl lg:px-8">
                <div className="skeleton h-12 w-3/4 rounded-xl" />
                <div className="skeleton h-11 w-full rounded-xl" />
                <div className="skeleton h-72 w-full rounded-2xl" />
            </div>
        </div>
    );
}
