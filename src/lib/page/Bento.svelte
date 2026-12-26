<script lang="ts">
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { cubicIn } from 'svelte/easing';
	import { newId } from '../tiles/clean';
	import { kinds, types } from '../tiles/kinds';
	import Tile from '../tiles/Tile.svelte';
	import type { Dates, Shown, Spot, Type } from '../types';
	import Choice from '../ui/Choice.svelte';
	import Icon from '../ui/Icon.svelte';
	import { lasting } from '../ui/motion';
	import { arrange, clamp, extent, narrow, reading, sameSpot, space, spotOf } from './grid';
	import { join } from './live';
	import Preview from './Preview.svelte';
	import { track } from './track';

	// Tiles on a grid. Everyone who has the page open can change it, and sees what the
	// others do, unless it's fixed. Only an owner can delete any tile there is.
	let {
		id: page,
		tiles = $bindable(),
		today,
		dates,
		fixed = false,
		owner = false,
		phone = false,
		settings,
		problem = $bindable('')
	}: {
		// The page's own id.
		id: string;
		tiles: Shown[];
		today: string;
		// What each calendar shows, by its tile's id.
		dates: Record<string, Dates>;
		fixed?: boolean;
		owner?: boolean;
		// Whether it's how the page is on phones that's arranged, in a column as wide as one.
		phone?: boolean;
		// What a calendar shows is set beside it. Without this it can't be, and none can be added.
		settings?: Snippet<[id: string]>;
		// What went wrong, if a change couldn't be made.
		problem?: string;
	} = $props();

	// The grid is of squares, as big as they can be with twenty-four columns and twelve rows
	// still in the window. The styles work it out in the same way.
	function measure() {
		const gap = phone ? 16 : 20;
		const cell = phone ? (390 - gap) / narrow : Math.min((innerWidth - gap) / 24, (innerHeight - gap) / 12);
		const { columns, rows } = extent(spots());
		const fit = (size: number) => Math.floor((size - gap) / cell + 0.01);
		return {
			gap,
			cell,
			columns: phone ? narrow : Math.max(columns, fit(innerWidth)),
			// On a phone there's always room for one more under the rest.
			rows: phone ? Math.max(rows + 6, fit(innerHeight - 84)) : Math.max(rows, fit(innerHeight))
		};
	}

	// The tiles by their places in the layout that's being arranged, and there only those that
	// have one. Until a page has been arranged for phones, it's one tile under another on them,
	// each as tall as what's in it.
	const placed = $derived(tiles.flatMap((tile) => (tile.phone ? [{ ...tile, ...tile.phone }] : [])));
	const laid = $derived(phone ? placed : tiles);
	// And with the places that the others are about to have.
	function spots() {
		if (!phone) return tiles;
		let y = extent(placed).rows;
		const others = tiles.filter((tile) => !tile.phone).sort(reading);
		return placed.concat(
			others.map((tile) => {
				const { offsetHeight = 0 } = main.querySelector<HTMLElement>(`[data-id="${tile.id}"]`) ?? {};
				const h = clamp(Math.ceil((offsetHeight + 22) / 48.5 - 0.01), kinds[tile.type].least, 60);
				y += h;
				return { ...tile, x: 0, y: y - h, w: narrow, h };
			})
		);
	}
	const small = () => matchMedia('(max-width: 860px)').matches;

	// The tiles that others are busy with, each in their colour. Those can't be changed here
	// until they're done.
	let lit = $state.raw<Record<string, string>>({});
	let live = $state.raw<ReturnType<typeof join>>();
	onMount(() => {
		if (fixed) return;
		live = join(`/shared/live?magic=${page}`, {
			tiles: (all) => (tiles = all),
			dates: (all) => (dates = all),
			busy: (all) => (lit = all),
			problem: (text) => (problem = text)
		});
		return () => live!.leave();
	});

	// The tile that's open, to be written in or with its settings.
	let open = $state<string>();
	// The one that's being moved or resized, the style that keeps it under the pointer, and
	// where all of them would be if it were let go now.
	let drag = $state.raw<{ id: string; edge?: string; style: string; to: Shown[] }>();
	// A table can also be written in without being open.
	let typing = $state<string>();
	const busy = $derived(drag?.id ?? open ?? typing);
	$effect(() => live?.busy(busy));

	// For reading, a page starts at its first tile, so that they're in the middle together.
	const least = (side: 'x' | 'y') => (fixed ? Math.min(...tiles.map((tile) => tile[side])) : 0);
	const now = $derived.by(() => {
		if (drag) return drag.to;
		if (phone) return laid;
		const [left, top] = [least('x'), least('y')];
		return tiles.map((tile) => ({ ...tile, x: tile.x - left, y: tile.y - top }));
	});
	const size = $derived(extent(now));
	const tall = $derived(extent(phone ? now : placed).rows);
	// Nor does a phone show the rows left empty at the top, except while it's arranged.
	const above = $derived(phone || !tall ? 0 : Math.min(...placed.map(({ y }) => y)));

	// Puts the tiles where they are in another list of them.
	function move(to: Shown[]) {
		if (phone) return movePhone(to);
		for (const tile of to) {
			const was = tiles.find(({ id }) => id === tile.id);
			if (!was || !sameSpot(was, tile)) live?.put(tile.id, { ...(!was && { type: tile.type }), ...spotOf(tile) });
		}
		tiles = to;
	}
	// On a phone only that place changes. One that's new goes under the rest everywhere else.
	function movePhone(to: Shown[]) {
		let all = tiles;
		for (const tile of to) {
			const { id, type } = tile;
			const phone = spotOf(tile);
			const was = all.find((one) => one.id === id);
			if (was?.phone && sameSpot(was.phone, phone)) continue;
			const under = { x: 0, y: extent(all).rows, w: 8, h: 6, ...kinds[type].size };
			live?.put(id, { ...(!was && { type, ...under }), phone });
			all = was ? all.map((one) => (one === was ? { ...was, phone } : one)) : [...all, { ...tile, ...under, phone }];
		}
		tiles = all;
	}
	// What can be written waits a little, to be sent together.
	const written = ['notes', 'question', 'options', 'columns', 'rows', 'tweaks'];
	function change(id: string, words: Partial<Shown>) {
		const { notes, ...rest } = words;
		const files = notes?.map(({ name, text }) => ({ name, text }));
		live?.put(id, files ? { files } : rest, Object.keys(words).some((word) => written.includes(word)) ? 200 : 0);
		show(id, words);
	}
	const show = (id: string, words: Partial<Shown>) =>
		(tiles = tiles.map((tile) => (tile.id === id ? { ...tile, ...words } : tile)));
	function remove(id: string) {
		if (open === id) open = undefined;
		live?.gone(id);
		tiles = tiles.filter((tile) => tile.id !== id);
	}

	// What a guest can add has no settings.
	const all = $derived(types.filter((type) => kinds[type].by !== 'settings' || settings));

	// The empty space that's pointed at, where a tile can be added. A finger's first tap
	// shows it.
	let empty = $state.raw<Spot>();
	const room = $derived({ w: phone ? narrow : 6, h: 4 });
	function look({ target, buttons, clientX, clientY }: MouseEvent) {
		if (fixed || buttons || small()) return;
		if ((target as Element).closest('.tile')) return (empty = undefined);
		const { gap, cell, columns, rows } = measure();
		const { left, top } = main.getBoundingClientRect();
		const here = {
			x: clamp(Math.floor((clientX - left - gap / 2) / cell), 0, columns - 1),
			y: clamp(Math.floor((clientY - top - gap / 2) / cell), 0, rows - 1)
		};
		const to = space(here, spots(), columns, rows, room, empty);
		if (!to || !empty || !sameSpot(to, empty)) empty = to;
	}
	// It goes where it was asked for, and one that needs more room moves what's in its way.
	async function add(type: Type) {
		const { columns } = measure();
		const { size, phone: narrower, tall, start, by } = kinds[type];
		const spot = { ...empty!, ...(phone ? narrower : size), ...(tall && { h: tall }) };
		const id = newId();
		const guest = owner ? undefined : (true as const);
		const tile: Shown = { ...spot, x: clamp(spot.x, 0, columns - spot.w), id, type, guest, ...start };
		move(arrange(tile, spots(), columns));
		empty = undefined;
		if (by === 'settings') fresh = id;
		await tick();
		if (by === 'writing') open = id;
		// Where a picture or video is chosen for it.
		document.getElementById(`file-${id}`)?.focus({ preventScroll: true });
	}
	// A calendar that's been added, whose settings open once there's something to set.
	let fresh = $state('');
	$effect(() => {
		if (!dates[fresh]) return;
		document.getElementById(`settings-${fresh}`)?.showPopover();
		fresh = '';
	});
	// For the keyboard, the first space there is, or else one under all of the tiles.
	async function offer() {
		const { columns, rows } = measure();
		empty = { x: 0, y: rows, ...room };
		search: for (let y = 0; y < rows; y++)
			for (let x = 0; x < columns; x++) {
				const found = space({ x, y }, spots(), columns, rows, room);
				if (!found) continue;
				empty = found;
				break search;
			}
		await tick();
		main.querySelector<HTMLElement>('.empty button')!.focus();
	}

	let main: HTMLElement;
	// Whether the last press moved a tile. If so, letting go isn't a click.
	let dragged = false;
	// How far down the page has to reach so that nothing moves as a tile is let go.
	let floor = $state(0);

	// A tile is moved by any part of it that isn't a button, links too, and resized by its
	// right and bottom edges and the corner between. Not by touch, which is for scrolling.
	function grab(event: PointerEvent, tile: Shown) {
		const target = event.target as HTMLElement;
		if (event.button || event.pointerType === 'touch' || fixed || lit[tile.id] || small()) return;
		if (target.closest('.tools, .tweaks, button, input, textarea, select, [popover]')) return;
		const { id } = tile;
		let was: Spot = tile;
		const { edge } = target.dataset;
		const { gap, cell, columns } = measure();
		const { least } = kinds[tile.type];
		const from = { x: event.pageX, y: event.pageY };
		let last = event;
		let scrolling: ReturnType<typeof setInterval> | undefined;

		function follow() {
			const { x, y, w, h } = was;
			const [dx, dy] = [last.clientX + scrollX - from.x, last.clientY + scrollY - from.y];
			const [across, down] = [Math.round(dx / cell), Math.round(dy / cell)];
			let to: Spot;
			let style = `transform: translate(${dx}px, ${dy}px)`;
			if (edge) {
				const [wide, tall] = [edge === 'bottom' ? 0 : 1, edge === 'right' ? 0 : 1];
				const most = Math.max(least, columns - x);
				to = { x, y, w: clamp(w + wide * across, least, most), h: clamp(h + tall * down, least, 60) };
				const width = clamp(w * cell + wide * dx, least * cell, most * cell);
				const height = clamp(h * cell + tall * dy, least * cell, 60 * cell);
				style = `width: ${width - gap}px; height: ${height - gap}px`;
			} else to = { x: clamp(x + across, 0, columns - w), y: clamp(y + down, 0, 120), w, h };
			const before = drag?.to.find((one) => one.id === id);
			const all = before && sameSpot(before, to) ? drag!.to : arrange({ ...tile, ...to }, laid, columns);
			drag = { id, edge, style, to: all };
		}
		function drop(stay: boolean) {
			clearInterval(scrolling);
			const to = drag?.to.find((one) => one.id === id);
			// It may have been changed meanwhile, or deleted.
			const now = laid.find((one) => one.id === id);
			if (drag) floor = scrollY + innerHeight;
			if (to && now && stay) move(arrange({ ...now, ...spotOf(to) }, laid, columns));
			drag = undefined;
		}

		const { signal, give } = track((moved) => {
			last = moved;
			// It was let go where that couldn't be seen, such as out of the window.
			if (!moved.buttons) return give();
			if (!drag) {
				if (Math.hypot(moved.clientX - event.clientX, moved.clientY - event.clientY) < 4) return;
				dragged = true;
				empty = undefined;
				// From here on each has a place on phones.
				if (phone) move(spots());
				was = laid.find((one) => one.id === id)!;
				// Until it's let go nothing else is pointed at, and the cursor stays as it is.
				target.setPointerCapture(event.pointerId);
				// Near the top or bottom of the window the page goes along.
				scrolling = setInterval(() => {
					const over = Math.max(0, last.clientY - innerHeight + 40) + Math.min(0, last.clientY - 40);
					if (over) scrollBy(0, clamp(over / 3, -12, 12));
				}, 16);
			}
			follow();
		}, drop);
		addEventListener('scroll', () => drag && follow(), { signal });
	}

	// From one layout to the other each tile goes from where it's seen to its new place.
	let from: DOMRect[] = [];
	const every = () => [...main.querySelectorAll<HTMLElement>('.tile')];
	$effect.pre(() => {
		void phone;
		from = main ? every().map((tile) => tile.getBoundingClientRect()) : [];
	});
	$effect(() => {
		void phone;
		if (from.length) untrack(rearrange);
	});
	function rearrange() {
		const all = every();
		for (const tile of all) for (const moving of tile.getAnimations()) moving.finish();
		const to = all.map((tile) => tile.getBoundingClientRect());
		const { left, top, height } = main.getBoundingClientRect();
		const timing = { duration: lasting(500), easing: getComputedStyle(main).getPropertyValue('--spring') };
		// None of them is in the way of another meanwhile, and the page stays as tall as it'll be.
		const at = ({ x, y, width, height }: DOMRect) => ({
			position: 'absolute',
			left: `${x - left}px`,
			top: `${y - top}px`,
			width: `${width}px`,
			height: `${height}px`
		});
		main.animate({ height: [`${height}px`, `${height}px`] }, timing);
		all.forEach((tile, n) => tile.animate([at(from[n] ?? to[n]), at(to[n])], timing));
	}

	// Its place in the styles, and the one on phones.
	const style = ({ x, y, w, h }: Spot, on = '') => `--${on}x: ${x}; --${on}y: ${y}; --${on}w: ${w}; --${on}h: ${h};`;

	const appear = (_: Element) => ({
		duration: lasting(260),
		css: (t: number, u: number) => `opacity: ${t}; scale: ${1 - 0.06 * u * u}`
	});
	// Drawn together to a drop, and gone.
	const vanish = (_: Element) => ({
		duration: lasting(240),
		easing: cubicIn,
		css: (t: number, u: number) => `opacity: ${t}; scale: ${1 - 0.3 * u}; filter: blur(${8 * u}px); pointer-events: none`
	});
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<main
	bind:this={main}
	class:fixed
	class:phone
	class:arranged={tall > 0}
	style="--columns: {size.columns}; --rows: {size.rows}; --tall: {tall - above}; --above: {above}; --floor: {floor}px"
	onpointerdowncapture={() => (dragged = false)}
	onpointermove={look}
	onpointerleave={({ pointerType }) => pointerType !== 'touch' && (empty = undefined)}
	onclick={look}
	ondragstart={(event) => event.preventDefault()}
	onclickcapture={(event) => {
		// One with no detail is from the keyboard.
		if (!dragged || !event.detail) return;
		event.preventDefault();
		event.stopPropagation();
	}}
