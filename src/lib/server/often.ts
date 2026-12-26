// Whether an address has sent more of something than it can in this minute, for what anyone can
// send. A room full of people may share one.
let minute = 0;
const sent = new Map<string, number>();
export function often(address: string, what: string, most: number) {
	const now = Math.floor(Date.now() / 60_000);
	if (now !== minute) sent.clear();
	minute = now;
	const key = `${what} ${address}`;
	sent.set(key, (sent.get(key) ?? 0) + 1);
	return sent.get(key)! > most;
}
export const wait = 'That’s a lot at once. Try again in a minute.';
