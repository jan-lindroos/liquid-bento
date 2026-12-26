import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { parse } from 'yaml';
import { ask, change, kept, ownersLink, page, somebody } from './site.js';

const [owner, guest] = [somebody(), somebody()];
const place = { x: 0, y: 0, w: 8, h: 8 };
const live = (who, id, body) => ask(who, 'POST', `/shared/live?magic=${id}`, { body });

before(async () => {
	change(({ pages }) => {
		const tiles = [
			{ id: 'cal', type: 'calendar', ...place, calendars: [{ id: 'c', name: 'C', colour: 'sky', from: ['https://calendar.example/secret'], show: 'off' }] },
			{ id: 'heat', type: 'calendar', ...place, calendars: [], heatmap: { from: '2026-12-21', to: '2026-12-22' } },
			{ id: 'poll', type: 'poll', ...place, question: '?', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] }
		];
		pages.push({ id: 'open', name: 'Open', tiles }, { id: 'fixed', name: 'F', fixed: true, tiles }, { id: 'off', name: 'O', off: true, tiles });
	});
	assert.equal((await ask(owner, 'GET', ownersLink)).to, '/');
});

test('only the owner’s link makes an owner', async () => {
	for (const bad of ['', '?magic=', '?magic=x', '?magic=undefined'])
		assert.equal((await ask(guest, 'GET', `/admin${bad}`)).status, 404);
	assert.equal(guest.cookies.size, 0);
	const key = new URL(ownersLink).searchParams.get('magic');
	assert.ok(![...owner.cookies.values()].join().includes(key));
	assert.equal((await ask({ cookies: new Map([['__Host-owner', key]]) }, 'PUT', '/shared/settings?magic=open', { body: {} })).status, 404);
});

test('others can’t manage anything', async () => {
	const was = kept();
	for (const id of ['home', 'open', 'fixed', 'off', 'none'])
		for (const [method, path] of [['PUT', 'settings'], ['DELETE', 'settings'], ['GET', 'calendar'], ['POST', 'calendar'], ['PUT', 'calendar'], ['DELETE', 'times'], ['DELETE', 'votes']]) {
			const { status } = await ask(guest, method, `/shared/${path}?magic=${id}&tile=cal`, method === 'GET' ? {} : { body: {} });
			assert.equal(status, 404, `${method} ${path} ${id}`);
		}
	assert.equal((await ask(guest, 'POST', '/?/make')).status, 404);
	for (const id of ['home', 'fixed', 'off', 'none'])
		for (const method of ['GET', 'POST', 'PUT'])
			assert.equal((await ask(guest, method, `/shared/live?magic=${id}`, method === 'GET' ? {} : { body: {} })).status, 404);
	for (const id of ['home', 'off', 'none', '']) assert.equal((await ask(guest, 'GET', `/shared?magic=${id}`)).status, 404);
	assert.equal(kept(), was);
});

test('what others are sent has no settings and no addresses in it', async () => {
	const { data } = await ask(guest, 'GET', '/shared?magic=open');
	assert.ok(!data.manage && data.tiles.length === 3);
	assert.ok(!JSON.stringify(data).includes('secret'));
	assert.ok((await ask(owner, 'GET', '/shared?magic=off')).data.manage);
});

test('only links on a page are looked up, and never where a calendar is from', async (t) => {
	const asked = [];
	t.mock.method(globalThis, 'fetch', async (url) => {
		asked.push(String(url));
		return new Response('<title>One &amp; two</title><meta property="og:image" content="/a.png">', { headers: { 'content-type': 'text/html' } });
	});
	change(({ pages }) => pages.push({ id: 'links', name: 'L', fixed: true, tiles: [
		{ id: 'n', type: 'markdown', ...place, files: [{ name: 'a.md', text: '[a](https://1.1.1.1/a) (https://1.1.1.1/b) [c](https://127.0.0.1/c)' }] },
		{ id: 'k', type: 'calendar', ...place, calendars: [{ id: 'c', name: 'C', colour: 'sky', from: ['https://1.1.1.1/secret'], show: 'off' }] }
	] }));
	const about = async (to, id = 'links') => ask(guest, 'GET', `/shared/preview?magic=${id}&to=${encodeURIComponent(to)}`);
	assert.deepEqual(JSON.parse((await about('https://1.1.1.1/a')).text), { title: 'One & two', image: 'https://1.1.1.1/a.png' });
	assert.match((await about('https://1.1.1.1/b')).text, /One/);
	for (const to of ['https://1.1.1.1/secret', 'https://1.1.1.1/', 'https://127.0.0.1/c', 'https://1.1.1.1/a/other', '']) assert.equal((await about(to)).text, '{}', to);
	assert.deepEqual(asked, ['https://1.1.1.1/a', 'https://1.1.1.1/b']);
	for (const id of ['off', 'none']) assert.equal((await about('https://1.1.1.1/a', id)).status, 404);
});

