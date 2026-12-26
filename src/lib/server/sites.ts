import { lookup } from 'node:dns/promises';
import { BlockList } from 'node:net';

// What the sites that pages link to say of themselves, at the start of their HTML. A reader's
// browser can't look that up, so it's done here.

// Others can write links too, so nothing's asked of an address that isn't public.
const inside = new BlockList();
for (const [net, prefix] of [
	['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
	['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]
] as const)
	inside.addSubnet(net, prefix, 'ipv4');
const outside = new BlockList();
outside.addSubnet('2000::', 3, 'ipv6');
async function isPublic(host: string) {
	const all = await lookup(host, { all: true });
	return all.every(({ address, family }) =>
		family === 4 ? !inside.check(address, 'ipv4') : outside.check(address, 'ipv6')
	);
}

// The start of the page at an address, and where that led to.
export async function start(address: string) {
	const signal = AbortSignal.timeout(5000);
	const headers = { accept: 'text/html', 'user-agent': 'Mozilla/5.0 (compatible; favicon)' };
	let url = URL.parse(address);
	let response: Response | undefined;
	for (let n = 0; n < 5; n++) {
		if (url?.protocol !== 'https:' || !(await isPublic(url.hostname))) return;
		response = await fetch(url, { signal, headers, redirect: 'manual' });
		const to = response.headers.get('location');
		if (response.status < 300 || response.status > 399 || !to) break;
		url = URL.parse(to, url);
	}
	if (!response?.ok || !response.body || !/html/.test(response.headers.get('content-type') ?? '')) return;
	// It's near the start, so a long page isn't read to its end.
	let html = '';
	const decoder = new TextDecoder();
	for await (const piece of response.body) {
		html += decoder.decode(piece, { stream: true });
		if (/<\/head>/i.test(html) || html.length > 3e5) break;
	}
	return { html, url: url! };
}

const signs: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const plain = (text: string) =>
	text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (all, ten, sixteen, name) => {
		const code = ten ? Number(ten) : sixteen ? parseInt(sixteen, 16) : 0;
		return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : (signs[name] ?? all);
	});

// All the tags of a kind, each as what reads its fields. They're looked for only as far as the
// next, or a page could be made that takes minutes.
export const tags = (html: string, kind: 'link' | 'meta') =>
	html.split(new RegExp(`<${kind}(?=\\s)`, 'i')).slice(1).map((part) => {
		const tag = /^(?:"[^"]*"|'[^']*'|[^>"'])*>/.exec(part)?.[0] ?? '';
		return (name: string) => {
			const [, double, single, bare] =
				new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag) ?? [];
			const found = double ?? single ?? bare;
			return found && plain(found);
		};
	});

// Keeps what's found for a day. Nothing more is looked for while there's a lot to find, and it's
// there the next time.
export function kept<T>(find: (what: string) => Promise<T | undefined>) {
	const known = new Map<string, { at: number; found: Promise<T | undefined> }>();
	let looking = 0;
	return (what: string, look = true) => {
		const last = known.get(what);
		if (last && (!look || Date.now() - last.at < 864e5)) return last.found;
		if (!look || looking >= 20) return;
		if (known.size > 2000) known.clear();
		looking++;
		const found = find(what)
			.catch(() => undefined)
			.finally(() => looking--);
		known.set(what, { at: Date.now(), found });
		return found;
	};
}
