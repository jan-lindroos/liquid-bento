import { redirect } from '@sveltejs/kit';
import { asked, view } from '$lib/server/pages';

// Only ever reached by a magic link, /shared?magic=<id>.
export function load(event) {
	const page = asked(event);
	if (page.id === 'home') redirect(303, '/');
	return view(page, event.locals.owner, event.url);
}
