import assert from 'node:assert/strict';
import { test } from 'node:test';
import './site.js';

const { check } = await import('../src/lib/server/tiles.ts');
const { settings } = await import('../src/lib/tiles/calendar/calendar.ts');
const { kinds, types } = await import('../src/lib/tiles/kinds.ts');

const place = { id: 't', x: 0, y: 0, w: 8, h: 8 };
const sent = (type, words, owner = false, tiles = []) => check({ ...place, type, ...words }, tiles, owner);

test('a new one of every kind can be added, and is cleaned the same again', () => {
	for (const type of types) {
		const tile = JSON.parse(JSON.stringify(sent(type, {}, true)));
		assert.deepEqual(JSON.parse(JSON.stringify(check(tile, [tile], true))), tile);
		assert.equal(typeof kinds[type].title({ ...tile, notes: [{ title: '' }] }), 'string');
	}
	for (const type of ['constructor', ['media'], undefined, 'x']) assert.throws(() => sent(type, {}, true), /no such tile/);
});

test('its place', () => {
	for (const bad of [{ x: -1 }, { y: 0.5 }, { w: 2 }, { h: 201 }, { x: '1' }, { phone: null }, { phone: { x: 5, y: 0, w: 4, h: 4 } }])
		assert.throws(() => sent('poll', bad), /out of place/);
	assert.throws(() => sent('calendar', { w: 7 }, true), /out of place/);
	assert.deepEqual(sent('poll', { phone: { x: 0, y: 9, w: 8, h: 4, evil: 1 } }).phone, { x: 0, y: 9, w: 8, h: 4 });
});

test('only what it can have is kept', () => {
	assert.ok(!('evil' in sent('table', { evil: 1 })));
	assert.deepEqual(sent('table', { rows: [{ id: 'r', cells: { name: ' a\nb', done: true, evil: 'x', date: 7 } }] }).rows, [
		{ id: 'r', cells: { name: ' a b', done: true } }
	]);
	assert.throws(() => sent('table', { columns: [{ id: 'a', type: 'tick' }] }));
	const wide = [90.4, 1, 1e9, '90', null].map((width, n) => ({ id: `c${n}`, name: '', type: 'text', width }));
	assert.deepEqual(sent('table', { columns: wide }).columns.map(({ width }) => width), [90, 60, 1000, undefined, undefined]);
	assert.throws(() => sent('table', { rows: [{ id: 'r' }, { id: 'r' }] }));
	for (const id of ['"><b>', 'constructor']) assert.throws(() => sent('table', { rows: [{ id }] }), /an id/);
	assert.throws(() => sent('poll', { question: 'x'.repeat(301) }));
	assert.throws(() => sent('markdown', { files: [] }));
	assert.throws(() => sent('markdown', { files: [{ name: 'a', text: 'x'.repeat(1e5 + 1) }] }));
});

test('a picture has been uploaded, and leads to https', () => {
	for (const bad of [{ picture: 'https://example.org/a.png' }, { picture: '/pictures/../site.yaml' }, { to: 'javascript:alert(1)' }, { to: 'http://example.org' }])
		assert.throws(() => sent('media', bad));
	assert.deepEqual(sent('media', { tweaks: { variance: 9, vibrancy: 0.5, evil: 1 } }).tweaks, { variance: 1 });
});

test('a calendar is the owner’s', () => {
	assert.throws(() => sent('calendar', {}), /Only the owner/);
	const from = ['https://example.org/secret.ics'];
	const was = { ...place, type: 'calendar', calendars: [{ id: 'c', name: 'C', colour: 'sky', from, show: 'details' }], reserve: 'https://example.org/' };
	assert.deepEqual(sent('calendar', { x: 1, calendars: [], reserve: 'x' }, false, [was]), { ...was, x: 1 });
	// Another has none of what’s in that.
	const other = sent('calendar', { id: 'new' }, true, [was]);
	assert.deepEqual([other.calendars, other.heatmap, other.reserve], [[], undefined, undefined]);
});

test('a calendar’s settings', () => {
	const { calendars } = settings({ calendars: [{ id: 'c', name: ' C ', colour: 'sky', site: 'https://example.org/x', from, show: 'x', evil: 1 }] });
	assert.deepEqual(calendars, [{ id: 'c', name: 'C', colour: 'sky', site: 'example.org', from: [], show: 'off' }]);
	for (const bad of [{}, { calendars: [], reserve: 'javascript:x' }, { calendars: [{ site: 'x' }] }, { calendars: [], heatmap: { from: 'x' } }])
		assert.throws(() => settings(bad));
});
const from = 'not a list';
