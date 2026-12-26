import type { Tweaks } from './tiles/media/dither';

// Where a tile is and how big, in squares of the grid.
export type Spot = { x: number; y: number; w: number; h: number };

export type Media = {
	// The address of a picture or video that was uploaded.
	picture?: string;
	// Where it leads.
	to?: string;
	// Whether it's drawn in dots.
	dots?: boolean;
	tweaks?: Tweaks;
};

// A file of a note, by the name that others link to it by.
export type File = { name: string; text: string };
// One that's been read. On the first of a tile, icons are the favicons of the sites that the
// tile links to, by host.
export type Note = File & { title: string; html: string; icons?: Record<string, string> };

// A table. What's in a row is by the ids of the columns, and only a to-do that's done is true.
// A column is as wide as what's in it until it's been given a width.
export type Row = { id: string; cells: Record<string, string | true> };
export type Table = {
	name: string;
	columns: { id: string; name: string; type: 'text' | 'date' | 'tick'; width?: number }[];
	rows: Row[];
};

// When somebody's free, by the day, as heat.ts has it. It's kept beside the tiles, so that
// nobody who's changing those is in its way.
export type Free = { id: string; name: string; days: Record<string, string> };
export type Times = Free & { tile: string };

// The days, from the first to the last, in which people say when they're free.
export type Range = { from: string; to: string };

// A poll, and who's chosen what of it by the ids of its options. That's kept beside the tiles
// too, as anyone can vote.
export type Poll = { question: string; options: { id: string; text: string }[]; many?: true };
export type Vote = { id: string; name: string; chosen: string[] };
export type Votes = Vote & { tile: string };

// A calendar that the owner's put together, from any number of others by their iCal addresses.
// Its logo is the favicon of a site. Others only ever get what it shows.
export type Collected = {
	id: string;
	name: string;
	colour: string;
	site?: string;
	from: string[];
	show: 'off' | 'busy' | 'details';
};

// What a calendar tile shows: the calendars put together for it and where time with their owner
// can be booked, or in place of those a heatmap of some days.
export type Settings = { heatmap?: Range; calendars: Collected[]; reserve?: string };

// What's in each kind of tile. All else there is to know about one is in tiles/.
export type Contents = {
	markdown: { files: File[] };
	table: Table;
	poll: Poll;
	calendar: Settings;
	media: Media;
};
export type Type = keyof Contents;

// A tile as it's kept. On phones it's in a place of its own, if it's been given one. A guest's
// was added by somebody other than the owner, and anyone can take it away again.
export type Tile = Spot & { id: string; guest?: true; phone?: Spot } & {
		[T in Type]: { type: T } & Contents[T];
	}[Type];
// A tile as it's shown.
export type Shown = Spot &
	Media &
	Partial<Table> &
	Partial<Poll> &
	{
		id: string;
		guest?: true;
		phone?: Spot;
		type: Type;
		notes?: Note[];
		icon?: string;
		heatmap?: Range;
		free?: Free[];
		votes?: Vote[];
	};

// A day is as in 2026-12-21, and start and end are times that day, as in 09:30. Only a
// calendar that shows details has titles and people.
export type Event = {
	calendar: string;
	day: string;
	start: string;
	end: string;
	title?: string;
	people?: string[];
};
// What calendars show, and the names of those that couldn't all be read.
export type Dates = {
	events: Event[];
	missing: string[];
	calendars: Record<string, { name: string; colour: string; logo?: string }>;
	reserve?: string;
};

// A page as it's sent, and what the owner manages it with.
export type View = {
	id: string;
	today: string;
	fixed: boolean;
	favicon?: string;
	dates: Record<string, Dates>;
	tiles: Shown[];
	manage?: {
		pages: { id: string; name: string; favicon?: string; off: boolean }[];
		address: string;
		settings: { name: string; favicon?: string; fixed: boolean; off: boolean };
	};
};
