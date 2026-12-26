<script lang="ts" generics="T extends string">
	import { untrack, type Snippet } from 'svelte';
	import { clamp } from '../page/grid';

	// A few to choose from, in a bar. Behind the one that's chosen, or with pointing the one
	// that's pointed at, is a drop that runs to the next. It can be pulled there as well, and
	// at the ends it pulls the bar along.
	let {
		options,
		value,
		pointing = false,
		label = (option) => option,
		onchoose,
		children
	}: {
		options: readonly T[];
		value?: T;
		pointing?: boolean;
		label?: (option: T) => string;
		onchoose: (option: T) => void;
		children?: Snippet<[T]>;
	} = $props();

	let pointed = $state<T>();
	const chosen = $derived(options.indexOf((pointing ? pointed : value) as T));
	const pad = $derived(pointing ? 0 : 3);
	let at = $state(untrack(() => Math.max(0, chosen)));

	let root: HTMLElement;
	// Both ends of the drop and of the bar while they move, each on a spring of its own. At
	// rest there are none, and the styles say where they are.
	type End = { at: number; speed: number };
	type Ends = { left: End; right: End; start: End; end: End; wide: number; high: number };
	let ends = $state.raw<Ends>();
	let held: { from: number; x: number; time: number; speed: number; left?: number } | undefined;
	let frame = 0;

	const one = (wide: number) => (wide - 2 * pad) / options.length;
	// The further it's pulled, the less it gives.
	const give = (far: number) => 20 * (1 - 1 / (1 + (0.6 * far) / 20));

	function pull(end: End, to: number, stiffness: number, damping: number, time: number) {
		end.speed += ((to - end.at) * stiffness - 2 * damping * Math.sqrt(stiffness) * end.speed) * time;
		end.at += end.speed * time;
		return Math.abs(to - end.at) + Math.abs(end.speed) > 0.1;
	}

	function step({ left, right, start, end, wide }: Ends, time: number) {
		const width = one(wide);
		const last = wide - pad - width;
		const to = held?.left ?? pad + at * width;
		const over = to > last ? give(to - last) : to < pad ? -give(pad - to) : 0;
		// Past an end, the side that's pulled goes further than the other.
		const lefts = over > 0 ? last + 0.3 * over : over < 0 ? pad + over : to;
		const rights = over < 0 ? pad + width + 0.3 * over : over > 0 ? last + width + over : to + width;
		// The front is quicker than the back, which stretches it.
		const ahead = lefts + rights > left.at + right.at;
		const [quick, slow, damping] = held?.left === undefined ? [480, 190, 0.74] : [900, 420, 0.92];
		let moving = pull(left, lefts, ahead ? slow : quick, damping, time);
		moving = pull(right, rights, ahead ? quick : slow, damping, time) || moving;
		// The bar leans the way it goes, and always goes round it.
		const lean = clamp((left.speed + right.speed) * 0.0085, -14, 14);
		const starts = 0.12 * Math.max(0, over) + lean * (lean < 0 ? 1.3 : 0.15);
		const finish = wide + 0.12 * Math.min(0, over) + lean * (lean > 0 ? 1.3 : 0.15);
		moving = pull(start, starts, 340, 0.6, time) || moving;
		moving = pull(end, finish, 340, 0.6, time) || moving;
		if (start.at > left.at - pad) start.at = left.at - pad;
		if (end.at < right.at + pad) end.at = right.at + pad;
		return moving || held?.left !== undefined;
	}

	// Sets it going from where it rests, if it isn't already.
	function run(from: number) {
		if (ends) return;
		const { clientWidth: wide, clientHeight: high } = root;
		const left = pad + from * one(wide);
		const rest = (at: number) => ({ at, speed: 0 });
		ends = { left: rest(left), right: rest(left + one(wide)), start: rest(0), end: rest(wide), wide, high };
		let before = performance.now();
		const next = (now: number) => {
			const time = Math.min(0.032, Math.max(0, now - before) / 1000) / 8;
			before = now;
			let moving = true;
			for (let i = 0; i < 8; i++) moving = step(ends!, time);
			ends = moving ? { ...ends! } : undefined;
			if (moving) frame = requestAnimationFrame(next);
		};
		frame = requestAnimationFrame(next);
	}
	const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	$effect(() => {
		if (chosen < 0) return;
		const from = untrack(() => at);
		at = chosen;
		if (from !== chosen && !still()) untrack(() => run(from));
	});
	$effect(() => () => cancelAnimationFrame(frame));

	// Wider is lower, as there's no more of it than before.
	const shape = $derived.by(() => {
		if (!ends) return;
		const { left, right, start, end, wide, high } = ends;
		const inset = (from: number, to: number, tall: number) =>
			`inset: ${(high - tall) / 2}px ${wide - to}px ${(high - tall) / 2}px ${from}px`;
		const bar = high * (wide / (end.at - start.at)) ** 0.55;
		const width = one(wide);
		const drop = (high - 2 * pad) * (width / Math.max(1, right.at - left.at)) ** 0.42;
		const middle = (left.at + right.at) / 2;
		return {
			bar: inset(start.at, end.at, bar),
			drop: inset(left.at, right.at, Math.min(bar - 2 * pad, drop)),
			near: clamp(Math.floor((middle - pad) / width), 0, options.length - 1),
			// What's written goes with the bar, and those at its ends with the drop when it's past them.
			shift: (i: number) => {
				if (pointing) return 0;
				const home = pad + (i + 0.5) * width;
				const along = start.at + (home / wide) * (end.at - start.at) - home;
				const past = middle - home;
				if (i === 0 && past < 0) return Math.min(along, past);
				if (i === options.length - 1 && past > 0) return Math.max(along, past);
				return along;
			}
		};
	});

	function move({ clientX, timeStamp, pointerId }: PointerEvent) {
		if (!held) return;
		const time = timeStamp - held.time;
		if (time > 0) {
			held.speed = (held.speed + (clientX - held.x) / time) / 2;
			held.x = clientX;
			held.time = timeStamp;
		}
		if (held.left === undefined) {
			if (Math.abs(clientX - held.from) <= 3) return;
			held.from -= pad + at * one(root.clientWidth);
			root.setPointerCapture(pointerId);
		}
		held.left = clientX - held.from;
		run(at);
	}
	// Let go, it runs to the nearest, or the next if it's thrown.
	function release({ type, timeStamp }: PointerEvent) {
		const { left, speed = 0, time = 0 } = held ?? {};
		held = undefined;
		if (left === undefined || type === 'pointercancel') return;
		const to = left + (timeStamp - time <= 60 ? 110 * speed : 0);
		const i = Math.round((to - pad) / one(root.clientWidth));
		const option = options[clamp(i, 0, options.length - 1)];
		if (option !== value) onchoose(option);
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="choice"
	class:pointing
	role="group"
	style="--n: {options.length}; --at: {at}; --pad: {pad}px"
	bind:this={root}
	onpointerdown={({ button, clientX, timeStamp }) => {
		if (!pointing && !button && !still())
			held = { from: clientX, x: clientX, time: timeStamp, speed: 0 };
	}}
	onpointermove={move}
	onpointerup={release}
	onpointercancel={release}
	onpointerleave={() => held?.left === undefined && (held = undefined)}
>
	{#if !pointing}<i class="bar" style={shape?.bar}></i>{/if}
	<i class="drop" class:shown={chosen >= 0} style={shape?.drop}></i>
	{#each options as option, i}
		<button
			type="button"
			class:near={!pointing && i === (shape?.near ?? at)}
			style:translate="{shape?.shift(i) ?? 0}px"
			aria-pressed={pointing ? undefined : option === value}
			aria-label={label(option)}
			title={children && label(option)}
			onclick={() => onchoose(option)}
			onpointerenter={() => (pointed = option)}
			onpointerleave={() => (pointed = undefined)}
			onfocus={() => (pointed = option)}
			onblur={() => (pointed = undefined)}
		>
			{#if children}{@render children(option)}{:else}{option}{/if}
		</button>
	{/each}
</div>

<style>
	.choice {
		position: relative;
		display: grid;
		grid-auto-columns: 1fr;
		grid-auto-flow: column;
		padding: var(--pad);
		font-size: 14px;
		line-height: 18px;
		touch-action: pan-y;
		user-select: none;
	}
	i {
		position: absolute;
		border-radius: 99px;
	}
	.bar {
		inset: 0;
		background: var(--fill);
	}
	.drop {
		--one: calc((100% - 2 * var(--pad)) / var(--n));
		inset: var(--pad) calc(var(--pad) + (var(--n) - 1 - var(--at)) * var(--one)) var(--pad)
			calc(var(--pad) + var(--at) * var(--one));
		background: var(--bg);
		box-shadow: var(--raised);
		opacity: 0;
		transition: opacity 0.15s;
	}
	.shown {
		opacity: 1;
	}
	button {
		position: relative;
		padding: 4.5px 10px;
		border-radius: 99px;
		color: var(--grey);
		font-weight: 500;
		transition: color 0.15s;
	}
	button:is(:hover, .near, .pointing :focus-visible) {
		color: var(--ink);
	}
	.pointing button {
		padding: 10px;
		outline: 0;
	}
	/* What's touched is bigger than it looks, 44 pixels tall. */
	@media (hover: none) {
		button::after {
			content: '';
			position: absolute;
			inset: -8.5px 0;
		}
	}
</style>
