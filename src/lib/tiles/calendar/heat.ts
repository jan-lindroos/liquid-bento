import { add, clock, isDay } from '../../days';
import { who } from '../../names';
import type { Free, Range } from '../../types';

// When people are free, by the half hour from eight to six. Somebody's day is kept as a one or
// a nought for each.
export const first = 8;
export const halves = 20;
export const none = '0'.repeat(halves);
export const at = (half: number) => clock(first + half / 2);

export function days({ from, to }: Range) {
	const all = [from];
	while (all.at(-1)! < to) all.push(add(all.at(-1)!, 1));
	return all;
}

// The days that have been sent to choose from, from the first to the last.
export function range(sent: unknown): Range {
	const { from, to } = Object(sent);
	for (const day of [from, to])
		if (!isDay(day) || !day.startsWith('20') || add(day, 0) !== day) throw new Error('That isn’t a date.');
	if (to < from) throw new Error('It ends before it starts.');
	if (days({ from, to }).length > 31) throw new Error('A month is the most there’s room for.');
	return { from, to };
}

// What somebody's sent: their name, and the days in which they've changed when they're free.
export function times(range: Range, sent: unknown, changed: unknown): Omit<Free, 'id'> {
	const name = who(sent);
	const [all, kept] = [days(range), Object.entries(Object(changed))];
	for (const [day, on] of kept)
		if (!all.includes(day) || typeof on !== 'string' || !/^[01]{20}$/.test(on))
			throw new Error('Those days have changed. Open the page again.');
	return { name, days: Object.fromEntries(kept) as Free['days'] };
}

// Some halves of a day, by the first and the last of them.
export type Block = { top: number; bottom: number };
export const blocks = (day = ''): Block[] =>
	[...day.matchAll(/1+/g)].map((run) => ({ top: run.index, bottom: run.index + run[0].length - 1 }));
// What pressing one does: an hour is added, and one that's in goes with all that it's in.
export function press(day: string | undefined, half: number): Block & { to: boolean } {
	const on = blocks(day).find(({ top, bottom }) => half >= top && half <= bottom);
	if (on) return { ...on, to: false };
	const top = Math.min(half, halves - 2);
	return { top, bottom: top + 1, to: true };
}
export const fill = (day = none, { top, bottom, to }: Block & { to: boolean }) =>
	[...day].map((was, half) => (half < top || half > bottom ? was : to ? '1' : '0')).join('');
// All that's in either.
export const both = (one: string, other = none) => [...one].map((on, half) => (other[half] === '1' ? '1' : on)).join('');

// A time in which the same people are free, by the first of its halves and the one after it.
export type Run = { from: number; to: number; free: string[]; busy: string[] };
export function runs(people: Free[], day: string) {
	const all: (Run & { same: string })[] = [];
	for (let at = 0; at < halves; at++) {
		const on = people.map(({ days }) => days[day]?.[at] === '1');
		const same = on.join();
		const last = all.at(-1);
		if (last?.same === same) last.to = at + 1;
		else {
			const names = (which: boolean) => people.filter((_, n) => on[n] === which).map(({ name }) => name);
			all.push({ from: at, to: at + 1, free: names(true), busy: names(false), same });
		}
	}
	return all;
}
