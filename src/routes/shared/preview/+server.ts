import { json, text } from '@sveltejs/kit';
import { often, wait } from '$lib/server/often';
import { seen } from '$lib/server/pages';
import { preview } from '$lib/server/previews';

// What a link on a page leads to, for the card that's beside it while it's pointed at.
export const GET = async (event) => {
	const page = seen(event);
	if (often(event.getClientAddress(), 'previews', 120)) return text(wait, { status: 429 });
	return json((await preview(page, event.url.searchParams.get('to') ?? '')) ?? {});
};
