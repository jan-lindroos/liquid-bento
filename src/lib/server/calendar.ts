import { favicons } from '$lib/server/favicons';
import { merge, parse, split, type Feed } from '$lib/server/ical';
import { read } from '$lib/server/store';
import type { Dates, Tile } from '$lib/types';

// What a calendar said is kept for a while, and those who ask at once share an answer. If it
// can't be reached after that, it's as it last was.
const kept = new Map<string, { until: number; feed: Promise<Feed> }>();
function get(address: string) {
	const had = kept.get(address);
	if (had && had.until > Date.now()) return had.feed;
	const feed = fetched(address).catch((problem) => {
		if (!had) throw problem;
		console.error(problem);
		return had.feed;
	});
	kept.set(address, { until: Date.now() + 5 * 60_000, feed });
	feed.catch(() => kept.delete(address));
	return feed;
}

// The address is as good as a key, so no message has it.
async function fetched(address: string) {
	const answer = await fetch(address, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
	if (!answer?.ok) throw new Error('That calendar can’t be reached.');
	const ics = await answer.text();
	if (!ics.startsWith('BEGIN:VCALENDAR')) throw new Error('That isn’t a calendar’s iCal address.');
	try {
		return parse(ics, [address, ...addresses()]);
	} catch {
		// What's wrong would be said with what's in it.
		throw new Error('That calendar can’t be read.');
	}
}

// All that the site shows.
const addresses = () =>
	read()
		.pages.flatMap(({ tiles }) => tiles)
		.flatMap((tile) => (tile.type === 'calendar' ? tile.calendars : []))
		.flatMap(({ from }) => from);

// What each calendar tile shows, by the tile's id. Its settings, and with them the
// addresses, stay here.
export async function dates(tiles: Tile[]): Promise<Record<string, Dates>> {
	const all = tiles.map(async (tile) => (tile.type === 'calendar' && !tile.heatmap ? [[tile.id, await shows(tile)]] : []));
	return Object.fromEntries((await Promise.all(all)).flat());
}
async function shows({ calendars: all, reserve }: Tile & { type: 'calendar' }): Promise<Dates> {
	const shown = all.filter(({ show }) => show !== 'off');
	const logos = await favicons(shown.map(({ site }) => site && `https://${site}`).join(' '));
	const calendars = Object.fromEntries(
		shown.map(({ id, name, colour, site }) => [id, { name, colour, logo: site && logos[site] }])
	);
	// One that can't be reached doesn't take the others with it, but it's said that it's missing,
	// or it would look as if nothing was on.
	const missing = new Set<string>();
	const events = await Promise.all(
		shown.map(async ({ id, name, from, show }) => {
			const feeds = await Promise.all(
				from.map((address) =>
					get(address).catch((problem) => {
						console.error(problem);
						missing.add(name || 'a calendar');
					})
				)
			);
			const items = feeds.flatMap((feed) => feed?.items ?? []);
			// Only when it's busy, or with titles and the first names of the others in them.
			if (show !== 'details') return merge(items.flatMap((item) => split(id, item)));
			return items.flatMap((item) => split(id, item).map((piece) => ({ ...piece, title: item.title, people: item.people })));
		})
	);
	return { events: events.flat(), calendars, reserve, missing: [...missing] };
}

// What the calendars at some addresses call themselves, for the owner.
export async function names(addresses: string[]) {
	const all = addresses.map(async (address) => [address, (await get(address).catch(() => undefined))?.name]);
	return Object.fromEntries(await Promise.all(all)) as Record<string, string | undefined>;
}

// An address that's been given for a calendar, once it's been read, and its name.
export async function look(sent: unknown) {
	const address = String(sent).trim().replace(/^webcal:/, 'https:');
	if (!address.startsWith('https://') || !URL.canParse(address) || address.length > 4000)
		throw new Error('An iCal address starts with https://');
	return { address, name: (await get(address)).name };
}
