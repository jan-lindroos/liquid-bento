import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, clock, monday, month } from '../src/lib/days.ts';
import { same, who } from '../src/lib/names.ts';
import { arrange, extent, overlap, space } from '../src/lib/page/grid.ts';
import { merge, parse, split } from '../src/lib/server/ical.ts';
import { free, lanes } from '../src/lib/tiles/calendar/calendar.ts';
import { blocks, both, fill, none, press, range, runs, times } from '../src/lib/tiles/calendar/heat.ts';
import { render } from '../src/lib/tiles/note/render.ts';
import { left, vote } from '../src/lib/tiles/poll/poll.ts';
import { hue } from '../src/lib/ui/colours.ts';

const spot = (x, y, w, h) => ({ x, y, w, h });

test('days', () => {
	assert.equal(add('2026-12-31', 1), '2027-01-01');
	assert.equal(monday('2026-12-27'), '2026-12-21');
	assert.equal(month('2026-12-25', 1), '2027-01');
	assert.equal(clock(9.5), '09:30');
});

test('a name is one person, however it’s written', () => {
	assert.ok(same('Ada L', ' ada  l'));
	assert.equal(who('  Ada \n L '), 'Ada L');
	for (const bad of ['', '  ', '\u200d', 7, 'x'.repeat(101)]) assert.throws(() => who(bad));
});

test('a first name is always the same colour', () => {
	for (const name of ['ada', ' ADA  L', 'Ada Lovelace']) assert.equal(hue(name), hue('Ada'));
	assert.notEqual(hue('Grace'), hue('Ada'));
});

test('a tile that’s put on others moves them, and none overlap', () => {
	const all = ['a', 'b', 'c'].map((id, n) => ({ id, ...spot(4 * n, 0, 4, 4) }));
	const now = arrange({ ...all[0], x: 3 }, all, 12);
	assert.deepEqual(now.map(({ id }) => id), ['a', 'b', 'c']);
	assert.equal(now[0].x, 3);
	for (const one of now) for (const other of now) assert.ok(one === other || !overlap(one, other));
	assert.ok(extent(now).columns <= 12);
});

test('a new tile takes the space there is around a square', () => {
	const found = space({ x: 6, y: 1 }, [spot(0, 0, 4, 4)], 12, 4, { w: 6, h: 4 });
	assert.ok(found.x >= 4 && found.x <= 6 && found.w === 6 && found.h === 4);
	assert.equal(space({ x: 1, y: 1 }, [spot(0, 0, 12, 4)], 12, 4, { w: 6, h: 4 }), undefined);
});

test('a heatmap', () => {
	const week = range({ from: '2026-12-21', to: '2026-12-27' });
	for (const bad of [{}, { from: '2026-02-30', to: '2026-03-01' }, { from: '2026-12-02', to: '2026-12-01' }, { from: '2026-01-01', to: '2026-03-01' }])
		assert.throws(() => range(bad));
	const hour = press(undefined, 4);
	assert.deepEqual(hour, { top: 4, bottom: 5, to: true });
	const day = fill(none, hour);
	assert.deepEqual(blocks(day), [{ top: 4, bottom: 5 }]);
	assert.equal(fill(day, press(day, 5)), none);
	assert.equal(press(undefined, 19).top, 18);
	assert.equal(both(day, fill(none, { top: 0, bottom: 1, to: true })).indexOf('110011'), 0);
	assert.deepEqual(times(week, ' Ada ', { '2026-12-21': day }), { name: 'Ada', days: { '2026-12-21': day } });
	assert.throws(() => times(week, 'Ada', { '2026-12-28': day }));
	assert.throws(() => times(week, 'Ada', { '2026-12-21': '<b>' }));
	const [before, on] = runs([{ name: 'Ada', days: { d: day } }, { name: 'Bo', days: {} }], 'd');
	assert.deepEqual([before.to, on.free, on.busy], [4, ['Ada'], ['Bo']]);
});

test('a poll', () => {
	const poll = { question: '', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: ' ' }] };
	assert.deepEqual(vote(poll, 'Ada', ['b']), { name: 'Ada', chosen: ['b'] });
	for (const bad of [['a', 'b'], ['c'], ['d'], 'a']) assert.throws(() => vote(poll, 'Ada', bad));
	assert.deepEqual(vote({ ...poll, many: true }, 'Ada', ['b', 'a']).chosen, ['a', 'b']);
	assert.deepEqual(left([{ chosen: ['a', 'x'] }, { chosen: ['x'] }], poll), [{ chosen: ['a'] }]);
});

