/** Writes protobuf messages, to test the reader with files made here. */
const varint = (value: number): number[] => (value < 128 ? [value] : [(value % 128) + 128, ...varint(Math.floor(value / 128))]);

export const number = (field: number, value: number) => [...varint(field * 8), ...varint(value)];
export const float = (field: number, value: number) => [...varint(field * 8 + 5), ...new Uint8Array(new Float32Array([value]).buffer)];
/** Text, or a message inside another */
export const bytes = (field: number, value: string | number[]) => {
    const content = typeof value === 'string' ? [...new TextEncoder().encode(value)] : value;
    return [...varint(field * 8 + 2), ...varint(content.length), ...content];
};
export const message = (...fields: number[][]) => fields.flat();
