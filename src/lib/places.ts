import { plainText } from './text';

/** At most these many go with a question */
const MOST = 5;

/** The saved places a text calls by the name the rider gave them ("llévame al gimnasio"). */
export function placesNamed<T extends { label: string }>(places: T[], text: string): T[] {
    const words = (value: string) => ` ${plainText(value).replace(/[^a-z0-9ñ]+/g, ' ').trim()} `;
    const said = words(text);
    return places.filter(({ label }) => words(label).trim() && said.includes(words(label))).slice(0, MOST);
}