test('events side by side, and hours that can be booked', () => {
	const event = (start, end) => ({ start, end });
	const all = lanes([event('09:00', '11:00'), event('10:00', '12:00'), event('11:00', '12:00'), event('13:00', '14:00')]);
	assert.deepEqual(all.map(({ lane, lanes }) => [lane, lanes]), [[0, 2], [1, 2], [0, 2], [0, 1]]);
	assert.ok(free(all, 12) && !free(all, 12.5) && !free(all, 17.5));
});

test('a calendar in the iCal format', () => {
	const now = new Date();
	const stamp = (day, hour) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), day, hour)).toISOString().replace(/[-:]|\.000/g, '');
	const event = (id, ...more) => ['BEGIN:VEVENT', `UID:${id}`, `DTSTART:${stamp(10, 9)}`, `DTEND:${stamp(10, 10)}`, `SUMMARY:${id}`, ...more, 'END:VEVENT'];
	const ics = [
		'BEGIN:VCALENDAR',
		'X-WR-CALNAME:Work',
		...event('plain', 'ATTENDEE;CN=Grace Hopper:mailto:grace@example.org', 'ATTENDEE:mailto:me@example.org'),
		...event('private', 'CLASS:PRIVATE'),
		...event('off', 'STATUS:CANCELLED'),
		...event('declined', 'ATTENDEE;PARTSTAT=DECLINED:mailto:me@example.org'),
		...event('weekly', 'RRULE:FREQ=WEEKLY;COUNT=2'),
		'END:VCALENDAR'
	].join('\r\n');
	const { name, items } = parse(ics, ['https://calendar.example/me%40example.org/basic.ics']);
	assert.equal(name, 'Work');
	assert.deepEqual(items.map(({ title }) => title), ['plain', undefined, 'weekly', 'weekly']);
	assert.deepEqual(items[0].people, ['Grace']);
	assert.equal(items[1].people, undefined);

	// One bad address, or an invitation from somebody unkind, doesn't stop the rest.
	const odd = (...lines) => parse(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:odd', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), ['https://calendar.example/100%']).items;
	assert.equal(odd(`DTSTART:${stamp(10, 9)}`, `DTEND:${stamp(10, 10)}`).length, 1);
	assert.ok(odd('DTSTART:20200101T090000Z', 'DTEND:20200101T090001Z', 'RRULE:FREQ=SECONDLY').length < 1e5);
	const [ages] = odd('DTSTART:19000101T090000Z', 'DTEND:29000101T090000Z');
	assert.ok(split('c', ages).length < 100 && ages.end - ages.start < 100 * 864e5);
	assert.deepEqual(odd('DTSTART:20200101T090000Z', 'DTEND:20200101T100000Z'), []);
});

test('an event past midnight is in pieces, and what overlaps is one', () => {
	const pieces = split('c', { start: new Date(2026, 11, 8, 23), end: new Date(2026, 11, 9, 1, 30) });
	assert.deepEqual(pieces.map(({ day, start, end }) => [day, start, end]), [
		['2026-12-08', '23:00', '24:00'],
		['2026-12-09', '00:00', '01:30']
	]);
	const at = (start, end) => ({ calendar: 'c', day: 'd', start, end });
	assert.deepEqual(merge([at('10:00', '12:00'), at('09:00', '10:30'), at('13:00', '14:00')]), [at('09:00', '12:00'), at('13:00', '14:00')]);
});

test('a note is safe to show, and its files find one another', () => {
	const text = '# A *title*\n\n<img src=x onerror=alert(1)> [bad](javascript:alert(1)) [More](More.md)\n\n- [x] Done (due 2026-01-01)';
	const [note, more] = render([{ name: 'Note.md', text }, { name: 'More.md', text: 'x' }, { name: 'Loose.md', text: '# <b>' }]);
	assert.equal(note.title, 'A title');
	assert.ok(!/<img|javascript:/.test(note.html));
	assert.match(note.html, /data-to="More\.md"/);
	assert.match(note.html, /type="checkbox" checked.*<time datetime="2026-01-01"/s);
	assert.match(note.html, /data-to="Loose\.md"/);
	assert.ok(!note.html.includes('<b>'));
	assert.equal(more.title, 'More');
});

test('no note can stop its page from being shown', () => {
	for (const host of ['constructor', '__proto__']) assert.match(render([{ name: 'a.md', text: `[a](https://${host}/)` }])[0].html, /favicon\.ico/);
	assert.match(render([{ name: 'a.md', text: '>'.repeat(1e5) }])[0].html, /^<p>&#62;/);
});
