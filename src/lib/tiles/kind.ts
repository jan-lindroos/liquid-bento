import type { Shown, Tile } from '../types';
import type { icons } from '../ui/icons';

type Size = { w: number; h: number };

// What the server knows that cleaning a tile can take.
export type Site = {
	// Every tile there is, with those on the same page first.
	tiles: () => Tile[];
	// The addresses of what's been uploaded.
	uploads: () => string[];
};

// All there is to know about a kind of tile, but for how it's drawn, which Tile.svelte has. The
// type of what's in it is in types.ts.
export type Kind<T> = {
	// What it's called in the menu of new ones, and its icon there.
	name: string;
	icon: keyof typeof icons;
	// The fewest squares it can be either way.
	least: number;
	// How big a new one is, and on phones, if that isn't as big as the space it's put in. Or
	// only how tall.
	size?: Size;
	phone?: Size;
	tall?: number;
	// Whether it's changed by being written in, or by settings beside it. Those are the owner's,
	// so only they can add one.
	by?: 'writing' | 'settings';
	// What a new one has in it until the server's said.
	start?: Partial<Shown>;
	// What's in one that's been sent, or in a new one. Only what it can have is taken, as it goes on
	// to others, and it throws if something's wrong with that.
	clean: (sent: Record<string, unknown>, site: Site) => T;
	// What it's called where it's deleted.
	title: (tile: Shown) => string;
	// Whether nothing's been put in it yet. To those who can't, it isn't shown.
	blank?: (tile: T) => boolean;
};
