/** Who the rider tells about each trip. Only this phone knows them. */
export interface TrustedContact {
    name: string;
    /** With the country, digits only: "573001234567" */
    phone: string;
}

/** A phone number as people write it or as the phone's contacts have it; without a country, a Colombian mobile. Null if it isn't one. */
export function parsePhone(text: string): string | null {
    const digits = text.replace(/\D/g, '');
    if (/^3\d{9}$/.test(digits)) return `57${digits}`;
    const country = text.trim().startsWith('+') ? digits : digits.startsWith('00') ? digits.slice(2) : /^573\d{9}$/.test(digits) ? digits : '';
    return /^[1-9]\d{7,14}$/.test(country) ? country : null;
}

/** "+57 300 123 4567" */
export function showPhone(phone: string): string {
    const [, area, first, last] = phone.match(/^57(3\d{2})(\d{3})(\d{4})$/) ?? [];
    return area ? `+57 ${area} ${first} ${last}` : `+${phone}`;
}

/** Opens WhatsApp with the message written: the rider only has to send it. */
export const whatsappUrl = (phone: string, text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

type ContactsManager = { select: (what: string[], options: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };
const contacts = () => (typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { contacts?: ContactsManager }).contacts);

/** Chrome on Android can open the phone's contacts, and gives only the one that's chosen. */
export const canPickContact = () => !!contacts();

export async function pickContact(): Promise<{ name: string; phone: string } | null> {
    const [chosen] = await contacts()?.select(['name', 'tel'], { multiple: false }).catch(() => []) ?? [];
    return chosen ? { name: chosen.name?.[0] ?? '', phone: chosen.tel?.[0] ?? '' } : null;
}
