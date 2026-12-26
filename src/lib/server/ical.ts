import ICAL from 'ical.js';
import { add as later } from '$lib/days';
import type { Event } from '$lib/types';

// Something that's on in a calendar. One that's private has neither a title nor people.
export type Item = { start: Date; end: Date; title?: string; people?: string[] };
export type Feed = { name?: string; items: Item[] };

// This month and the next, with the ends of the weeks they share with others.
function range() {
	const now = new Date();
	const [year, month] = [now.getFullYear(), now.getMonth()];
	return [new Date(year, month, -6), new Date(year, month + 2, 7)];
}

// A first name, or as much as an address gives of one.
function first(name: string) {
	const [one] = name.split(/[ .@]/);
	return one.slice(0, 1).toUpperCase() + one.slice(1);
}

// A calendar without what's long over, which can be years of it and takes seconds to read. What
// repeats, or is told by how long it lasts, stays.
function recent(ics: string, from: Date) {
	const first = later(from.toISOString().slice(0, 10), -2).replaceAll('-', '');
	return ics.replace(/^BEGIN:VEVENT\r?\n[^]*?^END:VEVENT\r?\n/gm, (event) => {
		if (/^(RRULE|RDATE|RECURRENCE-ID|DURATION)/m.test(event)) return event;
		const days = [...event.matchAll(/^DT(?:START|END)\b.*?:(\d{8})/gm)];
		return days.length && days.every(([, day]) => day < first) ? '' : event;
	});
}

function decoded(address: string) {
	try {
		return decodeURIComponent(address);
	} catch {
		return address;
	}
}

// Reads a calendar in the iCal format. Left out are whole days, and what's been called off or
// declined, or doesn't take up any time.
export function parse(ics: string, addresses: string[]): Feed {
	const [from, to] = range();
	const calendar = new ICAL.Component(ICAL.parse(recent(ics, from)));
	const text = (part: ICAL.Component, name: string) => String(part.getFirstPropertyValue(name) ?? '');
	const name = text(calendar, 'x-wr-calname');
	// Google has whose calendar it is in the address, and in others of the owner's they're only
	// one of the people.
	const self = addresses.flatMap((one) => decoded(one).toLowerCase().split('/'));

	const items: Item[] = [];
	function add({ component, summary, attendees }: ICAL.Event, start: ICAL.Time, end: ICAL.Time) {
		const item: Item = { start: start.toJSDate(), end: end.toJSDate() };
		if (start.isDate || item.end <= from || item.start >= to) return;
		// Something can go on for thousands of years.
		if (item.start < from) item.start = from;
		if (item.end > to) item.end = to;
		if (text(component, 'status') === 'CANCELLED' || text(component, 'transp') === 'TRANSPARENT') return;
		const people = attendees.map((one) => ({
			email: String(one.getFirstValue()).replace(/^mailto:/i, '').toLowerCase(),
			name: one.getFirstParameter('cn'),
			kind: one.getFirstParameter('cutype'),
			answer: one.getFirstParameter('partstat')
		}));
		if (people.some(({ email, answer }) => answer === 'DECLINED' && self.includes(email))) return;
		if (!/^(PRIVATE|CONFIDENTIAL)$/.test(text(component, 'class'))) {
			item.title = summary;
			item.people = people
				.filter(({ email, kind }) => !self.includes(email) && !/^(RESOURCE|ROOM)$/.test(kind))
				.map(({ email, name }) => first(name || email));
		}
		items.push(item);
	}

	// Times of one that repeats that aren't like the rest are events of their own, with its id.
	const series = Map.groupBy(calendar.getAllSubcomponents('vevent'), (event) => text(event, 'uid'));
	for (const all of series.values()) {
		const changed = all.filter((event) => event.hasProperty('recurrence-id'));
		const main = all.find((event) => !changed.includes(event));
		const event = main && new ICAL.Event(main, { exceptions: changed });
		if (event?.isRecurring()) {
			const times = event.iterator();
			// Anyone can send an invitation, and one to something every second would never be read
			// to its end. This many is every day for a century.
			let n = 0;
			// Those that were over before it starts needn't be looked at, unless some were changed.
			const lasts = event.endDate.toJSDate().getTime() - event.startDate.toJSDate().getTime() + 864e5;
			const soonest = changed.length ? -Infinity : from.getTime() - lasts;
			for (let at = times.next(); at && at.toJSDate() < to && n < 4e4; at = times.next()) {
				n++;
				if (at.toJSDate().getTime() < soonest) continue;
				const { item, startDate, endDate } = event.getOccurrenceDetails(at);
				add(item, startDate, endDate);
			}
		} else {
			for (const one of all.map((event) => new ICAL.Event(event, { exceptions: [] })))
				add(one, one.startDate, one.endDate);
		}
	}
	return { name, items };
}

// A time that runs past midnight is a piece on each of its days, in the server's time zone, TZ.
// Whole days are left out.
export function split(calendar: string, item: Item) {
	const [start, end] = [item.start, item.end].map((time) => time.toLocaleString('sv-SE').slice(0, 16));
	const pieces: Event[] = [];
	for (let day = start.slice(0, 10); day <= end.slice(0, 10); ) {
		const piece = {
			calendar,
			day,
			start: start.startsWith(day) ? start.slice(11) : '00:00',
			end: end.startsWith(day) ? end.slice(11) : '24:00'
		};
		if (piece.start < piece.end && !(piece.start === '00:00' && piece.end === '24:00'))
			pieces.push(piece);
		day = later(day, 1);
	}
	return pieces;
}

// Those that overlap as one, for when there'd be nothing to tell them apart by.
export function merge(pieces: Event[]) {
	const merged: Event[] = [];
	for (const event of pieces.toSorted((a, b) => a.start.localeCompare(b.start))) {
		const over = merged.find((other) => other.day === event.day && other.end > event.start);
		if (!over) merged.push(event);
		else if (event.end > over.end) over.end = event.end;
	}
	return merged;
}
