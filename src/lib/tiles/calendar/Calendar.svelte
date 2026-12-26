<script lang="ts">
	import { add, clock, format, monday, month as later } from '../../days';
	import type { Dates, Event } from '../../types';
	import Arrows from '../../ui/Arrows.svelte';
	import Choice from '../../ui/Choice.svelte';
	import { paint } from '../../ui/colours';
	import People from '../../ui/People.svelte';
	import { free, hours, lanes } from './calendar';
	import Week from './Week.svelte';

	// Today only decides which weeks and months can be shown. It isn't marked.
	let {
		events,
		calendars,
		today,
		reserve
	}: { events: Event[]; calendars: Dates['calendars']; today: string; reserve?: string } = $props();

	const views = ['Week', 'Month'] as const;
	let view = $state<(typeof views)[number]>('Week');

	// How many weeks and months on from this one are shown, and the most that can be.
	const most = { Week: 4, Month: 1 };
	let ahead = $state({ Week: 0, Month: 0 });

	const week = (day: string) => [0, 1, 2, 3, 4].map((n) => add(monday(day), n));
	const sorted = $derived(events.toSorted((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end)));
	const on = (day: string) => sorted.filter((event) => event.day === day);

	const days = $derived(week(add(today, ahead.Week * 7)));
	const month = $derived(later(today, ahead.Month));
	const weeks = $derived(
		[0, 1, 2, 3, 4, 5]
			.map((n) => week(add(`${month}-01`, n * 7)))
			.filter((days) => days.some((day) => day.startsWith(month)))
	);

	// Where the pointer is, as a day and, in a week, a time in hours.
	let pointed = $state.raw<{ day: string; at?: number }>();
	// The hour around the pointer, from a whole hour or half past. If that can't be booked it's
	// the one half an hour sooner or later. The booking page can't be opened at a time, so the
	// link is the same for all of them, those gone by too.
	const hour = $derived.by(() => {
		const { day, at } = pointed ?? {};
		if (!day || !at) return;
		const from = Math.round(at * 2 - 1) / 2;
		return [from, from - 0.5, from + 0.5].find((n) => n <= at && at < n + 1 && free(on(day), n));
	});
	const label = (day: string) => `Book ${format(day, { weekday: 'long', day: 'numeric', month: 'long' })}`;

	function point(event: MouseEvent, day: string) {
		const { top, height } = (event.currentTarget as Element).getBoundingClientRect();
		const down = (event.clientY - top) / height;
		pointed = { day, at: view === 'Week' ? first + down * (last - first) : undefined };
	}
	// A finger can't hover, so its first tap shows the link and its second opens it.
	const pointing = (day: string) => ({
		onpointermove: (event: PointerEvent) => event.pointerType !== 'touch' && point(event, day),
		onpointerleave: (event: PointerEvent) => event.pointerType !== 'touch' && (pointed = undefined),
		onclick: (event: MouseEvent) => {
			const touch = (event as PointerEvent).pointerType === 'touch';
			const { currentTarget: cell, target } = event as MouseEvent & { currentTarget: Element };
			point(event, day);
			// The link is only a part of the day, but all that's empty opens it.
			if (!touch && !(target as Element).closest('.event, .free'))
				cell.querySelector<HTMLElement>('.free')?.click();
		}
	});

	// Eight to six, or longer where an event needs it.
	const shown = $derived(days.flatMap(on));
	const first = $derived(Math.floor(Math.min(8, ...shown.map((e) => hours(e.start)))));
	const last = $derived(Math.ceil(Math.max(18, ...shown.map((e) => hours(e.end)))));

	const title = $derived.by(() => {
		if (view === 'Month') return format(`${month}-01`, { month: 'long' });
		if (ahead.Week < 2) return ['This week', 'Next week'][ahead.Week];
		// The days are numbered below, so the month is enough.
		const [from, to] = [days[0], days[4]].map((day) => format(day, { month: 'short' }));
		return from === to ? format(days[0], { month: 'long' }) : `${from} to ${to}`;
	});
</script>

