import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { error, type Cookies } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { change, read } from '$lib/server/store';

// Whoever has opened the owner's magic link, /admin?magic=<key>, can change everything in that
// browser. The key is kept with the pages. Taking it out of there and starting again makes a
// new link, and the old one and all who came by it are out.
const hash = (text: string) => createHash('sha256').update(text).digest();
const same = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));

// What a browser keeps, which the link can't be told from.
const pass = (key: string) => hash(`owner ${key}`).toString('base64url');
// With __Host- it's only taken from this very host, over https.
const named = (url: URL) => (url.protocol === 'https:' ? '__Host-owner' : 'owner');

export function link() {
	if (!read().key) change((site) => (site.key = randomBytes(20).toString('hex')));
	const { ORIGIN, FLY_APP_NAME, PORT = dev ? '5173' : '3000' } = env;
	const origin = ORIGIN || (FLY_APP_NAME ? `https://${FLY_APP_NAME}.fly.dev` : `http://localhost:${PORT}`);
	return `${origin}/admin?magic=${read().key}`;
}

export function enter(url: URL, cookies: Cookies) {
	const { key } = read();
	if (!key || !same(url.searchParams.get('magic') ?? '', key)) error(404, 'Not Found');
	cookies.set(named(url), pass(key), {
		path: '/',
		httpOnly: true,
		secure: url.protocol === 'https:',
		sameSite: 'lax',
		maxAge: 365 * 864e2
	});
}

export function isOwner(url: URL, cookies: Cookies) {
	const { key } = read();
	const kept = cookies.get(named(url));
	return !!key && !!kept && same(kept, pass(key));
}
