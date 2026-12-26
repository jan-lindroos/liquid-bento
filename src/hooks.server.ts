import { error, redirect, type Handle } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { isOwner, link } from '$lib/server/admin';

export const init = () => console.log(`\nThe owner's link: ${link()}\n`);

// Other names of the site, which lead to the same page at its main one.
const others = env.ALIASES?.split(',') ?? [];

export const handle: Handle = async ({ event, resolve }) => {
	const { route, url, request, cookies, locals, setHeaders } = event;
	if (others.includes(request.headers.get('host') ?? ''))
		redirect(308, `${env.ORIGIN}${url.pathname}${url.search}`);
	locals.owner = isOwner(url, cookies);
	// SvelteKit only checks where forms come from.
	if (locals.owner && !['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== url.origin)
		error(403, 'Not from here');
	setHeaders({
		// A browser tells a server which page each request comes from. This leaves out all but the
		// site's name, so that a magic link, which is the key to a page, isn't given away.
		'referrer-policy': 'strict-origin',
		'x-content-type-options': 'nosniff',
		// Nothing between here and there keeps a page, as its link may be turned off.
		...(route.id !== '/pictures/[name]' && { 'cache-control': locals.owner ? 'no-store' : 'private, no-cache' })
	});
	// The font is asked for along with the styles that name it, not after them.
	return resolve(event, { preload: ({ type }) => type !== 'asset' });
};