test('a calendar that can’t be reached is missing, and the rest are there', async (t) => {
	const now = new Date();
	const stamp = (hour) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), 10, hour)).toISOString().replace(/[-:]|\.000/g, '');
	const ics = `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:${stamp(9)}\r\nDTEND:${stamp(10)}\r\nSUMMARY:A\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
	t.mock.method(console, 'error', () => {});
	t.mock.method(globalThis, 'fetch', async (url) => (String(url).endsWith('up') ? new Response(ics) : new Response('', { status: 503 })));
	const from = (...ends) => ends.map((end) => `https://calendar.example/${end}`);
	change(({ pages }) => pages.push({ id: 'some', name: 'S', fixed: true, tiles: [
		{ id: 'k', type: 'calendar', ...place, calendars: [
			{ id: 'a', name: 'A', colour: 'sky', from: from('up'), show: 'details' },
			{ id: 'b', name: 'B', colour: 'sky', from: from('up', 'down'), show: 'busy' }
		] }
	] }));
	const { events, missing } = (await ask(guest, 'GET', '/shared?magic=some')).data.dates.k;
	assert.deepEqual(events.map(({ calendar, title }) => [calendar, title]), [['a', 'A'], ['b', undefined]]);
	assert.deepEqual(missing, ['B']);
});

test('a guest adds tiles, and only takes away guests’', async () => {
	assert.equal((await live(guest, 'open', { put: { mine: { type: 'markdown', ...place, guest: false } } })).status, 204);
	assert.equal(page('open').tiles.at(-1).guest, true);
	assert.equal((await live(guest, 'open', { put: { c: { type: 'calendar', ...place } } })).status, 400);
	assert.equal((await live(guest, 'open', { gone: ['poll'] })).status, 400);
	assert.equal((await live(guest, 'open', { put: { cal: { x: 3, calendars: [] } } })).status, 204);
	const { x, calendars } = page('open').tiles[0];
	assert.deepEqual([x, calendars.length], [3, 1]);
	assert.equal((await live(guest, 'open', { gone: ['mine'] })).status, 204);
	assert.equal(page('open').tiles.length, 3);
});

test('a change is made whole or not at all', async () => {
	const was = kept();
	const { status } = await live(owner, 'open', { put: { cal: { x: 9 }, poll: { x: -1 } } });
	assert.equal(status, 400);
	assert.equal(kept(), was);
});

test('a guest can’t break a page or fill it up', async () => {
	const note = (text) => ({ type: 'markdown', ...place, files: [{ name: 'a.md', text }] });
	const was = kept();
	for (const id of ['constructor', 'toString', '"]', 'x'.repeat(41)]) assert.equal((await live(guest, 'open', { put: { [id]: note('') } })).status, 400, id);
	const full = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => [id, note('x'.repeat(9e4))]));
	assert.match((await live(guest, 'open', { put: full })).text, /no room/);
	assert.equal((await live(guest, 'open', { put: { a: note('x'.repeat(4e6)) } })).status, 413);
	assert.equal(kept(), was);
});

test('only what’s on a page can be busy, and who doesn’t listen is let go', async (t) => {
	const [mine, theirs] = await Promise.all([owner, guest].map(async (who) => (await ask(who, 'GET', '/shared/live?magic=open')).stream));
	t.after(() => Promise.allSettled([mine.cancel(), theirs.cancel()]));
	const hear = async (stream) => new TextDecoder().decode((await stream.read()).value);
	const { who } = JSON.parse((await hear(mine)).slice(6));
	const busy = async () => {
		for (;;) {
			const said = await hear(theirs);
			if (said.startsWith('data: {"busy"')) return JSON.parse(said.slice(6)).busy;
		}
	};
	assert.deepEqual(await busy(), {});
	await live(owner, 'open', { who, busy: 'poll' });
	assert.deepEqual(await busy(), { poll: '#4b7bec' });
	await live(owner, 'open', { who, busy: { evil: 'x' } });
	assert.deepEqual(await busy(), {});

	for (let n = 0; n < 60; n++) {
		await live(owner, 'open', { put: { big: { type: 'markdown', ...place, files: [{ name: 'a.md', text: `${n}${'x'.repeat(9e4)}` }] } } });
		await new Promise((done) => setTimeout(done, 5));
	}
	await live(owner, 'open', { gone: ['big'] });
	await assert.rejects(hear(mine));
});

test('what notes are written as is only sent to who can write', async () => {
	await live(owner, 'fixed', { put: { note: { type: 'markdown', ...place, files: [{ name: 'a.md', text: '[//]: # (aside)\n\nHello' }] } } });
	const sent = async (who) => JSON.stringify((await ask(who, 'GET', '/shared?magic=fixed')).data);
	assert.ok((await sent(owner)).includes('aside'));
	assert.ok((await sent(guest)).includes('Hello') && !(await sent(guest)).includes('aside'));
	await live(owner, 'fixed', { gone: ['note'] });
});

