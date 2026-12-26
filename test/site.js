// A site on an empty folder of its own, and a way to ask it things as the server would.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';
import { parse } from 'yaml';

const folder = mkdtempSync(join(tmpdir(), 'liquid-bento-'));
after(() => rmSync(folder, { recursive: true }));
process.env.DATA_DIR = folder;
process.env.ORIGIN = 'https://example.org';
process.env.ALIASES = 'old.example';

const { handle } = await import('../src/hooks.server.ts');
const { link } = await import('../src/lib/server/admin.ts');
const { change } = await import('../src/lib/server/store.ts');
const routes = {
	'/': (await import('../src/routes/+page.server.ts')).actions,
	'/admin': await import('../src/routes/admin/+server.ts'),
	'/shared': { GET: (await import('../src/routes/shared/+page.server.ts')).load },
	'/shared/calendar': await import('../src/routes/shared/calendar/+server.ts'),
	'/shared/live': await import('../src/routes/shared/live/+server.ts'),
	'/shared/order': await import('../src/routes/shared/order/+server.ts'),
	'/shared/preview': await import('../src/routes/shared/preview/+server.ts'),
	'/shared/settings': await import('../src/routes/shared/settings/+server.ts'),
	'/shared/times': await import('../src/routes/shared/times/+server.ts'),
	'/shared/votes': await import('../src/routes/shared/votes/+server.ts')
};

export { change };
export const ownersLink = link();
export const kept = () => readFileSync(join(folder, 'site.yaml'), 'utf8');
export const page = (id) => parse(kept()).pages.find((page) => page.id === id);

// Cookies are kept by whoever's asking.
export const somebody = () => ({ cookies: new Map() });
export async function ask(who, method, path, { body, origin = process.env.ORIGIN, host = 'example.org', from = '1.1.1.1' } = {}) {
	const url = new URL(path, process.env.ORIGIN);
	const sent = body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body);
	const headers = { host, ...(origin && { origin }), ...(sent && { 'content-length': String(sent.length) }) };
	const request = new Request(url, { method, headers, body: sent });
	const event = {
		url,
		request: { method, body: request.body, json: () => request.json(), headers: new Map(Object.entries(headers)) },
		route: { id: url.pathname },
		locals: {},
		cookies: { get: (name) => who.cookies.get(name), set: (name, value) => who.cookies.set(name, value) },
		setHeaders() {},
		getClientAddress: () => from
	};
	// An action of a page is asked for as in ?/make.
	const does = url.search.startsWith('?/') ? url.search.slice(2) : method;
	try {
		const answer = await handle({ event, resolve: (event) => routes[url.pathname][does](event) });
		if (!(answer instanceof Response)) return { status: 200, data: answer };
		if (answer.headers.get('content-type') === 'text/event-stream') return { status: 200, stream: answer.body.getReader() };
		return { status: answer.status, text: await answer.text() };
	} catch (thrown) {
		if (!thrown.status) throw thrown;
		return { status: thrown.status, to: thrown.location };
	}
}
