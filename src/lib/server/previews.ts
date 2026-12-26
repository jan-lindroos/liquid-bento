import { kept, plain, start, tags } from '$lib/server/sites';
import type { Page } from '$lib/server/store';

export type About = { title?: string; words?: string; image?: string };

// What a page that's linked to says it's about, to be seen before it's opened.
const about = kept(async (address): Promise<About | undefined> => {
	const { html, url } = (await start(address)) ?? {};
	if (!html) return;
	const all = tags(html, 'meta').map((field) => ({ name: (field('property') ?? field('name'))?.toLowerCase(), field }));
	const said = (...names: string[]) => {
		for (const name of names) {
			const words = all.find((one) => one.name === name)?.field('content')?.trim();
			if (words) return words;
		}
	};
	const [, after = ''] = html.split(/<title(?=[\s>])/i, 2);
	const title = plain(/^[^>]{0,200}>([^<]{0,500})/.exec(after)?.[1] ?? '').trim();
	const image = URL.parse(said('og:image', 'og:image:url', 'twitter:image') ?? '', url);
	return {
		title: (said('og:title', 'twitter:title') ?? title).slice(0, 200) || undefined,
		words: said('og:description', 'twitter:description', 'description')?.slice(0, 300),
		image: image?.protocol === 'https:' && image.href.length < 2000 && image.pathname !== '/' ? image.href : undefined
	};
});

// Only for a link that's on the page, or anyone could have this server ask for anything. Where
// calendars are from is a secret, so those aren't looked in.
export async function preview({ tiles }: Page, address: string) {
	const text = JSON.stringify(tiles.filter(({ type }) => type !== 'calendar'));
	const links = [...text.matchAll(/https:\/\/[^\s"<>\\]+/g)];
	// In a note an address can have what's after it on its end, such as a bracket.
	const there = links.some(([link]) => link.startsWith(address) && /^($|[)\].,;:!?'*_|])/.test(link.slice(address.length)));
	return there ? about(address) : undefined;
}
