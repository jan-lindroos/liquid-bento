<script lang="ts">
	import { tick, type ComponentProps, type Snippet } from 'svelte';
	import { clamp } from '../page/grid';
	import type { Dates, Shown } from '../types';
	import Delete from '../ui/Delete.svelte';
	import Icon from '../ui/Icon.svelte';
	import Calendar from './calendar/Calendar.svelte';
	import Heatmap from './calendar/Heatmap.svelte';
	import { kinds } from './kinds';
	import Media from './media/Media.svelte';
	import Note from './note/Note.svelte';
	import Poll from './poll/Poll.svelte';
	import Table from './table/Table.svelte';

	// What's in a tile, by its kind, and what can be done with it.
	let {
		tile,
		page,
		today,
		dates,
		fixed,
		lit,
		owner,
		writing = $bindable(),
		settings,
		onchange,
		onsaid,
		onbusy,
		ondelete,
		onupload
	}: {
		tile: Shown;
		// The id of the page it's on.
		page: string;
		today: string;
		// What a calendar shows.
		dates?: Dates;
		// Whether it's only for reading, and whether somebody else is busy with it.
		fixed: boolean;
		lit: boolean;
		owner: boolean;
		// Whether it's being written in. With a picture that's where it leads, and with a calendar
		// its settings are open.
		writing: boolean;
		settings?: Snippet<[id: string]>;
		// What's new in it, to be sent, and what the server's said is.
		onchange: (words: Partial<Shown>) => void;
		onsaid: (words: Partial<Shown>) => void;
		// Whether it's written in without being open, as a table can be.
		onbusy: (on: boolean) => void;
		ondelete: () => void;
		onupload?: (file: File) => Promise<string>;
	} = $props();
	const { id, type } = $derived(tile);
	const kind = $derived(kinds[type]);

	let tools = $state<HTMLElement>();
	const write = () => (writing = true);
	// Closed with a key, so the focus goes to what opened it.
	async function close() {
		writing = false;
		await tick();
		tools?.querySelector<HTMLElement>('button:not([popovertarget])')?.focus({ preventScroll: true });
	}

	// Settings come out of the side that their button is on.
	function pour({ currentTarget, newState }: ToggleEvent & { currentTarget: HTMLElement }) {
		if (newState !== 'open') return;
		const { offsetLeft, offsetTop, offsetWidth, offsetHeight, style } = currentTarget;
		const { x, y } = tools!.querySelector('[popovertarget]')!.getBoundingClientRect();
		style.transformOrigin = `${clamp(x - offsetLeft, 0, offsetWidth)}px ${clamp(y - offsetTop, 0, offsetHeight)}px`;
	}
	// Still there while what it's in goes.
	const stay = (_: Element) => ({ duration: 200 });
</script>

