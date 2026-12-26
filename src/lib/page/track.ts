// Follows a pointer from where it's pressed until it's let go, or given up. Gives a way to
// give it up.
export function track(move: (event: PointerEvent) => void, end: (stay: boolean) => void) {
	const stop = new AbortController();
	const on = { signal: stop.signal };
	const finish = (stay: boolean) => {
		stop.abort();
		end(stay);
	};
	addEventListener('pointermove', move, on);
	addEventListener('pointerup', () => finish(true), on);
	addEventListener('pointercancel', () => finish(false), on);
	addEventListener('keydown', ({ key }) => key === 'Escape' && finish(false), on);
	return { signal: stop.signal, give: () => finish(false) };
}
