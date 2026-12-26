// What several kinds of tiles are cleaned by, once they've been sent.

export const newId = () => Math.random().toString(36).slice(2, 10);
export const id = (sent: unknown) => {
	// Things are looked up by it, and every object has a constructor already.
	if (typeof sent !== 'string' || !/^[a-z\d][a-z\d-]{0,39}$/i.test(sent) || sent in {})
		throw new Error('That isn’t an id.');
	return sent;
};
export const line = (text: unknown) => String(text ?? '').replace(/\s+/g, ' ');

// Some things that each have an id of their own.
export const list = (all: unknown, most: number): Record<string, unknown>[] => {
	if (!Array.isArray(all) || all.length > most) throw new Error('That’s too long.');
	if (new Set(all.map((one) => String(one?.id))).size < all.length) throw new Error('Two have the same id.');
	return all.map(Object);
};

// A link, whole and to https, or nothing.
export function link(text: unknown) {
	if (text === undefined || text === null || text === '') return;
	if (typeof text !== 'string' || !text.startsWith('https://') || !URL.canParse(text) || text.length > 4000)
		throw new Error('A link has to start with https://');
	return text;
}

// The address of an upload that's there, or nothing.
export function upload(picture: unknown, uploads: string[]) {
	if (!picture) return;
	if (!uploads.includes(picture as string)) throw new Error('That isn’t here any more.');
	return picture as string;
}