{#snippet tool(does: string, icon: ComponentProps<typeof Icon>['name'], onclick: () => void, on?: boolean)}
	<button class="bead" aria-label={does} title={does} aria-pressed={on} {onclick}><Icon name={icon} /></button>
{/snippet}

<div class="inside" class:lit>
	{#if type === 'media'}
		<Media {tile} leading={writing} onchange={fixed ? undefined : onchange} onclose={close} {onupload} />
	{:else if type === 'markdown'}
		<Note
			{id}
			notes={tile.notes!}
			{fixed}
			{writing}
			onwrite={write}
			onchange={(notes) => onchange({ notes })}
			onclose={close}
		/>
	{:else if type === 'table'}
		<Table {tile} fixed={fixed || lit} {writing} onwrite={write} {onchange} onclose={close} {onbusy} />
	{:else if type === 'poll'}
		<Poll
			{page}
			{tile}
			{fixed}
			{owner}
			{writing}
			onwrite={write}
			{onchange}
			onclose={close}
			onvotes={(votes) => onsaid({ votes })}
		/>
	{:else if tile.heatmap}
		<Heatmap {page} {tile} range={tile.heatmap} onfree={(free) => onsaid({ free })} />
	{:else if dates?.events}
		<Calendar {...dates} events={dates.events} {today} />
	{:else if dates}
		<p>The calendar can’t be read just now.</p>
	{/if}
</div>
{#snippet setting()}
	<button class="bead" popovertarget="settings-{id}" aria-label="Settings" title="Settings">
		<Icon name="settings" />
	</button>
{/snippet}
{#if !fixed && !lit}
	<div class="tools" bind:this={tools}>
		{#if type === 'poll'}{@render setting()}{/if}
		{#if kind.by === 'writing'}
			{#if writing}{@render tool('Done', 'tick', () => (writing = false))}
			{:else}{@render tool('Write', 'edit', write)}{/if}
		{:else if kind.by === 'settings'}
			{#if settings}{@render setting()}{/if}
		{:else if tile.picture && writing}
			<button class="bead" form="to-{id}" aria-label="Done" title="Done"><Icon name="tick" /></button>
		{:else if tile.picture}
			{@render tool('Where it leads', 'link', write)}
			{@render tool('Characters', 'dots', () => onchange({ dots: !tile.dots || undefined }), !!tile.dots)}
			{@render tool('Replace it', 'edit', () => document.getElementById(`file-${id}`)!.click())}
		{/if}
		{#if owner || tile.guest}<Delete what={kind.title(tile)} {ondelete} />{/if}
	</div>
	<i data-edge="right"></i>
	<i data-edge="bottom"></i>
	<i data-edge="corner"><svg viewBox="0 0 48 48"><path d="M20.67 7.52A22 22 0 0 1 7.52 20.67" /></svg></i>
{/if}
{#if type === 'poll' && !fixed && !lit}
	<div class="popup" popover id="settings-{id}" ontoggle={pour}>
		<label class="row several">
			Several can be chosen
			<input
				type="checkbox"
				role="switch"
				checked={tile.many === true}
				onchange={({ currentTarget }) => onchange({ many: currentTarget.checked || undefined })}
			/>
		</label>
	</div>
{:else if kind.by === 'settings' && settings}
	<div
		class="popup"
		popover
		id="settings-{id}"
		onbeforetoggle={({ newState }) => (writing = newState === 'open')}
		ontoggle={pour}
	>
		{#if writing}<div out:stay>{@render settings(id)}</div>{/if}
	</div>
{/if}

<style>
	.inside {
		height: 100%;
		border-radius: inherit;
		overflow: hidden;
	}
	p {
		margin: 24px var(--gutter);
		color: var(--grey);
	}
	.several {
		justify-content: space-between;
	}
	/* A tile's settings come out under their button, or over it, to the side with room. If they
	   fit in neither they're where the page's own are. */
	[popovertarget] {
		anchor-name: --settings;
	}
	.popup {
		position-anchor: --settings;
		inset: calc(anchor(bottom) + 8px) auto auto anchor(left);
		position-try-fallbacks: flip-inline, flip-block, flip-block flip-inline, --middle;
		width: 240px;
		margin: 0;
		cursor: auto;
	}
	@position-try --middle {
		inset: auto 0 60px;
		margin: auto;
	}

	.lit :global(label) {
		pointer-events: none;
	}

	/* What can be done with a tile, as beads on its outline that a white rim cuts out of it.
	   The last is in the middle of the corner's curve, and the others come out of it. With a
	   mouse they're only there while the tile's pointed at or being changed. */
	.tools {
		--bead: var(--line);
		position: absolute;
		z-index: 1;
		top: -12px;
		right: -4px;
		display: flex;
		align-items: start;
		gap: 6px;
		cursor: default;
	}
	.tools :global(.bead) {
		box-shadow: 0 0 0 3px var(--bg);
	}
	.tools :global(.bead:last-child) {
		margin-top: 8px;
	}
	.tools :global(.bead:nth-last-child(2)) {
		transition-delay: 0.04s;
	}
	.tools :global(.bead:nth-last-child(n + 3)) {
		transition-delay: 0.08s;
	}
	:global(.held) .tools {
		display: none;
	}
	@media (hover: none) {
		.tools :global(.bead) {
			min-width: 32px;
			height: 32px;
		}
	}
	@media (hover: hover) {
		:global(.tile:not(:hover, .open)) .tools:not(:has(:focus-visible, :global(.sure))) {
			:global(.bead) {
				translate: 26px 6px;
				scale: 0.3;
				opacity: 0;
				transition: 0.15s 0.1s;
			}
			:global(.bead:last-child) {
				translate: none;
			}
		}
	}

	/* What a tile is resized by, mostly from the gap beside it. Its mark is ten pixels inside
	   the tile, clear of what's in it. The corner's shows when the tile is pointed at, and an
	   edge's when it is itself. */
	i {
		position: absolute;
		color: color-mix(in srgb, var(--mark) 60%, transparent);
		transition: color 0.15s;
		touch-action: none;
	}
	i:is(:hover, :active) {
		color: var(--mark);
	}
	[data-edge='right'] {
		inset: 32px -16px 32px auto;
		width: 20px;
		cursor: ew-resize;
	}
	[data-edge='bottom'] {
		inset: auto 32px -16px;
		height: 20px;
		cursor: ns-resize;
	}
	/* Its top left is the centre of the tile's own rounded corner, so a curve drawn around
	   that follows the corner exactly. What's in the tile is cut out of it. */
	[data-edge='corner'] {
		right: -16px;
		bottom: -16px;
		width: 48px;
		height: 48px;
		clip-path: path(evenodd, 'M0 0H48V48H0ZM0 0H12A12 12 0 0 1 0 12Z');
		cursor: nwse-resize;
	}
	i svg {
		display: block;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
		stroke-linecap: round;
		pointer-events: none;
	}
	/* The middle of an edge reaches in to its mark. */
	i::before,
	i::after {
		content: '';
		position: absolute;
	}
	i::after {
		border-radius: 2px;
		background: currentColor;
	}
	[data-edge='right']::before {
		inset: calc(50% - 20px) 0 auto auto;
		width: 32px;
		height: 40px;
	}
	[data-edge='bottom']::before {
		inset: auto auto 0 calc(50% - 20px);
		width: 40px;
		height: 32px;
	}
	[data-edge='right']::after {
		inset: calc(50% - 9px) 24.5px auto auto;
		width: 3px;
		height: 18px;
	}
	[data-edge='bottom']::after {
		inset: auto auto 24.5px calc(50% - 9px);
		width: 18px;
		height: 3px;
	}
	i svg,
	i::after {
		opacity: 0;
		transition: opacity 0.15s;
	}
	:global(.tile:hover) i svg,
	i:is(:hover, :active)::after,
	i:active svg {
		opacity: 1;
	}

	/* On a phone it stays as it is, and isn't deleted. */
	@media (max-width: 860px) {
		i,
		.tools :global(.delete) {
			display: none;
		}
		.tools :global(.bead) {
			margin-top: 8px;
		}
	}
</style>
