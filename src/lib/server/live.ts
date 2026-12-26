import { randomUUID } from 'node:crypto';
import { error, json, text, type RequestEvent } from '@sveltejs/kit';
import { long, tried } from '$lib/server/answers';
import { dates } from '$lib/server/calendar';
import { often, wait } from '$lib/server/often';
import { asked, edit, find } from '$lib/server/pages';
import { add, sweep } from '$lib/server/pictures';
import { check, show, withPeople } from '$lib/server/tiles';
import { id as valid } from '$lib/tiles/clean';
import { left } from '$lib/tiles/poll/poll';

// Everyone who has a page open that can be changed. Each hears of every change to it, by an
// event stream, and of the tiles that others are busy with.
type Reader = {
	owner: boolean;
	// The last of their own changes that the page has in it.
	n: number;
	// The page as it was last sent to them, and the change of theirs that was then the last.
	had?: { n: number; tiles: string };
	colour: string;
	// The tile they're moving or writing in, and when that lapses.
	busy?: string;
	lapse?: ReturnType<typeof setTimeout>;
	send: (what: object) => void;
	write: (...pieces: Uint8Array[]) => void;
};
type Room = { readers: Map<string, Reader>; again?: boolean };
const rooms = new Map<string, Room>();

const bytes = (text: string) => new TextEncoder().encode(text);
const message = (what: object) => bytes(`data: ${JSON.stringify(what)}\n\n`);

const colours = ['#4b7bec', '#e8590c', '#0ca678', '#ae3ec9', '#e64980', '#f59f00'];

function listen(page: string, owner: boolean) {
	const room = rooms.get(page) ?? { readers: new Map<string, Reader>() };
	const { readers } = room;
	if (!owner && readers.size >= 50) return text('Too many people are here.', { status: 503 });
	rooms.set(page, room);
	const who = randomUUID();
	let beat: ReturnType<typeof setInterval>;
	const leave = () => {
		clearInterval(beat);
		clearTimeout(readers.get(who)?.lapse);
		readers.delete(who);
		if (!readers.size && rooms.get(page) === room) rooms.delete(page);
		tellBusy(room);
	};
	// Somebody who's fallen this far behind is let go, as what they've yet to read is kept here.
	// Their browser starts again by itself.
	const most = new ByteLengthQueuingStrategy({ highWaterMark: 4e6 });
	const stream = new ReadableStream<Uint8Array>({
		start(to) {
			const write = (...pieces: Uint8Array[]) => {
				if (to.desiredSize! > 0) return pieces.forEach((piece) => to.enqueue(piece));
				to.error();
				leave();
			};
			const taken = [...readers.values()].map(({ colour }) => colour);
			const colour = colours.find((one) => !taken.includes(one)) ?? colours[readers.size % 6];
			const send = (what: object) => write(message(what));
			readers.set(who, { owner, n: 0, colour, send, write });
			// Or something between here and there may take it to be over.
			beat = setInterval(() => write(bytes(':\n\n')), 25_000);
			send({ who });
			update(page);
			tellBusy(room);
		},
		cancel: leave
	}, most);
	return new Response(stream, {
		headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }
	});
}

// Sends everyone the page as it is now. What changes meanwhile is sent after, so that the
// last to arrive is always the latest.
export async function update(id: string) {
	const room = rooms.get(id);
	if (!room) return;
	if (room.again !== undefined) {
		room.again = true;
		return;
	}
	try {
		do {
			room.again = false;
			const page = find(id);
			const all = [...room.readers.values()].map((reader) => ({ reader, n: reader.n }));
			// The same for everyone but for its start, so there's only one of it however many there are.
			const tiles = page && `"tiles":${JSON.stringify(withPeople(page, await show(page.tiles, false)))}}\n\n`;
			const end = tiles && bytes(tiles);
			for (const { reader, n } of all)
				if (end && (reader.owner || (!page.fixed && !page.off))) {
					// Nothing's new to them when somebody else comes, or only turns to another tile.
					if (reader.had?.n === n && reader.had.tiles === tiles) continue;
					reader.had = { n, tiles };
					reader.write(bytes(`data: {"n":${n},`), end);
				}
				// It's not for them to change any more, or not there.
				else reader.send({ over: true });
		} while (room.again);
	} catch (problem) {
		console.error(problem);
	} finally {
		room.again = undefined;
	}
}

