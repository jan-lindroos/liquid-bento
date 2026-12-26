import { json } from '@sveltejs/kit';
import { seen } from '$lib/server/pages';
import { forget, person, put, room, which } from '$lib/server/people';
import { votes } from '$lib/server/tiles';
import { vote } from '$lib/tiles/poll/poll';

// Who's chosen what in a poll. A page that's only for reading isn't sent what changes, so it
// asks.
export const GET = (event) =>
	json(votes(seen(event), which(event)), { headers: { 'cache-control': 'no-store' } });

export const POST = (event) =>
	put(
		event,
		(page, tile, { name, was, chosen }) => {
			if (tile?.type !== 'poll') throw new Error('That isn’t there any more.');
			const said = vote(tile, name, chosen);
			const all = page.votes ?? [];
			person(all, { tile: tile.id, ...said }, was).chosen = said.chosen;
			// Somebody who's chosen nothing isn't in it.
			page.votes = room(
				all.filter(({ chosen }) => chosen.length),
				tile.id
			);
		},
		votes
	);

export const DELETE = (event) => forget(event, 'votes');
