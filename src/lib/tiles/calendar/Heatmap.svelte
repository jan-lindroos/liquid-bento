<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { format } from '../../days';
	import { same, together } from '../../names';
	import { clamp } from '../../page/grid';
	import { track } from '../../page/track';
	import { teller } from '../../send';
	import type { Free, Range, Shown } from '../../types';
	import Arrows from '../../ui/Arrows.svelte';
	import { hue, paint } from '../../ui/colours';
	import Icon from '../../ui/Icon.svelte';
	import { recall, remember } from '../../ui/memory';
	import Name from '../../ui/Name.svelte';
	import People from '../../ui/People.svelte';
	import { at as clock, blocks, both, days, fill, first, halves, press as pressed, runs, type Block, type Run } from './heat';
	import Week from './Week.svelte';

	// When people are free in some days, put in by themselves.
	let {
		page,
		tile,
		range,
		onfree
	}: {
		// The id of the page it's on.
		page: string;
		tile: Shown;
		range: Range;
		onfree: (free: Free[]) => void;
	} = $props();

	// A week of them at a time.
	const all = $derived(days(range));
	let ahead = $state(0);
	const last = $derived(Math.ceil(all.length / 7) - 1);
	const week = $derived(Math.min(ahead, last));
	const shown = $derived(all.slice(week * 7, week * 7 + 7));
	const title = $derived.by(() => {
		const [from, to] = [shown[0], shown.at(-1)!];
		const end = format(to, { day: 'numeric', month: 'short' });
		if (from === to) return end;
		return `${format(from, { day: 'numeric', ...(from.slice(0, 7) !== to.slice(0, 7) && { month: 'short' }) })} to ${end}`;
	});

	// The browser only remembers the name that somebody goes by here.
	let name = $state('');
	const key = $derived(`times-${tile.id}`);
	const goBy = (to: string) => {
		name = to;
		remember(key, to && JSON.stringify({ name: to }));
	};
	onMount(() => {
		name = JSON.parse(recall(key) || '{}').name ?? '';
		return flush;
	});
	// The days that have been changed here and aren't sent yet, over what everyone sees.
	let changed = $state.raw<Record<string, string>>({});
	const find = (called: string) => tile.free?.find(({ name }) => same(name, called));
	const known = $derived(name ? find(name) : undefined);
	const mine = $derived<Record<string, string>>({ ...known?.days, ...changed });
	const given = $derived(all.some((day) => mine[day]?.includes('1')));
	const people = $derived.by(() => {
		const others = tile.free ?? [];
		const now = name && given ? [{ id: '', name, ...known, days: mine }] : [];
		return known ? others.flatMap((one) => (one === known ? now : [one])) : [...others, ...now];
	});
	const colour = $derived(paint(name ? hue(name) : 'sky'));

	// A half hour, and some of them in one or more days, to be added or taken out.
	type Spot = { n: number; half: number };
	type Part = Block & { left: number; right: number; to: boolean };
	const whole = ({ n, half }: Spot): Part => ({ left: n, right: n, ...pressed(mine[shown[n]], half) });
	function put(part: Part) {
		const { left, right, top, bottom } = part;
		const next = shown.slice(left, right + 1).map((day) => [day, fill(mine[day], part)]);
		changed = { ...changed, ...Object.fromEntries(next) };
		if (name) soon();
		else if (given) naming = { n: left, half: bottom > 13 ? top : bottom + 1, up: bottom > 13 };
	}

	let grid: HTMLElement;
	const spot = ({ clientX, clientY }: { clientX: number; clientY: number }): Spot => {
		const { left, top, width, height } = grid.getBoundingClientRect();
		const near = (part: number, most: number) => clamp(Math.floor(part * most), 0, most - 1);
		return { n: near((clientX - left) / width, shown.length), half: near((clientY - top) / height, halves) };
	};
	// The one that's pointed at, and all that's being dragged over.
	let pointed = $state.raw<Spot>();
	let start: Spot | undefined;
	// What's just been put in isn't offered to be taken out until the mouse has left it.
	let left: Spot | undefined;
	function point(at: Spot) {
		if (at.n === left?.n && at.half === left.half) return;
		left = undefined;
		pointed = at;
	}
	let drawn = $state.raw<Part>();
	const part = $derived(drawn ?? (pointed && whole(pointed)));
	function begin(at: Spot) {
		start = at;
		drawn = whole(at);
		naming = undefined;
	}
	function stretch(at: Spot) {
		if (!start || !drawn) return;
		// Until it's gone further than one it's as if it were only pressed.
		if (at.n === start.n && at.half === start.half) return void (drawn = whole(start));
		const [n, half] = [
			[start.n, at.n],
			[start.half, at.half]
		].map((two) => two.toSorted((a, b) => a - b));
		drawn = { left: n[0], right: n[1], top: half[0], bottom: half[1], to: drawn.to };
	}
	function finish(stay = true) {
		if (drawn && stay) put(drawn);
		start = drawn = undefined;
	}
	const inName = ({ target }: Event) => !!(target as Element).closest('.name');
	function press(event: PointerEvent) {
		if (event.button || event.pointerType === 'touch' || inName(event)) return;
		event.preventDefault();
		const at = spot(event);
		begin(at);
		track(
			(event) => stretch((pointed = spot(event))),
			(stay) => {
				finish(stay);
				if (stay) [left, pointed] = [pointed ?? at, undefined];
			}
		);
	}
	// A finger scrolls, unless it's held first. Its first tap shows what the next one does.
	function hold(grid: HTMLElement) {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const down = (event: TouchEvent) => {
			clearTimeout(timer);
			if (event.touches.length > 1 || inName(event)) return finish(false);
			const at = spot(event.touches[0]);
			timer = setTimeout(() => {
				navigator.vibrate?.(8);
				begin((pointed = at));
			}, 230);
		};
		const move = (event: TouchEvent) => {
			clearTimeout(timer);
			if (!drawn) return;
			event.preventDefault();
			stretch((pointed = spot(event.touches[0])));
		};
		const up = (event: TouchEvent) => {
			clearTimeout(timer);
			if (!drawn) return;
			event.preventDefault();
			finish(event.type === 'touchend');
			pointed = undefined;
		};
		const all = { touchstart: down, touchmove: move, touchend: up, touchcancel: up };
		for (const [what, how] of Object.entries(all)) grid.addEventListener(what, how as EventListener, { passive: false });
	}
	function click(event: MouseEvent) {
		if (inName(event)) return;
		const { n, half } = (event.target as HTMLElement).dataset;
		// With the keyboard, and with a mouse it's been done.
		if (!event.detail) return put(whole({ n: Number(n), half: Number(half) }));
		if ((event as PointerEvent).pointerType !== 'touch') return;
		const at = spot(event);
		const inside = pointed && part && at.n === part.left && at.half >= part.top && at.half <= part.bottom;
		if (!inside) return void (pointed = at);
		put(part!);
		pointed = undefined;
	}
	// With the keyboard the arrows go from one to the next.
	let focused = $state<Spot>({ n: 0, half: 2 });
	async function step(event: KeyboardEvent) {
		const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [];
		if (x === undefined) return;
		event.preventDefault();
		const { n, half } = focused;
		focused = { n: clamp(n + x, 0, shown.length - 1), half: clamp(half + y, 0, halves - 1) };
		await tick();
		grid.querySelector<HTMLElement>('[tabindex="0"]')!.focus();
	}

	// A name is only asked for once there's something to put it to, beside that. Pressing
	// somebody's initial asks too, to go on as them or to change one's own.
	let naming = $state.raw<Spot & { up?: boolean; of?: string }>();
	function call(said: string, taken: boolean) {
		naming = undefined;
		if (taken) {
			// What's still to be sent is for whoever it was put in as.
			if (name) flush();
			// What's just been drawn is added to theirs.
			const { days } = find(said)!;
			changed = Object.fromEntries(Object.entries(name ? {} : changed).map(([day, on]) => [day, both(on, days[day])]));
			goBy(said);
			save();
		} else if (known) {
			if (said !== known.name) save(said);
		} else {
			goBy(said);
			save();
		}
	}
	function forget() {
		naming = undefined;
		if (!name) changed = {};
	}
	// Somebody else's times stay as they are.
	function leave() {
		flush();
		changed = {};
		goBy('');
		naming = undefined;
	}

	// Who's free at the one that's pointed at, or what there is to do.
	const free = $derived(pointed ? people.filter(({ days }) => days[shown[pointed!.n]]?.[pointed!.half] === '1') : []);
	const away = $derived(pointed && !drawn ? people.filter((one) => !free.includes(one)).map(({ name }) => name) : []);
	const weekday = (n: number) => format(shown[n], { weekday: 'short' });
	const line = $derived.by(() => {
		if (drawn) {
			const [from, to] = [drawn.left, drawn.right].map(weekday);
			return `${from}${from === to ? '' : ` to ${to}`}, ${clock(drawn.top)} to ${clock(drawn.bottom + 1)}`;
		}
		if (pointed && people.length) {
			const time = `${weekday(pointed.n)} ${clock(pointed.half)}`;
			if (!free.length) return `${time}, nobody’s free`;
			if (free.length === people.length && free.length > 2) return `${time}, everyone’s free`;
			return `${time}, ${together(free.map(({ name }) => name))} ${free.length > 1 ? 'are' : 'is'} free`;
		}
		return given ? '' : 'drag';
	});
	const count = (run: Run) => {
		if (people.length === 1) return run.free[0];
		return run.busy.length ? `${run.free.length} of ${people.length}` : 'All';
	};

	// It's sent a moment after the last change.
	let problem = $state('');
	const tell = teller<Free[]>((text) => (problem = text));
	let timer: ReturnType<typeof setTimeout> | undefined;
	function soon() {
		clearTimeout(timer);
		timer = setTimeout(save, 500);
	}
	const flush = () => void (timer && save());
	function save(to?: string) {
		clearTimeout(timer);
		timer = undefined;
		const as = name;
		// Only what's still asked for.
		const days = Object.fromEntries(Object.entries(changed).filter(([day]) => all.includes(day)));
		if (!to && !Object.keys(days).length) return;
		tell(`/shared/times?magic=${page}&tile=${tile.id}`, { name: to ?? as, was: to && as, days }, (free) => {
			onfree(free);
			if (name !== as) return;
			if (to) goBy(to);
			changed = Object.fromEntries(Object.entries(changed).filter(([day, on]) => days[day] !== on));
		});
	}
