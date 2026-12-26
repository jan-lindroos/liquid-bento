import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { folder, read } from '$lib/server/store';

// Pictures and videos that were uploaded, beside the store. Each has a long random name, and
// is served at /pictures/<name>.
const path = (name = '') => join(folder(), 'pictures', name);
const types: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	webp: 'image/webp',
	mp4: 'video/mp4',
	webm: 'video/webm'
};
const MB = 1024 ** 2;

// What a file is by its first bytes, whatever it says it is.
function kind(bytes: Buffer) {
	const start = bytes.toString('latin1', 0, 64);
	if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
	if (start.startsWith('\xff\xd8\xff')) return 'jpg';
	if (/^RIFF[^]{4}WEBP/.test(start)) return 'webp';
	if (/^\0[^]{3}ftyp(iso\w|mp4\d|avc1|M4V |MSNV|dash)/.test(start)) return 'mp4';
	if (/^\x1aE\xdf\xa3[^]*webm/.test(start)) return 'webm';
}

function all() {
	try {
		return fs.readdirSync(path());
	} catch {
		return [];
	}
}
// The addresses of all of them.
export const uploads = () => all().flatMap((name) => (name.endsWith('.part') ? [] : `/pictures/${name}`));

// Keeps an upload and gives its address. It's written as it arrives, as there isn't the memory
// for many whole ones, and has its name once all of it is there.
let arriving = 0;
export async function add(body: ReadableStream<Uint8Array> | null) {
	if (arriving > 3) throw new Error('Others are uploading. Try again soon.');
	sweep();
	const name = randomBytes(16).toString('hex');
	const part = path(`${name}.part`);
	fs.mkdirSync(path(), { recursive: true });
	const file = fs.openSync(part, 'wx', 0o600);
	arriving++;
	try {
		let start = Buffer.alloc(0);
		let size = 0;
		for await (const piece of (body ?? []) as AsyncIterable<Uint8Array>) {
			if (start.length < 64) start = Buffer.concat([start, piece.subarray(0, 64)]);
			size += piece.length;
			if (size > 50 * MB) throw new Error('A video can be up to 50 MB.');
			fs.writeSync(file, piece);
		}
		const end = kind(start);
		if (!end) throw new Error('It has to be a PNG, JPEG or WebP, or an MP4 or WebM video.');
		if (types[end].startsWith('image') && size > 8 * MB) throw new Error('A picture can be up to 8 MB.');
		const used = all().reduce((sum, name) => sum + fs.statSync(path(name)).size, 0);
		if (used > 300 * MB) throw new Error('There’s no room for more.');
		fs.fsyncSync(file);
		fs.renameSync(part, path(`${name}.${end}`));
		return `/pictures/${name}.${end}`;
	} finally {
		arriving--;
		fs.closeSync(file);
		fs.rmSync(part, { force: true });
	}
}

// One of them, or only the bytes that are asked for, as Safari does with a video.
export function picture(name: string, range: string | null) {
	if (!uploads().includes(`/pictures/${name}`)) return;
	const { size } = fs.statSync(path(name));
	const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? '') ?? [];
	const some = !!(from || to);
	const start = from ? Number(from) : some ? Math.max(0, size - Number(to)) : 0;
	const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
	// Only opened once it's read.
	async function* bytes() {
		yield* fs.createReadStream(path(name), { start, end });
	}
	return { type: types[name.split('.')[1]], size, some, start, end, bytes };
}

// Takes out those that are on no page any more. A new one is given an hour to get onto one.
export function sweep() {
	const used = JSON.stringify(read().pages);
	for (const name of all())
		if (!used.includes(name) && Date.now() - fs.statSync(path(name)).mtimeMs > 36e5) fs.rmSync(path(name));
}