test('nothing’s changed from another site', async () => {
	for (const origin of ['https://evil.example', null])
		for (const [method, path] of [['PUT', 'settings'], ['POST', 'live'], ['PUT', 'calendar']])
			assert.equal((await ask(owner, method, `/shared/${path}?magic=open`, { origin, body: {} })).status, 403);
	assert.equal((await ask(guest, 'POST', '/shared/votes?magic=open&tile=poll', { origin: null, body: {} })).status, 403);
});

test('anyone who sees a page can vote and say when they’re free', async () => {
	const vote = (id, body, from = id) => ask(guest, 'POST', `/shared/votes?magic=${id}&tile=poll`, { body, from });
	for (const id of ['open', 'fixed']) assert.equal((await vote(id, { name: 'Ada', chosen: ['a'] })).status, 200);
	for (const id of ['off', 'none']) assert.equal((await vote(id, { name: 'Ada', chosen: ['a'] })).status, 404);
	await vote('open', { name: 'Bo', chosen: ['b'] });
	assert.equal((await vote('open', { name: 'ADA', was: 'Bo', chosen: ['b'] })).status, 400);
	await vote('open', { name: 'Bob', was: 'Bo', chosen: ['a'] });
	await vote('open', { name: 'ada', chosen: [] });
	assert.deepEqual(page('open').votes.map(({ name, chosen }) => [name, chosen]), [['Bob', ['a']]]);

	const on = '1'.repeat(20);
	const say = (body) => ask(guest, 'POST', '/shared/times?magic=open&tile=heat', { body });
	await say({ name: 'Ada', days: { '2026-12-21': on } });
	const { text } = await say({ name: 'ada', days: { '2026-12-22': on } });
	assert.deepEqual(JSON.parse(text).map(({ name, days }) => [name, days]), [['Ada', { '2026-12-21': on, '2026-12-22': on }]]);
	const [{ id }] = JSON.parse(text);
	assert.equal((await ask(owner, 'DELETE', `/shared/times?magic=open&person=${id}`)).status, 204);
	assert.deepEqual(page('open').times, []);
});

test('only so much from one place in a minute', async () => {
	const vote = () => ask(guest, 'POST', '/shared/votes?magic=open&tile=poll', { body: { name: 'Ada', chosen: ['a'] }, from: '9.9.9.9' });
	const all = [];
	for (let n = 0; n < 125; n++) all.push((await vote()).status);
	assert.ok(all.includes(200) && all.includes(429));
});

test('the owner makes, changes and deletes pages, and the main one stays', async () => {
	const { to } = await ask(owner, 'POST', '/?/make');
	const id = new URL(to, 'https://example.org').searchParams.get('magic');
	assert.match(id, /^[0-9a-f]{20}$/);
	assert.equal((await ask(owner, 'PUT', `/shared/settings?magic=${id}`, { body: { name: ' New ' } })).status, 204);
	assert.deepEqual([page(id).name, page(id).fixed, page(id).off], ['New', true, false]);
	assert.equal((await ask(owner, 'DELETE', `/shared/settings?magic=${id}`)).status, 204);
	assert.equal(page(id), undefined);
	await ask(owner, 'PUT', '/shared/settings?magic=home', { body: { name: 'Site', fixed: false, off: true } });
	assert.deepEqual([page('home').fixed, page('home').off], [true, undefined]);
	assert.equal((await ask(owner, 'DELETE', '/shared/settings?magic=home')).status, 400);
});

test('only the owner puts the pages in order, the main one too', async () => {
	const ids = () => parse(kept()).pages.map(({ id }) => id);
	const was = ids();
	const put = (who, body) => ask(who, 'PUT', '/shared/order', { body });
	assert.equal((await put(guest, ['off', 'open'])).status, 404);
	assert.equal((await put(owner, {})).status, 400);
	assert.deepEqual(ids(), was);
	const to = was.filter((id) => id !== 'home' && id !== 'links').reverse();
	assert.equal((await put(owner, [...to, 'none', 'home'])).status, 204);
	assert.deepEqual(ids(), ['links', ...to, 'home']);
});

test('uploads are known by what’s in them', async () => {
	const put = (body) => ask(guest, 'PUT', '/shared/live?magic=open', { body });
	assert.equal((await put(new TextEncoder().encode('<svg onload=alert(1)>'))).status, 400);
	const { status, text } = await put(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]));
	assert.equal(status, 200);
	assert.match(JSON.parse(text), /^\/pictures\/[0-9a-f]{32}\.png$/);
	assert.equal((await live(guest, 'open', { put: { p: { type: 'media', ...place, picture: JSON.parse(text) } } })).status, 204);
});

test('other names of the site lead to its main one', async () => {
	const { status, to } = await ask(guest, 'GET', '/shared?magic=open', { host: 'old.example' });
	assert.deepEqual([status, to], [308, 'https://example.org/shared?magic=open']);
});
