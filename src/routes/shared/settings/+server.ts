import { text } from '@sveltejs/kit';
import { tried } from '$lib/server/answers';
import { update } from '$lib/server/live';
import { edit, owned } from '$lib/server/pages';
import { sweep, uploads } from '$lib/server/pictures';
import { change } from '$lib/server/store';
import { upload } from '$lib/tiles/clean';

// The settings of a page. What's on it goes to live/ instead.
export function PUT(event) {
	const { id } = owned(event);
	return tried(async () => {
		const { name, favicon, fixed, off } = await event.request.json();
		const picture = upload(favicon, uploads());
		edit(id, (page) => {
			page.favicon = picture;
			page.name = String(name).trim();
			// The main page is always there, and only for reading. Unless it says otherwise, nobody
			// else can change any other.
			if (id !== 'home') Object.assign(page, { fixed: fixed !== false, off: off === true });
		});
		update(id);
	});
}

export function DELETE(event) {
	const { id } = owned(event);
	if (id === 'home') return text('The main page stays.', { status: 400 });
	change((site) => (site.pages = site.pages.filter((page) => page.id !== id)));
	sweep();
	update(id);
	return new Response(null, { status: 204 });
}
