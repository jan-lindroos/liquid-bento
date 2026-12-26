<script lang="ts">
	import { tick as settled } from 'svelte';
	import { isDay } from '../../days';
	import { clamp } from '../../page/grid';
	import { track } from '../../page/track';
	import type { Note, Row, Shown, Table } from '../../types';
	import Days from '../../ui/Days.svelte';
	import Delete from '../../ui/Delete.svelte';
	import Grip, { moved } from '../../ui/Grip.svelte';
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

	// Once one column's been given a width they all have one, so that only that one changes. What's
	// left of the tile is after the last. A date has to fit.
	let sizing = $state.raw<Record<string, number>>();
	const fit = ({ type }: Table['columns'][number], width = 140) => clamp(width, type === 'date' ? 120 : 60, 1000);
	const widths = $derived(
		sizing || columns.some(({ width }) => width)
			? columns.map((column) => fit(column, sizing?.[column.id] ?? column.width))
			: undefined
	);
	const whole = $derived(widths && widths.reduce((sum, width) => sum + width, fixed ? 0 : 34));
	function size(event: PointerEvent & { currentTarget: HTMLElement }, column: Table['columns'][number]) {
		if (event.button) return;
		// The tile isn't moved, and nothing's selected.
		event.stopPropagation();
		event.preventDefault();
		event.currentTarget.setPointerCapture(event.pointerId);
		const cells = [...event.currentTarget.closest('tr')!.children] as HTMLElement[];
		const was = Object.fromEntries(columns.map(({ id }, n) => [id, cells[n].offsetWidth]));
		onbusy(true);
		track(
			({ clientX }) => {
				const width = Math.round(was[column.id] + clientX - event.clientX);
				if (sizing || Math.abs(clientX - event.clientX) > 3) sizing = { ...was, [column.id]: fit(column, width) };
			},
			(stay) => {
				const to = sizing;
				sizing = undefined;
				if (to && stay) onchange({ columns: columns.map((one) => ({ ...one, width: to[one.id] ?? one.width })) });
				onbusy(false);
			}
		);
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
		const places = new Map(sort.ids.map((id, n) => [id, n]));
		const place = ({ id }: Row) => places.get(id) ?? places.size;
		return rows.toSorted((a, b) => place(a) - place(b));
	});

	// The cell whose day is being chosen.
	let dating = $state('');
	function choose(row: string, column: string, day: string) {
		set(row, column, day);
		document.getElementById(dating)?.hidePopover();
	}
	const typed = ({ target }: FocusEvent) => (target as Element).matches('input:not([type=checkbox])');
</script>

