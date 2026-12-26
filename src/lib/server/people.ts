import { randomUUID } from 'node:crypto';
import { error, json, text, type RequestEvent } from '@sveltejs/kit';
import { same } from '$lib/names';
import { long, tried } from '$lib/server/answers';
import { update } from '$lib/server/live';
import { often, wait } from '$lib/server/often';
import { edit, find, owned, seen } from '$lib/server/pages';
import type { Page } from '$lib/server/store';
import type { Tile } from '$lib/types';

// What people put in a tile by their names: when they're free, or what they choose. Anyone who
// can see the page can, even if it's only for reading, which the main one always is.
type Person = { id: string; tile: string; name: string };
type Sent = Record<string, unknown>;
type Put = (page: Page, tile: Tile | undefined, sent: Sent) => void;

export const which = ({ url }: RequestEvent) => url.searchParams.get('tile') ?? '';

// Puts in what's been sent, and answers with what everyone has.
export async function put(event: RequestEvent, how: Put, shown: (page: Page, tile: string) => unknown) {
	const { url, request } = event;
	if (request.headers.get('origin') !== url.origin) error(403, 'Not from here');
	const { id } = seen(event);
	if (often(event.getClientAddress(), 'people', 60)) return text(wait, { status: 429 });
	if (long(request, 1e4)) return text('That’s too long.', { status: 413 });
	return tried(async () => {
		const sent = await request.json();
		edit(id, (page) => how(page, page.tiles.find((one) => one.id === which(event)), sent));
		update(id);
		return json(shown(find(id)!, which(event)));
	});
}

// Whoever goes by a name in a tile, or somebody new. They're only given another name when that's
// asked for, by what it was, and never one that's taken.
export function person<T extends Person>(all: T[], blank: Omit<T, 'id'>, was: unknown): T {
	const called = (name: string) => all.find((one) => one.tile === blank.tile && same(one.name, name));
	let one = called(blank.name);
	if (typeof was === 'string') {
		if (!same(was, blank.name)) {
			if (one) throw new Error(`${one.name} is already here.`);
			one = called(was);
		}
		if (one) one.name = blank.name;
	}
	if (!one) all.push((one = { id: randomUUID(), ...blank } as T));
	return one;
}

// All of them, if there's room for that many.
export function room<T extends Person>(all: T[], tile: string) {
	if (all.filter((one) => one.tile === tile).length > 100 || all.length > 1000)
		throw new Error('There’s no room for more people.');
	return all;
}

// Takes somebody out, which is for the owner.
export function forget(event: RequestEvent, word: 'times' | 'votes') {
	const { id } = owned(event);
	const gone = event.url.searchParams.get('person');
	edit(id, (page) => Object.assign(page, { [word]: page[word]?.filter((one: Person) => one.id !== gone) }));
	update(id);
	return new Response(null, { status: 204 });
}
