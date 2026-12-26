<script lang="ts">
	import { tick as settled } from 'svelte';
	import { isDay } from '../../days';
	import type { Note, Row, Shown, Table } from '../../types';
	import Days from '../../ui/Days.svelte';
	import Delete from '../../ui/Delete.svelte';
	import Icon from '../../ui/Icon.svelte';
	import { due, tick } from '../../ui/marks';
	import { newId } from '../clean';
	import NoteTile from '../note/Note.svelte';
	import { say, types } from './table';

	let {
		tile,
		fixed,
		writing,
		onwrite,
		onchange,
		onclose,
		onbusy
	}: {
		tile: Shown;
		fixed: boolean;
		// Whether its name and columns can be changed.
		writing: boolean;
		onwrite: () => void;
		onchange: (words: Partial<Table>) => void;
		onclose: () => void;
		// Whether a cell is being written in.
		onbusy: (on: boolean) => void;
	} = $props();
	const { name, columns, rows } = $derived(tile as Table);
	const first = $derived(columns[0].id);

	// It's a note with the table in place of its text, whose heading is the table's name.
	const notes = $derived([{ name: 'table', text: name.trim() && `# ${name}\n\n`, title: name || 'No name', html: '' }]);
	const write = ([{ text }]: Note[]) => onchange({ name: /^# (.*)/.exec(text)?.[1] ?? '' });

	const set = (id: string, column: string, cell: string | true) =>
		onchange({ rows: rows.map((row) => (row.id === id ? { ...row, cells: { ...row.cells, [column]: cell } } : row)) });
	let body = $state<HTMLElement>();
	async function add() {
		onchange({ rows: [...rows, { id: newId(), cells: {} }] });
		await settled();
		body!.querySelector<HTMLElement>('tr:last-child input')!.focus();
	}
	// Enter goes to the cell below, which at the end is a new one.
	function down({ key, currentTarget }: KeyboardEvent & { currentTarget: HTMLElement }) {
		if (key === 'Escape') currentTarget.blur();
		if (key !== 'Enter') return;
		const cell = currentTarget.closest('td')!;
		const below = cell.parentElement!.nextElementSibling?.children[cell.cellIndex];
		if (below) below.querySelector('input')!.focus();
		else add();
	}

	const alter = (id: string, words: Partial<Table['columns'][number]>) =>
		onchange({ columns: columns.map((column) => (column.id === id ? { ...column, ...words } : column)) });
	function widen() {
		let n = columns.length + 1;
		while (columns.some(({ id }) => id === `column-${n}`)) n++;
		onchange({ columns: [...columns, { id: `column-${n}`, name: 'New column', type: 'text' }] });
	}

	// Only for whoever sorts it. The order is as it was then, so that a row stays where it is
	// while it's written in. A third press puts it back.
	let sort = $state.raw<{ column: string; back: boolean; ids: string[] }>();
	function order(column: string) {
		if (sort?.column === column && sort.back) return (sort = undefined);
		const back = sort?.column === column;
		const of = (row: Row) => say(row.cells[column]);
		const all = rows.toSorted((a, b) => {
			// Blank ones are always last.
			if (!of(a) || !of(b)) return Number(!of(a)) - Number(!of(b));
			return of(a).localeCompare(of(b), 'en-GB', { numeric: true }) * (back ? -1 : 1);
		});
		sort = { column, back, ids: all.map(({ id }) => id) };
	}
	const shown = $derived.by(() => {
		if (!sort) return rows;
		const { ids } = sort;
		const place = ({ id }: Row) => (ids.includes(id) ? ids.indexOf(id) : ids.length);
		return rows.toSorted((a, b) => place(a) - place(b));
	});

	// The cell whose day is being chosen.
	let dating = $state('');
	const typed = ({ target }: FocusEvent) => (target as Element).matches('input:not([type=checkbox])');
</script>

{#snippet front()}
	<div
		class="table"
		onfocusin={(event) => typed(event) && onbusy(true)}
		onfocusout={() => dating || onbusy(false)}
		{@attach () => () => onbusy(false)}
	>
		<table>
			<thead>
				<tr>
					{#each columns as { id, name, type } (id)}
						{@const by = sort?.column === id ? sort : undefined}
						<th aria-sort={by ? (by.back ? 'descending' : 'ascending') : undefined}>
							{#if writing}
								<input
									aria-label="Name of the column"
									placeholder="No name"
									value={name}
									oninput={({ currentTarget }) => alter(id, { name: currentTarget.value })}
								/>
								{#if id !== first}
									<div class="column">
										<select
											aria-label="What’s in {name}"
											value={type}
											onchange={({ currentTarget }) => alter(id, { type: currentTarget.value as typeof type })}
										>
											{#each Object.entries(types) as [type, name]}<option value={type}>{name}</option>{/each}
										</select>
										<Delete
											what={name}
											ondelete={() => onchange({ columns: columns.filter((one) => one.id !== id) })}
										/>
									</div>
								{/if}
							{:else}
								<button class="sort" class:back={by?.back} title="Sort by {name}" onclick={() => order(id)}>
									{name || 'No name'}{#if by}<Icon name="left" />{/if}
								</button>
							{/if}
						</th>
					{/each}
					{#if !fixed}
						<th>
							{#if writing}
								<button class="bead" aria-label="Add a column" title="Add a column" onclick={widen}>
									<Icon name="add" />
								</button>
							{/if}
						</th>
					{/if}
				</tr>
			</thead>
			<tbody bind:this={body}>
				{#each shown as { id: row, cells } (row)}
					{@const title = say(cells[first]) || 'No name'}
					<tr>
						{#each columns as { id, name, type } (id)}
							{@const cell = cells[id]}
							<td class={type}>
								{#if type === 'tick'}
									<label>
										<input
											type="checkbox"
											aria-label="{name}, {title}"
											checked={cell === true}
											disabled={fixed}
											onchange={({ currentTarget }) => {
												currentTarget.parentElement!.classList.add('live');
												set(row, id, currentTarget.checked || '');
											}}
										/>
										{@html tick}
									</label>
								{:else if type === 'date'}
									{#if isDay(cell)}{@html due(cell)}{:else}<span>{say(cell)}</span>{/if}
									{#if !fixed}
										{@const at = `day-${tile.id}-${row}-${id}`}
										<button class="pick" popovertarget={at} aria-label="{name}, {title}"></button>
										<div
											class="day pop"
											popover
											id={at}
											ontoggle={({ newState }) => {
												dating = newState === 'open' ? at : dating === at ? '' : dating;
												onbusy(!!dating);
											}}
										>
											{#if dating === at}
												<Days
													from={isDay(cell) ? cell : ''}
													onchoose={(day) => {
														set(row, id, day);
														document.getElementById(at)?.hidePopover();
													}}
												/>
												{#if cell}
													<button
														class="none"
														onclick={() => {
															set(row, id, '');
															document.getElementById(at)?.hidePopover();
														}}>No date</button
													>
												{/if}
											{/if}
										</div>
									{/if}
								{:else if fixed}
									<span>{say(cell)}</span>
								{:else}
									<input
										aria-label={id === first ? name : `${name}, ${title}`}
										placeholder={id === first ? 'No name' : ''}
										value={say(cell)}
										oninput={({ currentTarget }) => set(row, id, currentTarget.value)}
										onkeydown={down}
									/>
								{/if}
							</td>
						{/each}
						{#if !fixed}
							<td class="end" class:writing>
								<Delete what={title} ondelete={() => onchange({ rows: rows.filter(({ id }) => id !== row) })} />
							</td>
						{/if}
					</tr>
				{/each}
			</tbody>
		</table>
		{#if !fixed}<button class="new" onclick={add}><Icon name="add" />New row</button>{/if}
	</div>
{/snippet}

<NoteTile id={tile.id} {notes} {fixed} {writing} {front} {onwrite} onchange={write} {onclose} />

<style>
	/* Its lines, to-dos and dates are as in a note. */
	.table {
		width: max-content;
		min-width: 100%;
		max-width: none;
	}
	.table table {
		display: table;
		width: 100%;
		max-width: none;
		margin: 0;
	}
	.table :is(th, td) {
		position: relative;
		height: 38px;
		box-sizing: border-box;
		padding: 3px 20px 3px 0;
	}
	.table tbody tr:last-child td {
		border-bottom: 1px solid var(--line);
	}
	.table th {
		vertical-align: top;
		padding-block: 6px;
	}
	input:not([type]) {
		field-sizing: content;
		min-width: 70px;
		max-width: 300px;
		margin-left: -6px;
		padding: 4px 6px;
		border-radius: 8px;
		text-overflow: ellipsis;
		transition: background 0.15s;
	}
	input:not([type]):focus {
		background: var(--fill);
	}
	td.text > span {
		display: block;
		min-width: max-content;
		max-width: 300px;
		white-space: normal;
	}
	td:first-child {
		font-weight: 500;
	}
	.sort {
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 26px;
		color: var(--grey);
		font-weight: 500;
	}
	.sort :global(.icon) {
		width: 12px;
		height: 12px;
		rotate: 90deg;
		transition: rotate 0.35s var(--spring);
	}
	.sort.back :global(.icon) {
		rotate: -90deg;
	}
	:is(.sort, .new):hover {
		color: var(--ink);
	}
	.column {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	select {
		margin-left: -4px;
		border: 0;
		background: none;
		color: var(--grey);
		font: inherit;
	}
	.table label {
		width: 20px;
		height: 20px;
		padding-left: 0;
	}
	/* What a day is chosen by is over its chip, and the month comes out from under it. */
	.pick {
		position: absolute;
		inset: 0;
		width: 100%;
		min-width: 70px;
	}
	.date {
		anchor-name: --day;
		anchor-scope: --day;
	}
	.date:has(.pick:focus-visible, :popover-open) {
		border-radius: 8px;
		background: var(--fill);
	}
	.day {
		position-anchor: --day;
		inset: calc(anchor(bottom) + 4px) auto auto calc(anchor(left) - 12px);
		width: 240px;
		opacity: 0;
		scale: 0.8;
		transform-origin: 40px 0;
		transition:
			scale 0.35s var(--spring),
			opacity 0.15s,
			display 0.2s allow-discrete,
			overlay 0.2s allow-discrete;
	}
	.day:popover-open {
		opacity: 1;
		scale: 1;

		@starting-style {
			opacity: 0;
			scale: 0.8;
		}
	}
	.none {
		width: 100%;
		min-height: 32px;
		margin-top: 4px;
		border-radius: 17px;
		background: var(--fill);
		color: var(--grey);
		font-size: 14px;
		font-weight: 500;
	}
	.none:hover {
		color: var(--ink);
	}
	/* When one's done its dates don't matter any more. */
	tr:has(:checked) :global(time) {
		background: var(--fill);
		color: var(--grey);
	}
	.table :is(th, td).end {
		width: 34px;
		padding: 0;
	}
	.end :global(.bead) {
		position: absolute;
		top: 6px;
		right: 0;
	}
	@media (hover: hover) {
		tr:not(:hover) .end:not(.writing, :has(:focus-visible)) :global(.bead) {
			opacity: 0;
		}
	}
	@media (hover: none) {
		.end:not(.writing) :global(.bead) {
			visibility: hidden;
		}
	}
	@media (pointer: coarse) {
		.table label {
			padding-block: 0;
		}
	}
</style>
