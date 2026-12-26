import { find } from '$lib/server/pages';

// The site goes by the name of its main page.
export const load = () => ({ site: find('home')!.name });
