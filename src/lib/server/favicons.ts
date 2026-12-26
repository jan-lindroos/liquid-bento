import { kept, start, tags } from '$lib/server/sites';

// The favicon of each site that the pages link to, by its host. Without one here the browser
// tries the usual address, /favicon.ico.
const favicon = kept(async (host) => {
	const { html, url } = (await start(`https://${host}/`)) ?? {};
	for (const field of tags(html ?? '', 'link')) {
		const href = field('href');
		// Some are in the page itself, and those are sent along with every link to it.
		if (!href || href.length > 2e4 || !/(^|\s)icon(\s|$)/i.test(field('rel') ?? '')) continue;
		// The pages here are only light.
		if (/dark/.test(field('media') ?? '')) continue;
		const icon = URL.parse(href, url!);
		if (icon?.protocol === 'https:' || /^data:image\//i.test(href)) return icon!.href;
	}
});

// Those for the links in some text, by host. A page doesn't wait long for them, and one
// that's slow is there the next time. Without look it's only those known already.
export async function favicons(text: string, look = true): Promise<Record<string, string>> {
	const links = text.matchAll(/https:\/\/([\w-]+(?:\.[\w-]+)+)/gi);
	const hosts = new Set([...links].map(([, host]) => host.toLowerCase()));
	const late = new Promise<undefined>((done) => setTimeout(done, look ? 1500 : 0));
	const found = await Promise.all(
		[...hosts].map(async (host) => {
			const icon = await Promise.race([favicon(host, look), late]);
			return icon ? [[host, icon]] : [];
		})
	);
	return Object.fromEntries(found.flat());
}
