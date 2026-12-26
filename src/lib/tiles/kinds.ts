import type { Contents, Type } from '../types';
import { calendar } from './calendar/calendar';
import type { Kind } from './kind';
import { media } from './media/media';
import { note } from './note/note';
import { poll } from './poll/poll';
import { table } from './table/table';

// Every kind of tile, in the order they're offered in.
export const kinds: { [T in Type]: Kind<Contents[T]> } = {
	markdown: note,
	table,
	poll,
	calendar,
	media
};
export const types = Object.keys(kinds) as Type[];
