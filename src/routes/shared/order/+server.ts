import { error } from '@sveltejs/kit';
import { tried } from '$lib/server/answers';
import { change } from '$lib/server/store';

// The order of the pages, by their ids. Any that aren't among them come first.
export function PUT({ locals, request }) {
	if (!locals.owner) error(404, 'Not Found');
	return tried(async () => {
		const ids: unknown = await request.json();
		if (!Array.isArray(ids)) throw new Error('That’s no order.');
		const place = ({ id }: { id: string }) => ids.indexOf(id);
		change((site) => site.pages.sort((a, b) => place(a) - place(b)));
	});
}
