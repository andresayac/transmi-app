/**
 * Just enough protobuf to read GTFS Realtime: walks the fields of a message.
 * The official library brings a whole toolchain along, for three message types.
 */
export type FieldValue = number | Uint8Array;

/** Calls `visit` with every field. Numbers come as they are; text and messages inside, as bytes. */
export function readFields(bytes: Uint8Array, visit: (field: number, value: FieldValue) => void) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let at = 0;

    const varint = () => {
        let value = 0, scale = 1;
        for (;;) {
            if (at >= bytes.length) throw new Error('Truncated protobuf');
            const byte = bytes[at++];
            // Not with bit shifts, which stop at 32 bits
            value += (byte & 0x7f) * scale;
            if (byte < 0x80) return value;
            scale *= 128;
        }
    };

    while (at < bytes.length) {
        const tag = varint();
        const field = Math.floor(tag / 8);
        const type = tag % 8;
        if (type === 0) {
            visit(field, varint());
            continue;
        }
        const size = type === 2 ? varint() : type === 5 ? 4 : type === 1 ? 8 : -1;
        if (size < 0 || at + size > bytes.length) throw new Error('Invalid protobuf');
        // The only fixed-size numbers GTFS Realtime has are floats (4 bytes) and doubles (8)
        if (type === 5) visit(field, view.getFloat32(at, true));
        else if (type === 1) visit(field, view.getFloat64(at, true));
        else visit(field, bytes.subarray(at, at + size));
        at += size;
    }
}

const utf8 = new TextDecoder();
export const text = (value: FieldValue) => (typeof value === 'number' ? '' : utf8.decode(value));

/** The first field with that number, or null. */
export function firstField(message: FieldValue, wanted: number): FieldValue | null {
    let found: FieldValue | null = null;
    if (typeof message !== 'number') readFields(message, (field, value) => { if (field === wanted) found ??= value; });
    return found;
}
