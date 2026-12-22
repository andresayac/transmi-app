/** "Calle 72 – Áreandina" → "calle 72 – areandina": to search and compare names however people type them. */
export const plainText = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
