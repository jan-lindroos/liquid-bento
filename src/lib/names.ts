// Whoever goes by a name is one person, on whatever they open a page, however it's spaced and
// whatever's a capital in it.
const plain = (name: string) => name.normalize('NFKC').replace(/[\s\p{C}]/gu, '').toLowerCase();
export const same = (one: string, other: string) => plain(one) === plain(other);

export const spaced = (name: string) => name.replace(/\s+/g, ' ').trim();

// A name that's been sent. What can't be seen is taken out of it, but for what joins emoji.
export function who(sent: unknown) {
	const name = typeof sent === 'string' ? spaced(sent).replace(/[^\P{C}\u200d]/gu, '').trim() : '';
	if (!plain(name)) throw new Error('It needs your name first.');
	if (name.length > 100) throw new Error('That’s too long.');
	return name;
}

// Several of them, as in a sentence.
const list = new Intl.ListFormat('en-GB');
export const together = (names: string[]) => list.format(names);