// Sends everyone what the calendars show, unless they've changed again before it's known.
export async function updateDates(id: string) {
	const settings = () =>
		JSON.stringify(find(id)?.tiles.flatMap((tile) => tile.type === 'calendar' ? [tile.id, tile.heatmap, tile.calendars, tile.reserve] : []));
	const was = settings();
	const all = await dates(find(id)?.tiles ?? []);
	const page = find(id);
	if (!page || settings() !== was) return;
	const said = message({ dates: all });
	for (const reader of rooms.get(id)?.readers.values() ?? [])
		if (reader.owner || (!page.fixed && !page.off)) reader.write(said);
}

// The tiles that somebody else is busy with, and their colours.
const busy = (room: Room | undefined, but?: Reader) =>
	Object.fromEntries(
		[...(room?.readers.values() ?? [])].flatMap((reader) =>
			reader !== but && reader.busy ? [[reader.busy, reader.colour]] : []
		)
	);
function tellBusy(room: Room) {
	for (const reader of room.readers.values()) reader.send({ busy: busy(room, reader) });
}
// Somebody who's left a note open doesn't keep others out of it for long.
function setBusy(room: Room, reader: Reader, tile?: string) {
	clearTimeout(reader.lapse);
	if (tile) reader.lapse = setTimeout(() => setBusy(room, reader), 60_000);
	if (reader.busy === tile) return;
	reader.busy = tile;
	tellBusy(room);
}

type Sent = {
	who?: string;
	n?: number;
	busy?: string | null;
	// Tiles that are new, and what's changed about others.
	put?: Record<string, Record<string, unknown>>;
	gone?: string[];
};

// Makes a change, unless someone else is busy with that tile.
function make(id: string, owner: boolean, from: string, { who, n, busy: tile, put = {}, gone = [] }: Sent) {
	const room = rooms.get(id);
	const reader = room?.readers.get(String(who));
	const taken = busy(room, reader);
	const free = (id: string) => {
		if (taken[id]) throw new Error('Somebody else is changing that.');
	};
	try {
		if (!owner && often(from, 'changes', 1200)) throw new Error(wait);
		if (gone.length || Object.keys(put).length)
			edit(id, (page) => {
				for (const id of gone) {
					const tile = page.tiles.find((one) => one.id === id);
					if (!tile) continue;
					free(id);
					if (!owner && !tile.guest) throw new Error('Only the owner can take that away.');
					page.tiles = page.tiles.filter((one) => one !== tile);
					page.times = page.times?.filter((one) => one.tile !== id);
					page.votes = page.votes?.filter((one) => one.tile !== id);
				}
				for (const [id, words] of Object.entries(put)) {
					const at = page.tiles.findIndex((one) => one.id === id);
					const was = page.tiles[at];
					// Somebody took it away.
					if (!was && !words.type) continue;
					// It can still be moved out of the way.
					if (Object.keys(words).some((word) => !['x', 'y', 'w', 'h', 'phone'].includes(word))) free(id);
					const kept = was ? { type: was.type, guest: was.guest, id } : { guest: !owner, id: valid(id) };
					const tile = check({ ...was, ...words, ...kept }, page.tiles, owner);
					page.tiles.splice(was ? at : page.tiles.length, 1, tile);
					// What was chosen of an option goes with it.
					if (tile.type === 'poll')
						page.votes = page.votes?.flatMap((one) => (one.tile === id ? left([one], tile) : [one]));
				}
				if (page.tiles.length > 100 || JSON.stringify(page.tiles).length > 5e5) throw new Error('There’s no room for more.');
			});
		if (gone.length || Object.values(put).some((words) => 'picture' in words)) sweep();
		if (Object.values(put).some(({ type }) => type === 'calendar')) updateDates(id);
	} finally {
		// If it wasn't made, they're sent the page as it was.
		if (reader && n) reader.n = Number(n);
		const on = tile === undefined ? reader?.busy : tile;
		if (room && reader) setBusy(room, reader, find(id)?.tiles.find((one) => one.id === on)?.id);
		update(id);
	}
}

// The page, if whoever's asking can change it.
function open(event: RequestEvent) {
	const page = asked(event);
	return page.fixed && !event.locals.owner ? error(404, 'Not Found') : page;
}
export const GET = (event: RequestEvent) => listen(open(event).id, event.locals.owner);
export function POST(event: RequestEvent) {
	const { id } = open(event);
	if (long(event.request, 4e6)) return text('That’s too long.', { status: 413 });
	return tried(async () => make(id, event.locals.owner, event.getClientAddress(), await event.request.json()));
}
// A new picture or video, and the address it's then at.
export function PUT(event: RequestEvent) {
	open(event);
	return tried(async () => json(await add(event.request.body)));
}
