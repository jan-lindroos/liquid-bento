import type { Collected, Event, Settings } from '../../types';
import { link } from '../clean';
import type { Kind } from '../kind';
import { range } from './heat';

// What's on in some calendars, or a heatmap of when people are free.
export const calendar: Kind<Settings> = {
	name: 'Calendar',
	icon: 'calendar',
	least: 8,
	size: { w: 12, h: 9 },
	phone: { w: 8, h: 14 },
	by: 'settings',
	// A new one has the calendars of another, on this page if there's one.
	clean(_, { tiles }) {
		const other = tiles().find((one) => one.type === 'calendar' && one.calendars.length);
		const calendars = other?.type === 'calendar' ? other.calendars : [];
		return { calendars: calendars.map((one) => ({ ...one, show: 'busy' })) };
	},
	title: () => 'the calendar'
};

// Its settings, as they've been sent.
export const settings = ({ heatmap, calendars, reserve }: Record<string, unknown>): Settings => ({
	heatmap: heatmap ? range(heatmap) : undefined,
	calendars: collected(calendars),
	reserve: link(reserve)
});
function collected(sent: unknown): Collected[] {
	if (!Array.isArray(sent) || sent.length > 30) throw new Error('Those aren’t calendars.');
	return sent.map(({ id, name, colour, site, from, show }) => {
		const host = site ? URL.parse(`https://${String(site).replace(/^https?:\/\//, '')}`)?.hostname : undefined;
		if (site && !host?.includes('.')) throw new Error('The logo has to be from a website.');
		return {
			id: String(id).slice(0, 40),
			name: String(name).trim().slice(0, 100),
			colour: String(colour).slice(0, 20),
			site: host,
			from: (Array.isArray(from) ? from : []).slice(0, 30).map(String),
			show: show === 'busy' || show === 'details' ? show : 'off'
		};
	});
}

export const hours = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3)) / 60;

// Events of a day that overlap go side by side. Each takes the first lane that's free, and all
// that touch one another share the width.
export function lanes(events: Event[]) {
	const placed = events.map((event) => ({ ...event, lane: 0, lanes: 1 }));
	let touching: typeof placed = [];
	for (const event of placed) {
		if (touching.every((other) => other.end <= event.start)) touching = [];
		while (touching.some((other) => other.lane === event.lane && other.end > event.start)) event.lane++;
		touching.push(event);
		const lanes = Math.max(...touching.map((other) => other.lane)) + 1;
		for (const other of touching) other.lanes = lanes;
	}
	return placed;
}

// Whether the hour from a time can be booked, which is if it's between eight and six and has
// nothing on in it.
export const free = (events: Event[], at: number) =>
	at >= 8 && at <= 17 && !events.some((one) => hours(one.start) < at + 1 && hours(one.end) > at);
