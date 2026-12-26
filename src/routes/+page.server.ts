import { randomBytes } from 'node:crypto';
import { error, redirect } from '@sveltejs/kit';
import { find, view } from '$lib/server/pages';
import { change } from '$lib/server/store';

export const load = ({ locals, url }) => view(find('home')!, locals.owner, url);

export const actions = {
	make({ locals }) {
		if (!locals.owner) error(404, 'Not Found');
		const id = randomBytes(10).toString('hex');
		// Right after the main one, wherever that's been put.
		change(({ pages }) => pages.splice(pages.findIndex(({ id }) => id === 'home') + 1, 0, { id, name: 'New page', tiles: [] }));
		redirect(303, `/shared?magic=${id}`);
	}
};
