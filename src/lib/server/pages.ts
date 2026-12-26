import { error, type RequestEvent } from '@sveltejs/kit';
import { today } from '$lib/days';
import { dates } from '$lib/server/calendar';
import { change, read, type Page } from '$lib/server/store';
import { show, withPeople } from '$lib/server/tiles';
import { kinds } from '$lib/tiles/kinds';
import type { Kind } from '$lib/tiles/kind';
import type { Tile, View } from '$lib/types';

type Asked = Pick<RequestEvent, 'url' | 'locals'>;

export const find = (id: string) => read().pages.find((page) => page.id === id);

// The one that a magic link is to, /shared?magic=<id>. The main page isn't there but for the
// owner, and neither is one that's off.
export function asked({ url, locals }: Asked) {
	const page = find(url.searchParams.get('magic') ?? '');
	if (!page || (!locals.owner && (page.off || page.id === 'home'))) error(404, 'Not Found');
	return page;
}
// The same, but for the owner alone.
export const owned = (event: Asked) => (event.locals.owner ? asked(event) : error(404, 'Not Found'));
// The same, or the main page, for what anyone who can see a page can do.
export const seen = (event: Asked) => (event.url.searchParams.get('magic') === 'home' ? find('home')! : asked(event));

export const edit = (id: string, how: (page: Page) => void) =>
	change((site) => how(site.pages.find((page) => page.id === id)!));

// A page as its reader gets it, or as the owner does.
export async function view(page: Page, owner: boolean, { origin }: URL): Promise<View> {
	const { id, name, favicon, off = false } = page;
	const fixed = !owner && !!page.fixed;
	// There, one that nothing's been put in yet would only be blank.
	const blank = (tile: Tile) => (kinds[tile.type] as Kind<object>).blank?.(tile);
	const tiles = fixed ? page.tiles.filter((tile) => !blank(tile)) : page.tiles;
	const [shown, times] = await Promise.all([show(tiles), dates(tiles)]);
	return {
		id,
		// The date here, to open calendars at.
		today: today(),
		fixed,
		favicon,
		dates: times,
		// What notes were written as is only for writing in them.
		tiles: withPeople(page, shown).map((tile) =>
			fixed && tile.notes ? { ...tile, notes: tile.notes.map(({ name, title, html }) => ({ name, title, html, text: '' })) } : tile
		),
		...(owner && {
			manage: {
				pages: read().pages.map(({ id, name, favicon, off = false }) => ({ id, name, favicon, off })),
				address: id === 'home' ? origin : `${origin}/shared?magic=${id}`,
				settings: { name, favicon, fixed: !!page.fixed, off }
			}
		})
	};
}