</script>

<svelte:window onpagehide={flush} />

<section style={colour}>
	<header>
		<h2>{title}</h2>
		{#if last}
			<Arrows
				at={week}
				{last}
				onstep={(to) => {
					ahead = to;
					focused = { n: 0, half: 2 };
					if (name) naming = undefined;
				}}
			/>
		{/if}
		<!-- Whoever isn't free in the time that's pointed at fades. -->
		{#if people.length}
			<div class="people">
				{#each people.slice(0, 8) as { id, name: of } (id)}
					<button
						title={known?.id === id || !id ? 'Change your name' : of}
						onclick={() => (naming?.of === of ? forget() : (naming = { n: shown.length - 1, half: 0, of }))}
					>
						<People names={[of]} {away} />
					</button>
				{/each}
				{#if people.length > 8}+{people.length - 8}{/if}
			</div>
		{/if}
	</header>
	<Week days={shown} {first} last={first + halves / 2}>
		<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
		<div
			class="grid"
			bind:this={grid}
			{@attach hold}
			onpointerdown={press}
			onpointermove={(event) => {
				if (event.pointerType === 'touch' || drawn) return;
				if (inName(event)) pointed = undefined;
				else point(spot(event));
			}}
			onpointerleave={({ pointerType }) => pointerType !== 'touch' && !drawn && (pointed = undefined)}
			onclick={click}
		>
			{#each shown as day, n}
				<div class="day">
					{#each { length: halves }, half}
						<button
							class="half"
							data-n={n}
							data-half={half}
							tabindex={focused.n === n && focused.half === half ? 0 : -1}
							aria-pressed={mine[day]?.[half] === '1'}
							aria-label="{format(day, { weekday: 'long', day: 'numeric', month: 'long' })}, {clock(half)}"
							onkeydown={step}
						></button>
					{/each}
					{#if people.length}
						{#each runs(people, day).filter(({ free }) => free.length) as run (run.from)}
							<div
								class="block run"
								class:all={!run.busy.length}
								style="--top: {run.from}; --tall: {run.to - run.from}; --warm: {run.free.length / people.length}"
							>
								<b>{count(run)}</b>
							</div>
						{/each}
					{/if}
					{#each blocks(mine[day]) as { top, bottom } (top)}
						<div class="block own" class:unnamed={!name} style="--top: {top}; --tall: {bottom - top + 1}"></div>
					{/each}
					{#if part && n >= part.left && n <= part.right}
						<div
							class="block part"
							class:drawn
							class:out={!part.to}
							style="--top: {part.top}; --tall: {part.bottom - part.top + 1}"
						>
							{#if n === part.left}
								<b>{part.to ? 'Add' : 'Remove'}</b>
								<span>{clock(part.top)}</span>
								{#if !part.to}<Icon name="close" />{/if}
							{/if}
						</div>
					{/if}
				</div>
			{/each}
			{#if naming}
				<Name
					{name}
					first={naming.of ?? ''}
					others={(tile.free ?? []).map(({ name }) => name)}
					adds={given ? 'This adds to those times.' : 'Go on if that’s you.'}
					renames={known && (() => `This changes ${known.name}’s name for everyone.`)}
					at={{ x: naming.n / shown.length, y: naming.half / halves, up: naming.up }}
					onname={call}
					onleave={leave}
					onclose={forget}
				/>
			{/if}
		</div>
	</Week>
	<p class:problem role={problem ? 'alert' : undefined}>
		{#if problem}{problem}
		{:else if line === 'drag'}<span class="mouse">Drag over the times you’re free</span><span class="finger">Hold and drag over the times you’re free</span>
		{:else}{line}{/if}
	</p>
</section>

<style>
	/* As a calendar's week is. */
	section {
		--gutter: 26px;
		--between: 4px;
		container: heatmap / inline-size;
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden auto;
		scrollbar-width: none;
		font-size: 14px;
		line-height: 18px;
		font-variant-numeric: tabular-nums;
	}
	header {
		display: flex;
		align-items: center;
		min-height: 29px;
		padding: 18px var(--gutter) 12px;
	}
	h2 {
		flex: 1;
	}
	.people {
		--round: 22px;
		display: flex;
		margin-left: 12px;
		color: var(--grey);
		line-height: 22px;
	}
	.people > :global(*) {
		margin-left: -4.5px;
	}
	.people button {
		border-radius: 50%;
		transition: scale 0.35s var(--spring);
	}
	.people button:hover {
		scale: 1.15;
	}

	section > :global(.days) {
		--least: calc(var(--hours) * 27px);
		flex: 1 0 auto;
	}
	.grid {
		position: relative;
		grid-column: 2 / -1;
		display: grid;
		grid-template-columns: subgrid;
		margin-top: 7px;
		cursor: pointer;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;
	}
	.grid::before {
		content: '';
		position: absolute;
		inset: 0 var(--between) 0 0;
		box-shadow: 0 1px var(--line);
		background: linear-gradient(var(--line) 1px, transparent 1px) 0 0 / 100% calc(100% / var(--hours));
	}
	.day {
		position: relative;
		margin-right: var(--between);
	}

	.half {
		display: block;
		width: 100%;
		height: calc(100% / 20);
	}
	.half:focus-visible {
		position: relative;
		z-index: 3;
		border-radius: 7px;
		outline: 2px solid var(--blue);
	}
	/* Everything's a block from one half hour to another. */
	.block {
		position: absolute;
		top: calc(var(--top) * 5% + 1.5px);
		box-sizing: border-box;
		width: 100%;
		height: calc(var(--tall) * 5% - 2px);
		padding: 4px 0 0 11px;
		border-radius: 7px;
		color: var(--text);
		font-size: 12px;
		line-height: 16px;
		white-space: nowrap;
		overflow: hidden;
		pointer-events: none;
	}
	.block b {
		font-weight: 600;
	}
	/* The more are free the stronger it is, and by far the strongest when all are. */
	.run {
		--text: #17624c;
		background: color-mix(in oklab, #1cb585 calc(8% + 30% * var(--warm) * var(--warm)), #fff);
		transition: background 0.3s;
	}
	.run.all {
		--text: #0b4a37;
		background: #6ad5b1;
	}
	/* One's own have a bar at the edge, as events do. */
	.own::before {
		content: '';
		position: absolute;
		inset: 4px auto 4px 4px;
		width: 3px;
		border-radius: 2px;
		background: linear-gradient(var(--from), var(--to));
	}
	.own.unnamed,
	.part.drawn {
		--text: oklch(from color-mix(in oklab, var(--from), var(--to)) 0.42 c h);
		background: color-mix(in oklab, color-mix(in oklab, var(--from), var(--to)) 26%, #fff);
	}
	/* What'd be added or taken out, which glides from one half hour to the next. */
	.part {
		--text: #55555b;
		z-index: 1;
		display: flex;
		flex-direction: column;
		background: rgb(236 236 240 / 0.94);
		transition: 0.22s var(--spring);
		transition-property: top, height, opacity, scale;

		@starting-style {
			opacity: 0;
			scale: 0.94;
		}
	}
	.part span {
		opacity: 0.8;
	}
	.part.drawn {
		z-index: 2;
		box-shadow: 0 4px 16px rgb(20 30 60 / 0.16);
	}
	.part.drawn b {
		display: none;
	}
	.part :global(.icon) {
		display: none;
	}
	.part.out {
		--text: var(--red);
		background: var(--blush);
	}
	.part.out b {
		display: block;
	}
	.part.out span {
		display: none;
	}

	/* Always there, so that nothing moves. */
	p {
		box-sizing: border-box;
		min-height: 48px;
		margin: 0;
		padding: 14px var(--gutter) 17px;
		overflow: hidden;
		color: var(--grey);
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.problem {
		color: var(--red);
	}
	.finger {
		display: none;
	}

	/* Only looked at it keeps its colour, and has an x. */
	@media (hover: hover) {
		.part.out:not(.drawn) {
			--text: var(--grey);
			background: none;
			transition: none;
		}
		.part.out:not(.drawn) b {
			display: none;
		}
		.part.out:not(.drawn) :global(.icon) {
			display: block;
			position: absolute;
			top: 5px;
			right: 5px;
			width: 13px;
			height: 13px;
		}
	}
	@media (hover: none) {
		.mouse {
			display: none;
		}
		.finger {
			display: inline;
		}
	}
	@container heatmap (max-width: 440px) {
		section > :global(.days) {
			--between: 3px;
		}
		.block {
			padding-left: 7px;
			font-size: 11px;
		}
		.own::before {
			left: 1.5px;
			width: 2.5px;
		}
	}
	/* The page scrolls there, and never the tile within it. */
	@container page (max-width: 860px) {
		:global(.flow) section {
			min-height: 630px;
		}
	}
</style>
