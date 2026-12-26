import { redirect } from '@sveltejs/kit';
import { enter } from '$lib/server/admin';

// Where the owner's magic link leads, and from there on to the main page.
export function GET({ url, cookies }) {
	enter(url, cookies);
	return redirect(303, '/');
}