{#snippet block(event: Event, style?: string)}
	<!-- What's seen is a card within it, which can come to the front and be bigger
	     without being in the way of what's beside it. -->
	{@const { name, colour, logo } = calendars[event.calendar]}
	{@const title = event.title ?? name}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="event"
		class:named={event.title}
		role="img"
		tabindex="0"
		aria-label={[title, ...(event.people ?? []), `${event.start} to ${event.end}`].join(', ')}
		style="{paint(colour)}; {style ?? ''}"
	>
		{@render card(title, event, event.title ? undefined : logo)}
	</div>
{/snippet}

{#snippet card(name: string, event?: Event, logo?: string)}
	<div class="card">
		<div>
			<b>{#if logo}<img src={logo} alt="" referrerpolicy="no-referrer" />{/if}{name}</b>
			{#if event?.people?.length}
				<span class="people">
					<People names={event.people.slice(0, 5)} />
					<span class="who">{event.people.join(', ')}</span>
				</span>
			{/if}
			{#if event}
				<span class="time">{event.start}<span class="end">&nbsp;to {event.end}</span></span>
			{/if}
		</div>
	</div>
{/snippet}

<section>
	<header>
		<h2>{title}</h2>
		<Arrows
			at={ahead[view]}
			last={most[view]}
			onstep={(to) => {
				ahead[view] = to;
				pointed = undefined;
			}}
		/>
		<div class="views">
			<Choice
				options={views}
				value={view}
				onchoose={(name) => {
					view = name;
					pointed = undefined;
				}}
			/>
		</div>
	</header>
	<div class="scroll">
		{#if view === 'Month'}
			<div class="month">
				{#each weeks[0] as day}
					<div class="weekday">{format(day, { weekday: 'short' })}</div>
				{/each}
				{#each weeks.flat() as day}
					<div class="cell" class:outside={!day.startsWith(month)} {...pointing(day)}>
						<span class="date">{Number(day.slice(8))}</span>
						{#each on(day) as event}
							{@render block(event)}
						{/each}
						{#if reserve && Array.from({ length: 19 }, (_, n) => 8 + n / 2).some((at) => free(on(day), at))}
							<a
								class="free"
								class:shown={pointed?.day === day}
								href={reserve}
								target="_blank"
								rel="noopener"
								aria-label={label(day)}>{@render card('Book')}</a
							>
						{/if}
					</div>
				{/each}
			</div>
		{:else}
			<Week {days} {first} {last}>
				<div class="lines"></div>
				{#each days as day, n}
					<div class="day" style:grid-column={n + 2} {...pointing(day)}>
						{#each lanes(on(day)) as event}
							{@const [from, to] = [hours(event.start), hours(event.end)]}
							{@render block(
								event,
								`--top: ${(from - first) / (last - first)}; --tall: ${(to - from) / (last - first)}; --lane: ${event.lane}; --lanes: ${event.lanes}`
							)}
						{/each}
						{#if reserve && hour && pointed?.day === day}
							<a
								class="free"
								href={reserve}
								target="_blank"
								rel="noopener"
								aria-label="{label(day)}, {clock(hour)}"
								style:--top={(hour - first) / (last - first)}
								style:--tall={1 / (last - first)}>{@render card('Book')}</a
							>
						{/if}
					</div>
				{/each}
			</Week>
		{/if}
	</div>
	{#if reserve}
		<!-- For fingers and the keyboard, which can't hover. -->
		<a class="book" href={reserve} target="_blank" rel="noopener">Book a time</a>
	{/if}
</section>

<style>
	/* Fills its tile, whose page sets the colours. Everything lines up on the
	   gutter, on the left and on the right. */
	section {
		--gutter: 26px;
		--between: 6px;
		--hour: 29px;
		container: calendar / inline-size;
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100%;
		font-size: 14px;
		line-height: 18px;
		font-variant-numeric: tabular-nums;
	}

	/* All that a calendar's colour is used for comes from the two that it runs between. */
	.event {
		--colour: linear-gradient(var(--from), var(--to));
		--tint: linear-gradient(
			115deg,
			color-mix(in oklab, var(--from) 20%, #fff),
			color-mix(in oklab, var(--to) 20%, #fff)
		);
		--text: oklch(from color-mix(in oklab, var(--from), var(--to)) 0.44 c h);
	}
	/* A time that can be booked looks like an event. Without its colour it has no
	   bar at the edge. */
	.free {
		--colour: var(--mark);
		--tint: var(--line);
		--text: var(--grey);
	}

	/* The arrows are beside the toggle and not the title, so that they stay
	   under the pointer as the title changes. */
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		padding: 18px var(--gutter) 12px;
	}
	h2 {
		flex: 1 0 auto;
	}
	/* Only there while the calendar is pointed at. */
	section :global(.arrows) {
		transition: opacity 0.15s;
	}
	@media (hover: hover) {
		section:not(:hover) :global(.arrows:not(:has(:focus-visible))) {
			opacity: 0;
		}
	}
	/* As far from the tile's side as from its top, around the corner. */
	.views {
		margin: 0 -8px 0 8px;
	}
	a {
		color: inherit;
		text-decoration: none;
	}

	/* A scrollbar with a width of its own would move the columns off the gutter. */
	.scroll {
		scrollbar-width: none;
		flex: 1;
		display: grid;
		min-height: 0;
		overflow: hidden auto;
	}
	.scroll :global(.weekday) {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--bg);
	}
	.scroll > :global(.days) {
		padding-bottom: var(--gutter);
	}
	.lines,
	.day {
		grid-row: 2;
		margin-top: 7px;
	}
	.lines {
		grid-column: 2 / -1;
		margin-right: var(--between);
		box-shadow: 0 1px var(--line);
		background: linear-gradient(var(--line) 1px, transparent 1px) 0 0 / 100%
			calc(100% / var(--hours));
	}
	.day {
		position: relative;
	}
	.day,
	.cell {
		-webkit-tap-highlight-color: transparent;
	}

	/* Its name is the same size however little room there is, and fades out where
	   it doesn't fit. */
	.event,
	.free {
		container-type: size;
		position: relative;
		display: block;
		height: 20px;
		outline: none;
	}
	.card {
		position: absolute;
		top: 0;
		left: 0;
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		padding: 0 0 0 12px;
		border-radius: 7px;
		background: var(--tint);
		color: var(--text);
		font-size: 12px;
		line-height: 16px;
		white-space: nowrap;
		overflow: hidden;
		pointer-events: none;
		transition: box-shadow 0.15s;
	}
	.card::before {
		content: '';
		position: absolute;
		inset: min(4px, 18cqh) auto min(4px, 18cqh) 4px;
		width: 3px;
		border-radius: 2px;
		background: var(--colour);
	}
	.card div {
		height: 100%;
		mask: linear-gradient(to left, transparent, #000 6px);
	}
	.card b,
	.people,
	.time {
		display: block;
	}
	.card b {
		padding-top: 4px;
		font-weight: 600;
	}
	.card img {
		width: 13px;
		height: 13px;
		margin-right: 4px;
		border-radius: 3px;
		vertical-align: -2.5px;
	}
	.time {
		opacity: 0.8;
	}
	/* They're named once the event's pointed at. */
	.event:not(:hover, :focus-visible) .who {
		display: none;
	}
	.who {
		margin-left: 4px;
		opacity: 0.8;
	}

	.day > * {
		position: absolute;
		top: calc(var(--top) * 100%);
		left: 0;
		width: 100%;
		height: calc(var(--tall) * 100%);
	}
	.day > .event {
		--width: calc((100% - var(--between) + 2px) / var(--lanes));
		top: calc(var(--top) * 100% + 1.5px);
		left: calc(var(--lane) * var(--width));
		width: calc(var(--width) - 2px);
		height: calc(var(--tall) * 100% - 2px);
	}
	/* The link follows the pointer from one half hour to the next. */
	.day .free {
		transition: top 0.24s var(--spring);
	}
	/* It has its whole hour, and what's seen of it is as an event would be. */
	.day .free .card {
		top: 1.5px;
		width: calc(100% - var(--between));
		height: calc(100% - 2px);
	}
	/* A short one has room for one line, and a narrow one for only its start. */
	@container (max-height: 37px) {
		.card b,
		.people,
		.time {
			display: inline;
			line-height: min(100cqh, 24px);
		}
		.named:not(:hover, :focus-visible) .time {
			display: none;
		}
	}
	@container (max-width: 108px) or ((max-width: 170px) and (max-height: 37px)) {
		.end {
			display: none;
		}
	}
	/* The name matters more than the logo. Where there's one line, so does the
	   time in a month, but not in a week, where it's seen from the hours. */
	@container (max-width: 72px) {
		.event:not(:hover, :focus-visible) img {
			display: none;
		}
	}
	@container (max-width: 122px) and (max-height: 37px) {
		.cell .event:not(:hover, :focus-visible) img,
		.day .event:not(:hover, :focus-visible) .time {
			display: none;
		}
	}
	@container (max-width: 42px) or ((max-width: 88px) and (max-height: 37px)) {
		.time {
			display: none;
		}
	}
	/* Pointing at one brings all of it to the front, to the left on the last two
	   days so that it stays in the tile. */
	.event:is(:hover, :focus-visible) {
		z-index: 1;

		.card {
			width: max-content;
			min-width: 100%;
			height: auto;
			min-height: 100%;
			padding-right: 8px;
			box-shadow: 0 4px 16px rgb(20 30 60 / 0.16);
		}
		.card div {
			padding-bottom: 4px;
			mask: none;
		}
		.card b,
		.people,
		.time {
			display: block;
			line-height: 16px;
		}
		.end {
			display: inline;
		}
	}
	.event:focus-visible .card {
		outline: 2px solid var(--blue);
	}
	.day:nth-last-child(-n + 2) .event .card,
	.cell:nth-child(5n) .event .card,
	.cell:nth-child(5n + 4) .event .card {
		right: 0;
		left: auto;
	}

	.month {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		grid-template-rows: min-content;
		column-gap: var(--between);
		padding: 0 var(--gutter) 12px;
	}
	.month .weekday {
		padding-bottom: 10px;
		color: var(--grey);
		white-space: nowrap;
	}
	.cell {
		position: relative;
		padding: 7px 0 5px;
	}
	/* Its line, which goes on to the next one's. */
	.cell::before {
		content: '';
		position: absolute;
		inset: 0 calc(-1 * var(--between)) auto 0;
		height: 1px;
		background: var(--line);
	}
	.cell:nth-child(5n)::before {
		right: 0;
	}
	.date {
		display: block;
		padding-bottom: 5px;
		font-weight: 500;
	}
	.outside .date {
		color: var(--grey);
		opacity: 0.6;
	}
	.cell .event,
	.cell .free {
		margin-bottom: 3px;
	}
	/* On one line, as there may be nothing but the tile's edge below. */
	.cell .event:is(:hover, :focus-visible) {
		.card div {
			padding: 0;
		}
		.card b,
		.people,
		.time {
			display: inline;
			line-height: 20px;
		}
	}
	/* The link has its place kept for it, so that nothing moves when it shows. */
	.cell .free:not(.shown) {
		visibility: hidden;
	}

	/* Always there for fingers, and with a mouse only once the keyboard gets to it. */
	.book {
		margin: 0 var(--gutter) 22px;
		border-radius: 99px;
		background: var(--line);
		font-size: 15px;
		font-weight: 600;
		line-height: 44px;
		text-align: center;
	}
	@media (hover: hover) {
		.book {
			position: absolute;
			inset: auto 0 0;
			z-index: 2;
		}
		.book:not(:focus-visible) {
			opacity: 0;
			pointer-events: none;
		}
	}

	@container calendar (max-width: 440px) {
		header,
		.scroll {
			--between: 4px;
		}
		.views {
			margin-left: 4px;
		}
		.card {
			padding-left: 7px;
		}
		.card::before {
			inset: 0 auto 0 0;
			border-radius: 0;
		}
	}
	/* The page scrolls there, and never the calendar within it. It's as tall for
	   a month as for a week, so that what's below stays put. */
	@container page (max-width: 860px) {
		:global(.flow) section {
			--hour: 44px;
			min-height: 630px;
		}
		:global(.flow) .scroll {
			overflow: hidden;
		}
	}
</style>
