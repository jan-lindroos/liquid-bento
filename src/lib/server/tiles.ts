import { today } from '$lib/days';
import { narrow } from '$lib/page/grid';
import { favicons } from '$lib/server/favicons';
import { uploads } from '$lib/server/pictures';
import { read, type Page } from '$lib/server/store';
import { kinds } from '$lib/tiles/kinds';
import { render } from '$lib/tiles/note/render';
import type { File, Free, Note, Shown, Spot, Tile, Vote } from '$lib/types';

function whole(n: unknown, from: number) {
	if (!Number.isInteger(n) || (n as number) < from || (n as number) > 200) throw new Error('A tile is out of place.');
	return n as number;
}
const spot = ({ x, y, w, h }: Record<string, unknown>, least: number, narrowest = least): Spot => ({
	x: whole(x, 0),
	y: whole(y, 0),
	w: whole(w, narrowest),
	h: whole(h, least)
});

// A tile that's been sent, for a page with these on it. What's in it is up to its kind.
export function check(sent: Record<string, unknown>, tiles: Tile[], owner: boolean): Tile {
	const type = sent.type as Tile['type'];
	if (typeof type !== 'string' || !Object.hasOwn(kinds, type)) throw new Error('There’s no such tile.');
	const { name, least, by, clean } = kinds[type];
	// Its place on phones, which are only so wide.
	const phone = sent.phone !== undefined && spot(Object(sent.phone), least, Math.min(least, narrow));
	if (phone && phone.x + phone.w > narrow) throw new Error('A tile is out of place.');
	const base = {
		id: String(sent.id).slice(0, 40),
		...(sent.guest === true && { guest: true as const }),
		...spot(sent, least),
		...(phone && { phone })
	};
	if (by === 'settings') {
		// Those have an address of their own.
		const was = tiles.find(({ id }) => id === base.id);
		if (was?.type === type) return { ...was, ...base };
		if (!owner) throw new Error(`Only the owner can add a ${name.toLowerCase()}.`);
	}
	const all = () => [...tiles, ...read().pages.flatMap((page) => page.tiles)];
	return { ...base, type, ...clean(sent, { tiles: all, uploads }) } as Tile;
}

// What was last made of each note, by its tile's id. Everyone's sent all of a page whenever
// something on it changes, and reading the notes again is most of the work in that.
const made = new Map<string, { of: string; notes: Note[] }>();
function notes(id: string, files: File[], icons: Record<string, string>) {
	// Deadlines are as they stand today.
	const of = JSON.stringify([today(), files, icons]);
	const last = made.get(id);
	if (last?.of === of) return last.notes;
	if (made.size > 200) made.clear();
	const notes = render(files, icons);
	made.set(id, { of, notes });
	return notes;
}

// What's sent of each tile to those who see it. While somebody's writing, links to new sites
// aren't looked up.
export const show = (tiles: Tile[], look = true) =>
	Promise.all(
		tiles.map(async (tile): Promise<Shown> => {
			if (tile.type === 'calendar') {
				// Its settings, and with them its addresses, stay here.
				const { calendars, reserve, ...rest } = tile;
				return rest;
			}
			if (tile.type === 'markdown') {
				const { files, ...rest } = tile;
				const icons = await favicons(files.map(({ text }) => text).join('\n'), look);
				return { ...rest, notes: notes(tile.id, files, icons) };
			}
			if (tile.type === 'media') {
				const [icon] = Object.values(await favicons(tile.to ?? '', look));
				return { ...tile, icon };
			}
			return tile;
		})
	);

// Who's in a heatmap, and who's voted in a poll.
export const free = (page: Page, to: string): Free[] =>
	(page.times ?? []).flatMap(({ id, tile, name, days }) => (tile === to ? [{ id, name, days }] : []));
export const votes = (page: Page, to: string): Vote[] =>
	(page.votes ?? []).flatMap(({ id, tile, name, chosen }) => (tile === to ? [{ id, name, chosen }] : []));
export const withPeople = (page: Page, tiles: Shown[]) =>
	tiles.map((tile): Shown => {
		if (tile.type === 'poll') return { ...tile, votes: votes(page, tile.id) };
		return tile.heatmap ? { ...tile, free: free(page, tile.id) } : tile;
	});
