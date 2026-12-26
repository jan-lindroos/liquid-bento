import { error, json } from '@sveltejs/kit';
import { tried } from '$lib/server/answers';
import { look, names } from '$lib/server/calendar';
import { update, updateDates } from '$lib/server/live';
import { edit, owned } from '$lib/server/pages';
import type { Page } from '$lib/server/store';
import { settings } from '$lib/tiles/calendar/calendar';

function pick(page: Page, url: URL) {
	const id = url.searchParams.get('tile');
	const tile = page.tiles.find((one) => one.id === id);
	return tile?.type === 'calendar' ? tile : error(404, 'It isn’t there any more.');
}

// The settings of a calendar tile, and what the calendars in it call themselves.
export async function GET(event) {
	const { heatmap, calendars, reserve = '' } = pick(owned(event), event.url);
	return json({ heatmap, calendars, reserve, names: await names(calendars.flatMap(({ from }) => from)) });
}

// Whether there's a calendar at an address.
export function POST(event) {
	owned(event);
	return tried(async () => json(await look(await event.request.json())));
}

export function PUT(event) {
	const page = owned(event);
	pick(page, event.url);
	return tried(async () => {
		const words = settings(await event.request.json());
		edit(page.id, (page) => Object.assign(pick(page, event.url), words));
		update(page.id);
		updateDates(page.id);
	});
}
