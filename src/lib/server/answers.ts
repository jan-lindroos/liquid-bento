import { text } from '@sveltejs/kit';

// Whether more is being sent than there's room for, or it isn't said how much.
export const long = ({ headers }: Request, most: number) => !(Number(headers.get('content-length') ?? NaN) < most);

// What comes of a change: an answer, or nothing, or if it couldn't be made why.
export async function tried(change: () => unknown) {
	try {
		const answer = await change();
		return answer instanceof Response ? answer : new Response(null, { status: 204 });
	} catch (problem) {
		return text((problem as Error).message, { status: 400 });
	}
}
