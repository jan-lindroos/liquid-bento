import { upload } from '../send';
import type { Dates, Shown } from '../types';

// A page that several people can change at once. What's changed here goes to the server a
// moment later, and what anyone has changed comes back from it.
type Words = Record<string, unknown>;
type Queue = { put: Record<string, Words>; gone: string[]; busy?: string | null };

export function join(
	address: string,
	hear: {
		tiles: (tiles: Shown[]) => void;
		dates: (dates: Record<string, Dates>) => void;
		// By id, the tiles that others are busy with, and a colour for each of them.
		busy: (busy: Record<string, string>) => void;
		problem: (text: string) => void;
	}
) {
	let queue: Queue = { put: {}, gone: [] };
	let waiting = false;
	let sending = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let who = '';
	let busy: string | undefined;
	// How many changes were made here. A page that comes from before the last of them is out
	// of date, and another is on its way.
	let made = 0;

	async function flush() {
		clearTimeout(timer);
		timer = undefined;
		if (!waiting || sending) return;
		const now = queue;
		[queue, waiting, sending] = [{ put: {}, gone: [] }, false, true];
		const body = JSON.stringify({ who, n: made, ...now });
		try {
			const answer = await fetch(address, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body,
				// So that it's sent even if the page is closed, unless it's too big for that.
				keepalive: body.length < 6e4
			});
			hear.problem(answer.ok ? '' : `Not saved. ${await answer.text()}`);
		} catch {
			// There's no connection, so it's kept for when there is.
			for (const [id, words] of Object.entries(now.put))
				if (!queue.gone.includes(id)) queue.put[id] = { ...words, ...queue.put[id] };
			queue = { ...now, ...queue, gone: [...now.gone, ...queue.gone] };
			waiting = true;
			hear.problem('Not saved yet. There’s no connection.');
			timer ??= setTimeout(flush, 3000);
		}
		sending = false;
		if (waiting) timer ??= setTimeout(flush, 0);
	}
	function soon(wait = 0) {
		made++;
		waiting = true;
		timer ??= setTimeout(flush, wait);
	}

	let source: EventSource;
	let again: ReturnType<typeof setTimeout> | undefined;
	function open() {
		source = new EventSource(address);
		source.onmessage = ({ data }) => {
			const said = JSON.parse(data);
			if (said.who) {
				who = said.who;
				made = waiting || sending ? 1 : 0;
			}
			if (said.busy) hear.busy(said.busy);
			if (said.dates) hear.dates(said.dates);
			if (said.tiles && said.n === made) hear.tiles(said.tiles);
			if (said.over) location.reload();
		};
		// It tries again by itself, unless the server said no.
		source.onerror = () => {
			hear.busy({});
			if (source.readyState === EventSource.CLOSED) again = setTimeout(open, 3000);
		};
	}
	open();
	addEventListener('pagehide', flush);

	return {
		// What a tile has that's new. Nothing in place of a word takes it away.
		put(id: string, words: Words, wait?: number) {
			const all = Object.entries(words).map(([word, value]) => [word, value ?? null]);
			queue.put[id] = { ...queue.put[id], ...Object.fromEntries(all) };
			soon(wait);
		},
		gone(id: string) {
			delete queue.put[id];
			queue.gone.push(id);
			soon();
		},
		// The tile that's being moved or written in here, if there is one.
		busy(tile?: string) {
			if (tile === busy) return;
			busy = tile;
			queue.busy = tile ?? null;
			soon();
		},
		upload: (file: File) => upload(address, file),
		leave() {
			flush();
			clearTimeout(again);
			removeEventListener('pagehide', flush);
			source.close();
		}
	};
}
