import type { Spot } from '../types';

// How many squares wide a phone is.
export const narrow = 8;

export const clamp = (n: number, from: number, to: number) => Math.max(from, Math.min(n, to));

// Only where it is, of a tile that's more than that.
export const spotOf = ({ x, y, w, h }: Spot): Spot => ({ x, y, w, h });
export const sameSpot = (a: Spot, b: Spot) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

// The order they're read in.
export const reading = (a: Spot, b: Spot) => a.y * 100 + a.x - b.y * 100 - b.x;

export const overlap = (a: Spot, b: Spot) =>
	a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// How many columns and rows some tiles take up.
export const extent = (all: Spot[]) => ({
	columns: Math.max(0, ...all.map(({ x, w }) => x + w)),
	rows: Math.max(0, ...all.map(({ y, h }) => y + h))
});

// All the tiles once one of them is put somewhere. Any in its way go to the nearest space
// there is, sooner to the side than down.
export function arrange<T extends Spot & { id: string }>(tile: T, all: T[], columns: number): T[] {
	const placed = new Map([[tile.id, tile]]);
	const free = (spot: Spot) => ![...placed.values()].some((other) => overlap(spot, other));
	const rows = extent(all).rows + tile.h;
	// Those that can stay do, before the rest look for a space.
	const others = all.filter(({ id }) => id !== tile.id);
	for (const other of others) if (!overlap(other, tile)) placed.set(other.id, other);
	for (const other of others) {
		if (placed.has(other.id)) continue;
		let best = { ...other, y: rows };
		let least = Infinity;
		for (let y = 0; y <= rows; y++)
			for (let x = 0; x <= columns - other.w; x++) {
				const far = Math.abs(x - other.x) + 2 * Math.abs(y - other.y);
				if (far >= least) continue;
				const spot = { ...other, x, y };
				if (free(spot)) [best, least] = [spot, far];
			}
		placed.set(other.id, best);
	}
	// In the order they were in, so that none is taken off the page and put back.
	return [...new Set([...all.map(({ id }) => id), tile.id])].map((id) => placed.get(id)!);
}

// Where a new tile would go around a square, as big as there's room for up to a size. It
// follows the square a step at a time: from where it was it only goes as far as keeps the
// square off its edges, so that what's in its middle can be reached.
export function space(
	{ x: across, y: down }: { x: number; y: number },
	all: Spot[],
	columns: number,
	rows: number,
	size: { w: number; h: number },
	was?: Spot
) {
	const near = (at: number, from: number | undefined, length: number) =>
		from === undefined ? at - (length - 1) / 2 : clamp(from, at - length + 2, at - 1);
	let best: Spot | undefined;
	let most = 0;
	for (let w = 4; w <= size.w; w++)
		for (let h = 3; h <= size.h; h++)
			for (let x = Math.max(0, across - w + 1); x <= Math.min(across, columns - w); x++)
				for (let y = Math.max(0, down - h + 1); y <= Math.min(down, rows - h); y++) {
					const spot = { x, y, w, h };
					const off = Math.abs(x - near(across, was?.x, w)) + Math.abs(y - near(down, was?.y, h));
					const good = w * h - off / 100;
					if (good > most && !all.some((other) => overlap(spot, other)))
						[best, most] = [spot, good];
				}
	return best;
}