>
	{#if drag}
		{@const spot = now.find(({ id }) => id === drag!.id)!}
		<div class="spot target" style="{style(spot)} {style(spot, 'p')}"></div>
	{/if}
	{#if empty}
		<div class="spot empty" style="{style(empty)} {style(empty, 'p')}">
			<Choice options={all} pointing label={(type) => kinds[type].name} onchoose={add}>
				{#snippet children(type)}<Icon name={kinds[type].icon} />{/snippet}
			</Choice>
		</div>
	{/if}
	{#each tiles as tile (tile.id)}
		{@const { id, type } = tile}
		{@const held = drag?.id === id ? drag : undefined}
		{@const spot = (held ? laid : now).find((one) => one.id === id)}
		{@const small = phone ? spot : tile.phone}
		{@const writing = open === id}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="spot tile {type}"
			class:held
			class:lit={lit[id]}
			class:open={writing}
			class:flow={!small}
			data-id={id}
			style="{style((!phone && spot) || tile)} {small ? style(small, 'p') : ''} --who: {lit[id]}; {held?.style ?? ''}"
			onpointerdown={(event) => grab(event, tile)}
			in:appear
			out:vanish
		>
			<Tile
				{tile}
				{page}
				{today}
				dates={dates[id]}
				{fixed}
				lit={!!lit[id]}
				{owner}
				bind:writing={() => writing, (on) => (open = on ? id : writing ? undefined : open)}
				{settings}
				onchange={(words) => change(id, words)}
				onsaid={(words) => show(id, words)}
				onbusy={(on) => (typing = on ? id : typing === id ? undefined : typing)}
				ondelete={() => remove(id)}
				onupload={live?.upload}
			/>
		</div>
	{/each}
</main>

<Preview {page} within={() => main} />

<!-- With a mouse it's enough to point at a space, so this is for the keyboard. -->
{#if !fixed}<button class="add bubble" onclick={offer}>Add a tile</button>{/if}

<style>
	/* A bento box: white tiles on white, told apart by their shadows. */
	main {
		--gap: 20px;
		--cell: min((100vw - var(--gap)) / 24, (100dvh - var(--gap)) / 12);
		position: relative;
		container: page / inline-size;
		box-sizing: border-box;
		width: max(100%, var(--columns) * var(--cell) + var(--gap));
		height: max(100dvh, var(--floor), var(--rows) * var(--cell) + var(--gap));
		overflow: clip;
	}
	.spot {
		position: absolute;
		left: calc(var(--gap) + var(--x) * var(--cell));
		top: calc(var(--gap) + var(--y) * var(--cell));
		width: calc(var(--w) * var(--cell) - var(--gap));
		height: calc(var(--h) * var(--cell) - var(--gap));
		border-radius: 32px;
	}
	/* What's only for reading is in the middle of the window. */
	.fixed .spot {
		translate: max(0px, (100vw - var(--gap) - var(--columns) * var(--cell)) / 2)
			max(0px, (100dvh - var(--gap) - var(--rows) * var(--cell)) / 2);
	}
	.tile,
	.target {
		transition: 0.4s var(--spring);
		transition-property: left, top, width, height, transform, box-shadow;
	}
	.tile {
		background: var(--bg);
		box-shadow: var(--shadow);
	}
	/* What a calendar's settings are beside. */
	@media (min-width: 861px) {
		.tile {
			anchor-name: --tile;
			anchor-scope: --tile;
		}
	}
	main:not(.fixed) .tile {
		cursor: grab;
		-webkit-user-select: none;
		user-select: none;
	}

	/* Somebody else is moving it or writing in it. */
	main:not(.fixed) .lit {
		box-shadow:
			0 0 0 2px var(--who),
			0 0 28px color-mix(in srgb, var(--who) 38%, transparent),
			var(--shadow);
		cursor: default;
	}
	.tile:is(:hover, .open) {
		z-index: 1;
	}
	main .held {
		z-index: 2;
		cursor: grabbing;
		transition: box-shadow 0.24s;
		box-shadow: var(--lifted);
	}
	/* Where the held tile would land, drawn over it as if it could be seen through. */
	.target {
		z-index: 3;
		background: color-mix(in srgb, var(--blue) 5%, transparent);
		box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--blue) 45%, transparent);
		pointer-events: none;
	}

	/* An empty space, while it's pointed at. */
	.empty {
		display: grid;
		place-items: center;
		background: var(--fill);
		transition:
			opacity 0.15s,
			left 0.3s var(--spring),
			top 0.3s var(--spring),
			width 0.3s var(--spring),
			height 0.3s var(--spring);
	}
	@starting-style {
		.empty {
			opacity: 0;
		}
	}
	.add {
		position: fixed;
		z-index: 4;
		right: 20px;
		bottom: 64px;
		padding: 10px 18px;
	}
	.add:not(:focus-visible) {
		opacity: 0;
		pointer-events: none;
	}

	/* On a phone the tiles are in their places there, and under them are those without one, one
	   under another in the order they're read on the grid. */
	@container page (max-width: 860px) {
		.spot {
			left: calc(var(--side) + var(--px) * var(--cell));
			top: calc(max(var(--gap), env(safe-area-inset-top)) + (var(--py) - var(--above)) * var(--cell));
			width: calc(var(--pw) * var(--cell) - var(--gap));
			height: calc(var(--ph) * var(--cell) - var(--gap));
		}
		.flow {
			position: relative;
			inset: auto;
			order: calc(var(--y) * 100 + var(--x));
			width: auto;
			height: auto;
		}
		.fixed .spot {
			translate: none;
		}
	}
	/* Under the phone there's room for what's at the bottom of the window. */
	:global(body:has(main.phone)) {
		--footer: 64px;
	}
	/* So wide is the phone that they're arranged on. */
	.phone {
		/* As far from the edge as from one another. */
		--gap: 16px;
		--side: var(--gap);
		--cell: calc((390px - 2 * var(--side) + var(--gap)) / 8);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--gap);
		width: 390px;
		height: auto;
		min-height: max(100dvh - 84px, var(--floor) - 84px);
		margin: 20px auto 0;
		/* There's always room for one more. */
		padding: calc(var(--gap) + var(--tall) * var(--cell)) var(--side) calc(var(--gap) + 6 * var(--cell));
		border-radius: 48px;
		box-shadow: 0 0 0 1px var(--line);
		overflow: visible;
		transition: box-shadow 0.4s;
	}
	/* On a real one they stay put, and none can be added or deleted. */
	@media (max-width: 860px) {
		main {
			--gap: 16px;
			--side: max(var(--gap), env(safe-area-inset-left), env(safe-area-inset-right));
			--wide: 100vw;
			--cell: calc((var(--wide) - 2 * var(--side) + var(--gap)) / 8);
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			align-content: start;
			gap: var(--gap);
			width: auto;
			height: auto;
			min-height: calc(100% - var(--footer));
			padding: calc(max(var(--gap), env(safe-area-inset-top)) + var(--tall) * var(--cell)) var(--side) var(--gap);
			overflow: clip visible;
		}
		/* Any wider and what's been arranged would be too big. */
		.arranged {
			--wide: min(100vw, 480px);
			max-width: 480px;
			margin: auto;
		}
		main:not(.fixed) .tile:not(.calendar) {
			cursor: auto;
			-webkit-user-select: auto;
			user-select: auto;
		}
		.add {
			display: none;
		}
	}
</style>
