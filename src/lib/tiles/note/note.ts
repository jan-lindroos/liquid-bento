import type { File } from '../../types';
import type { Kind } from '../kind';

const first = { name: 'New note.md', text: '' };

// Some files in markdown, which link to one another. How they're read is in render.ts, on its
// own as it's big and a browser only needs it to write.
export const note: Kind<{ files: File[] }> = {
	name: 'Note',
	icon: 'note',
	least: 3,
	by: 'writing',
	start: { notes: [{ ...first, title: 'New note', html: '' }] },
	clean({ files: sent }) {
		const files = (Array.isArray(sent) ? sent : [first]).map(({ name, text = '' }: Partial<File>) => ({
			name: String(name).slice(0, 200),
			text: String(text)
		}));
		if (!files.length || files.length > 100 || files.reduce((n, { text }) => n + text.length, 0) > 1e5)
			throw new Error('That’s too long.');
		return { files };
	},
	title: ({ notes }) => notes![0].title
};