{#snippet front()}
	<div
		class="table"
		class:sized={widths}
		style:width={whole && `max(100%, ${whole}px)`}
		onfocusin={(event) => typed(event) && onbusy(true)}
		onfocusout={() => dating || onbusy(false)}
		{@attach () => () => onbusy(false)}
	>
		<table>
			<thead>
				<tr>
					{#each columns as column, n (column.id)}
						{@const { id, name, type } = column}
						{@const by = sort?.column === id ? sort : undefined}
						<th aria-sort={by ? (by.back ? 'descending' : 'ascending') : undefined} style:width={widths && `${widths[n]}px`}>
							{#if writing}
								<input
									aria-label="Name of the column"
									placeholder="No name"
									value={name}
									oninput={({ currentTarget }) => alter(id, { name: currentTarget.value })}
								/>
								{#if id !== first}
									<div class="column">
										<!-- The first is what a row's called by, so it stays. -->
										<Grip
											what={name || 'No name'}
											onmove={(to) => onchange({ columns: [columns[0], ...moved(columns.slice(1), id, to)] })}
										/>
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
									<span>{name || 'No name'}</span>{#if by}<Icon name="left" />{/if}
								</button>
							{/if}
							{#if !fixed}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<i class="side" class:held={sizing} title="Drag to resize" onpointerdown={(event) => size(event, column)}></i>
							{/if}
						</th>
					{/each}
					{#if !fixed || widths}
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
								<!-- While they're sorted the order isn't theirs. -->
								{#if id === first && !fixed && !sort}
									<div class="move" class:writing>
										<Grip what={title} onmove={(to) => onchange({ rows: moved(rows, row, to) })} {onbusy} />
									</div>
								{/if}
								{#if type === 'tick'}
									<label>
										<input
											class="ring"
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
													onchoose={(day) => choose(row, id, day)}
												/>
												{#if cell}
													<button class="none" onclick={() => choose(row, id, '')}>No date</button>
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
						{:else if widths}
							<td></td>
						{/if}
					</tr>
				{/each}
			</tbody>
		</table>
		{#if !fixed}<button class="new" onclick={add}><Icon name="add" />New row</button>{/if}
		{#if !fixed && sort}
			<button
				class="new"
				onclick={() => {
					onchange({ rows: shown });
					sort = undefined;
				}}><Icon name="tick" />Keep this order</button
			>
		{/if}
	</div>
{/snippet}

<NoteTile id={tile.id} {notes} {fixed} {writing} {front} {onwrite} onchange={write} {onclose} />

<style>
	/* Its lines, to-dos and dates are as in a note. */
	.table {
		--row: 34px;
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
		height: var(--row);
		box-sizing: border-box;
		padding: 2px 16px 2px 0;
	}
	.table tbody tr:last-child td {
		border-bottom: 1px solid var(--line);
	}
	.table th {
		height: auto;
		vertical-align: top;
		padding-block: 0 4px;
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
	/* Between two columns, in the space there. */
	.side {
		position: absolute;
		inset: 0 0 4px auto;
		width: 16px;
		cursor: col-resize;
		touch-action: none;
	}
	.side::after {
		content: '';
		position: absolute;
		/* As thick as what a tile's resized by. */
		inset: 4px 6px 4px 7px;
		border-radius: 2px;
		background: var(--mark);
		opacity: 0;
		transition: opacity 0.15s;
	}
	:is(.side:hover, .side.held)::after {
		opacity: 1;
	}
	.sized table {
		table-layout: fixed;
	}
	.sized input:not([type]) {
		width: calc(100% + 6px);
		min-width: 0;
		max-width: none;
	}
	.sized td.text > span {
		min-width: 0;
		max-width: none;
		overflow-wrap: anywhere;
	}
	.sized select {
		flex: 1;
		min-width: 0;
	}
	.sort {
		display: flex;
		align-items: center;
		gap: 4px;
		max-width: 100%;
		min-height: 26px;
		color: var(--grey);
		font-weight: 500;
	}
	.sort span {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.sort :global(.icon) {
		flex: none;
		width: 12px;
		height: 12px;
		rotate: 90deg;
		transition: rotate 0.35s var(--spring);
	}
	.sort.back :global(.icon) {
		rotate: -90deg;
	}
	.new {
		min-height: var(--row);
	}
	:is(.sort, .new):hover {
		color: var(--ink);
	}
	.column {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.column :global(.grip) {
		flex: none;
		width: 16px;
		height: 26px;
		margin-left: -4px;
	}
	select {
		margin-left: -4px;
		border: 0;
		background: none;
		color: var(--grey);
		font: inherit;
	}
	.table label {
		--space: 0px;
		width: 20px;
		height: 20px;
		line-height: 20px;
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
		font: 500 var(--small);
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
		top: calc((var(--row) - 26px) / 2);
		right: 0;
	}
	/* Beside the row, in the space at the tile's side. */
	.move {
		position: absolute;
		top: 0;
		left: -23px;
	}
	.move :global(.grip) {
		width: 20px;
		height: var(--row);
	}
	@media (hover: hover) {
		tr:not(:hover) .move:not(.writing, :has(:focus-visible)) {
			opacity: 0;
		}
		tr:not(:hover) .end:not(.writing, :has(:focus-visible)) :global(.bead) {
			opacity: 0;
		}
	}
	@media (hover: none) {
		/* Nothing's pointed at there, so it's always seen. */
		.side::after {
			background: var(--line);
			opacity: 1;
		}
		.table {
			--row: 38px;
		}
		.move:not(.writing),
		.end:not(.writing) :global(.bead) {
			visibility: hidden;
		}
		.table .end:not(.writing) {
			width: 0;
		}
	}
</style>
