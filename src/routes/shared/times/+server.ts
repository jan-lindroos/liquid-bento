import { forget, person, put, room } from '$lib/server/people';
import { free } from '$lib/server/tiles';
import { days as between, none, times } from '$lib/tiles/calendar/heat';

// When people are free.
export const POST = (event) =>
	put(
		event,
		(page, tile, { name, was, days }) => {
			if (tile?.type !== 'calendar' || !tile.heatmap) throw new Error('That isn’t there any more.');
			const said = times(tile.heatmap, name, days);
			// Older ones also have what their browser went by, which isn't needed any more.
			const all = (page.times ?? []).map(({ id, tile, name, days }) => ({ id, tile, name, days }));
			const one = person(all, { tile: tile.id, name: said.name, days: {} }, was);
			// The rest of their days are as they were, as they may have changed them elsewhere.
			const asked = between(tile.heatmap);
			one.days = Object.fromEntries(
				Object.entries({ ...one.days, ...said.days }).filter(([day, on]) => asked.includes(day) && on !== none)
			);
			// Somebody without any times isn't in it.
			page.times = room(
				all.filter((other) => other !== one || Object.keys(one.days).length),
				tile.id
			);
		},
		free
	);

export const DELETE = (event) => forget(event, 'times');
