import { describe, expect, it } from 'vitest';
import { parsePhone, showPhone, whatsappUrl } from './contact';

describe('a trusted contact', () => {
    it.each([
        ['300 123 4567', '573001234567'],
        ['+57 300-123-4567', '573001234567'],
        ['573001234567', '573001234567'],
        ['+34 612 34 56 78', '34612345678'],
        ['0034612345678', '34612345678'],
    ])('understands %s', (text, phone) => expect(parsePhone(text)).toBe(phone));

    // A landline has no WhatsApp, and without a country nobody knows where it is
    it.each(['', 'mamá', '601 234 5678', '12345', '+57', '2345678'])("doesn't take %s", (text) => expect(parsePhone(text)).toBeNull());

    it('is shown the way people read it', () => {
        expect(showPhone('573001234567')).toBe('+57 300 123 4567');
        expect(showPhone('34612345678')).toBe('+34612345678');
    });

    it('gets the message whole', () => {
        expect(whatsappUrl('573001234567', 'Voy a Calle 72. Sigue mi viaje: https://x.co/sigue/a?b&c')).toBe('https://wa.me/573001234567?text=Voy%20a%20Calle%2072.%20Sigue%20mi%20viaje%3A%20https%3A%2F%2Fx.co%2Fsigue%2Fa%3Fb%26c');
    });
});
