import { clamp } from '../../page/grid';
import type { Row, Table } from '../../types';
import { id, line, list } from '../clean';
import type { Kind } from '../kind';

// What a column can be of.
export const types = { text: 'Text', date: 'Date', tick: 'To-do' } as const;

export const say = (cell?: string | true) => (cell === true ? 'Yes' : (cell ?? ''));

const start: Table = {
	name: 'New table',
	columns: [
		{ id: 'name', name: 'Name', type: 'text' },
		{ id: 'date', name: 'Date', type: 'date' },
		{ id: 'done', name: 'Done', type: 'tick' }
	],
	rows: []
};

export const table: Kind<Table> = {
	name: 'Table',
	icon: 'table',
	least: 3,
	by: 'writing',
	start,
	// A cell can have what doesn't suit its column, so that nothing's lost when that turns into
	// another type.
	clean({ name = start.name, columns = start.columns, rows = [] }) {
		const made: Table = {
			name: line(name),
			columns: list(columns, 20).map((column) => ({
				id: id(column.id),
				name: line(column.name),
				type: column.type === 'date' || column.type === 'tick' ? column.type : 'text',
				...(Number.isFinite(column.width) && { width: clamp(Math.round(column.width as number), 60, 1000) })
			})),
			rows: []
		};
		if (made.columns[0]?.type !== 'text') throw new Error('A table starts with a column of text.');
		made.rows = list(rows, 500).map((row): Row => ({
			id: id(row.id),
			cells: Object.fromEntries(
				made.columns.flatMap(({ id }): [string, string | true][] => {
					const cell = Object(row.cells)[id];
					return cell === true ? [[id, true]] : typeof cell === 'string' && cell ? [[id, line(cell)]] : [];
				})
			)
		}));
		if (JSON.stringify(made).length > 1e5) throw new Error('That’s too long.');
		return made;
	},
	title: ({ name }) => name!
};
