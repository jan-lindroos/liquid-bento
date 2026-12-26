import { ReadableStream } from 'node:stream/web';
import { error } from '@sveltejs/kit';
import { picture } from '$lib/server/pictures';

// Those that were uploaded.
export function GET({ params, request }) {
	const found = picture(params.name, request.headers.get('range'));
	if (!found) error(404, 'Not Found');
	const { type, size, some, start, end, bytes } = found;
	if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
	return new Response(ReadableStream.from(bytes()) as unknown as BodyInit, {
		status: some ? 206 : 200,
		headers: {
			'content-type': type,
			'content-length': String(end - start + 1),
			'accept-ranges': 'bytes',
			...(some && { 'content-range': `bytes ${start}-${end}/${size}` }),
			'content-security-policy': "default-src 'none'",
			'x-robots-tag': 'noindex',
			// Another one has another name.
			'cache-control': 'private, max-age=31536000, immutable'
		}
	});
}
