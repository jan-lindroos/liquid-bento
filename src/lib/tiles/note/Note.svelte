<script lang="ts">
	import { pushState, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { tick, untrack, type Snippet } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { fade } from 'svelte/transition';
	import { clamp } from '../../page/grid';
	import type { Note } from '../../types';
	import Icon from '../../ui/Icon.svelte';
	import { shownOnceThere } from '../../ui/marks';
	import { lasting, pour } from '../../ui/motion';

	// A note of one file or more, which link to one another. They're HTML already, and safe
	// to put on the page as they are.
	let {
		id,
		notes,
		fixed,
		writing,
		front,
		onwrite,
		onchange,
		onclose
	}: {
		id: string;
		notes: Note[];
		fixed: boolean;
		// Whether the file that's shown is being written in.
		writing: boolean;
		// What's in place of the text, under the title.
		front?: Snippet;
		onwrite: () => void;
		onchange: (notes: Note[]) => void;
		onclose: () => void;
	} = $props();

	// The files gone into, from the first to the one that's shown. They're in the browser's
	// history, so its back button works too, by the tile's id. last is the tile that was last
	// gone into, as there can be more than one.
	const trails = $derived(page.state as Record<string, string[] | undefined>);
	const trail = $derived(trails[id] ?? [notes[0].name]);
	// The same for as long as nothing's gone into, whatever else on the page changes.
	const where = $derived(trail.join('/'));
	// One that's linked to but isn't there yet is blank, and starts once it's written in.
	const find = (name: string): Note =>
		notes.find((one) => one.name === name) ?? { name, text: '', title: name.replace(/\.md$/i, ''), html: '' };
	const note = $derived(find(trail.at(-1)!));
	const before = $derived(trail.length > 1 ? find(trail.at(-2)!) : undefined);

	// Gives the files with one of them changed, which is read again here to be seen at once.
	async function change(text: string) {
		const { render } = await import('./render');
		const files = notes.some(({ name }) => name === note.name) ? notes : [...notes, note];
		return render(files.map((one) => (one.name === note.name ? { ...one, text } : one)), notes[0].icons);
	}

	// What's being written. The title is the heading that the file starts with.
	let draft = $state.raw<{ title: string; text: string }>();
	let sent = '';
	let latest = '';
	$effect.pre(() => {
		if (!writing) return;
		untrack(() => {
			const [heading, title] = /^\s*#{1,6}[ \t]+(.+?)[ \t]*(?:\n\s*?(?=\S|$)|$)/.exec(note.text) ?? ['', ''];
			draft = { title, text: note.text.slice(heading.length) };
			sent = note.text;
		});
		return () => {
			draft = undefined;
			// One that nothing's left in is gone.
			if (!note.text.trim() && note !== notes[0] && notes.includes(note))
				onchange(notes.filter((one) => one !== note));
		};
	});
	async function write(words: Partial<{ title: string; text: string }>) {
		draft = { ...draft!, ...words };
		const title = draft.title.trim();
		const text = title ? `# ${title}\n\n${draft.text}` : draft.text;
		latest = text;
		const files = await change(text);
		// What's typed fast can be read in another order.
		if (text !== latest) return;
		sent = text;
		onchange(files);
	}
	// Somebody else has written here since, so it's theirs that's shown.
	$effect(() => {
		if (writing && note.text !== sent) untrack(onclose);
	});
	const escape = ({ key }: KeyboardEvent) => key === 'Escape' && onclose();

	// A tick is on the page already, so what comes of it isn't put there again. That lets it
	// be drawn.
	let same = $state.raw({ now: '', as: '' });
	const html = $derived(note.html === same.now ? same.as : note.html);
	function ticks(article: HTMLElement) {
		const inputs = article.querySelectorAll('input');
		for (const [n, input] of inputs.entries()) {
			input.disabled = fixed;
			input.onchange = async () => {
				let count = 0;
				const text = note.text.replace(/^([\s>]*(?:[-*+]|\d+[.)])\s+\[)[ x](?=\]\s)/gim, (all, start) =>
					count++ === n ? start + (input.checked ? 'x' : ' ') : all
				);
				// Something only looked like a to-do, such as in code, so it can't be told which.
				if (count !== inputs.length) return (input.checked = !input.checked);
				// Only what has been clicked is animated.
				input.parentElement!.classList.add('live');
				const files = await change(text);
				same = { now: files.find(({ name }) => name === note.name)!.html, as: html };
				onchange(files);
			};
		}
	}

	// With a mouse, resting on a link shows the file on a small card, which can be clicked too.
	let preview = $state.raw<{ note: Note; link: HTMLElement; style: string }>();
	let wait: ReturnType<typeof setTimeout> | undefined;
	function leave() {
		clearTimeout(wait);
		preview = undefined;
	}

	let section: HTMLElement;
	// By depth, how far the file there was scrolled when it was left, and which of its links
	// was followed.
	const left: { top: number; link: number }[] = [];
	// Whether the last move was back, and whether the focus was in the file that's leaving.
	let back = $state(false);
	let focused = false;
	let depth = 1;
	$effect.pre(() => {
		void where;
		untrack(() => {
			back = trail.length < depth;
			depth = trail.length;
			leave();
			if (writing && note.text) onclose();
		});
	});

	function go(to: string[]) {
		focused = section.contains(document.activeElement);
		// After a reload the first file is shown again, but the browser's history still has the
		// one from before.
		replaceState('', { ...page.state });
		pushState('', { ...page.state, [id]: to, last: [id] });
	}
	function goBack() {
		focused = section.contains(document.activeElement);
		if (trails.last?.[0] === id) history.back();
		else go(trail.slice(0, -1));
	}
	async function goInto(link: HTMLElement) {
		const article = link.closest('article')!;
		const name = link.dataset.to!;
		left[trail.length] = {
			top: article.scrollTop,
			link: [...article.querySelectorAll('[data-to]')].indexOf(link)
		};
		// On a phone the tile is as tall as what's in it. It doesn't shrink for something
		// shorter, which could make the page jump.
		section.style.setProperty('--tallest', `${section.offsetHeight}px`);
		go([...trail, name]);
		// One that's blank is only good for writing in.
		await tick();
		if (!fixed && !find(name).html) onwrite();
	}
	// If the focus was in the file that's leaving, it goes to the way back to it. On the way
	// back it goes to the link that was followed, which lights up for a moment. There is no
	// section yet when the page loads.
	function arrive(element: HTMLElement) {
		const was = left[trail.length];
		const focus = (to?: HTMLElement | null) => focused && to?.focus({ preventScroll: true });
		if (back && was) {
			element.querySelector('article')?.scrollTo(0, was.top);
			const link = element.querySelectorAll<HTMLElement>('[data-to]')[was.link];
			focus(link);
			link?.animate({ background: ['#cfdefd', '#cfdefd', '#edf3ff'] }, lasting(900));
		} else if (trail.length > 1) {
			focus(element.querySelector<HTMLElement>('header button'));
			if (section.getBoundingClientRect().top < 0) section.scrollIntoView();
		}
	}

	function hover({ target, pointerType, buttons }: PointerEvent) {
		if (pointerType !== 'mouse' || buttons) return;
		const on = (target as Element).closest<HTMLElement>('article [data-to], .preview');
		clearTimeout(wait);
		if (on && (on === preview?.link || on.matches('.preview'))) return;
		wait = setTimeout(() => (preview = on ? show(on) : undefined), on ? 220 : 160);
	}
	function show(link: HTMLElement) {
		const found = notes.find(({ name }) => name === link.dataset.to);
		const [width, height] = [section.offsetWidth, section.offsetHeight];
		const [all, at] = [section.getBoundingClientRect(), link.getBoundingClientRect()];
		// Under the link, or over it if there's more room there.
		const [over, under] = [at.top - all.top - 18, all.bottom - at.bottom - 18];
		const tall = Math.min(210, Math.max(over, under));
		if (!found || !link.isConnected || tall < 80) return;
		const scale = clamp(230 / width, 0.62, 0.85);
		const wide = Math.min(width * scale, 380);
		const x = clamp(at.left - all.left - 8, 12, width - wide - 12);
		const y = under >= tall ? `top: ${height - under - 12}px` : `bottom: ${height - over - 12}px`;
		const style = `left: ${x}px; ${y}; width: ${wide}px; height: ${tall}px; --scale: ${scale}; transform-origin: ${at.left + at.width / 2 - all.left - x}px ${under >= tall ? 'top' : 'bottom'}`;
		return { note: found, link, style };
	}

	// A file settles into place once the last one has gone.
	const settle = (_: Element) => ({
		duration: lasting(240),
		delay: lasting(80),
		easing: cubicOut,
		css: (t: number, u: number) => `opacity: ${t}; scale: ${1 - u * 0.012}`
	});
</script>

{#snippet sheet(note: Note, html: string, before?: Note, draft?: { title: string; text: string })}
	<div class="sheet">
		<header>
			{#if before}
				<button aria-label="Back to {before.title}" title="Back to {before.title}" onclick={goBack}>
					<Icon name="left" />
				</button>
			{/if}
			{#if draft}
				<input
					aria-label="Title"
					placeholder={note.title}
					value={draft.title}
					oninput={({ currentTarget }) => write({ title: currentTarget.value })}
					onkeydown={(event) => {
						escape(event);
						if (event.key !== 'Enter') return;
						event.preventDefault();
						section.querySelector('textarea')!.focus();
					}}
					{@attach (box) => {
						if (!untrack(() => note.text)) box.focus({ preventScroll: true });
					}}
				/>
			{:else}
				<h2>{note.title}</h2>
			{/if}
		</header>
		{#if draft && !front}
			<textarea
				aria-label={note.title}
				placeholder="Write something"
				value={draft.text}
				in:settle
				oninput={({ currentTarget }) => write({ text: currentTarget.value })}
				onkeydown={escape}
				{@attach (box) => {
					if (untrack(() => note.text)) box.focus({ preventScroll: true });
				}}
			></textarea>
		{:else}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
			<article
				in:settle
				onclick={({ target }) => {
					const link = (target as Element).closest<HTMLElement>('[data-to]');
					if (link) goInto(link);
				}}
				onscroll={leave}
				{@attach (article) => {
					// Again whenever the file changes.
					void html;
					if (!front) untrack(() => ticks(article));
					article.querySelectorAll<HTMLImageElement>('.favicon').forEach(shownOnceThere);
				}}
			>
				{#if front}{@render front()}{:else}{@html html}{/if}
			</article>
		{/if}
	</div>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<section
	bind:this={section}
	onpointerover={hover}
	onpointerleave={hover}
	onpointerdown={() => clearTimeout(wait)}
>
	{#key where}
		<div
			class="note"
			in:settle
			out:fade={{ duration: lasting(80) }}
			{@attach (element) => untrack(() => arrive(element))}
		>
			{@render sheet(note, html, before, draft)}
		</div>
	{/key}
	{#if preview}
		{@const { note: file, link, style } = preview}
		{#key link}
			<!-- For a mouse alone, as the link does the same. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div
				class="preview"
				aria-hidden="true"
				{style}
				onclick={() => goInto(link)}
				in:pour|global
				out:fade|global={{ duration: lasting(80) }}
			>
				<div inert>
					{@render sheet(file, file.html)}
				</div>
			</div>
		{/key}
	{/if}
</section>

<style>
	/* Fills its tile, whose page sets the colours. */
	section {
		container-type: inline-size;
		position: relative;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		height: 100%;
		overflow: clip;
		scroll-margin-top: var(--gap);
	}
	/* Two are in the same place while one takes over. */
	.note {
		grid-area: 1 / 1;
	}
	.preview {
		position: absolute;
		z-index: 1;
		border-radius: 20px;
		background: var(--bg);
		box-shadow: var(--lifted);
		overflow: clip;
		cursor: pointer;
	}
	.preview > div {
		height: calc(100% / var(--scale));
		scale: var(--scale);
		transform-origin: 0 0;
	}
	/* As wide as the tile, whatever it's in. */
	.sheet {
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100cqw;
		height: 100%;
	}

	/* Level with the calendar's. The arrow and the title are both the way back. */
	header {
		position: relative;
		display: flex;
		box-sizing: border-box;
		width: fit-content;
		max-width: calc(100% - 32px);
		padding: 23.5px 26px 11.5px;
	}
	h2,
	header input {
		min-width: 0;
		font-size: 17px;
		line-height: 22px;
		font-weight: 600;
		overflow-wrap: break-word;
	}
	/* Over what makes the whole title the way back. */
	header input {
		z-index: 1;
		width: 100cqw;
	}
	header button {
		flex: none;
		margin: 0 4px 0 -6px;
		color: var(--grey);
		transition: color 0.15s;
	}
	header button :global(.icon) {
		height: 22px;
		transition: translate 0.2s;
	}
	header button::after {
		content: '';
		position: absolute;
		inset: 10px 12px 0;
		border-radius: 12px;
	}
	header button:focus-visible {
		outline: none;
	}
	header button:focus-visible::after {
		outline: 2px solid var(--blue);
	}

	/* What scrolls fades out at its ends, before it meets the round corners. */
	article,
	textarea {
		flex: 1;
		min-height: 0;
		padding: 6px 26px 26px;
		overflow: auto;
		overflow-wrap: break-word;
		scrollbar-width: none;
		mask: linear-gradient(transparent, #000 8px calc(100% - 26px), transparent);
	}

	textarea {
		resize: none;
	}

	/* What markdown makes. */
	article :global {
		/* No wider than is easy to read. */
		> * {
			max-width: 640px;
		}
		> :first-child {
			margin-top: 0;
		}
		> :last-child {
			margin-bottom: 0;
		}
		h1,
		h2,
		h3,
		h4,
		h5,
		h6 {
			margin: 24px 0 8px;
			font-size: 15px;
			line-height: 21px;
			font-weight: 600;
		}
		h1 {
			font-size: 17px;
		}
		h2 {
			font-size: 16px;
		}
		h4,
		h5,
		h6 {
			color: var(--grey);
			font-size: 14px;
		}
		p,
		ul,
		ol,
		blockquote,
		pre,
		table {
			margin: 10px 0;
		}
		strong {
			font-weight: 600;
		}
		/* Timeless Sans keeps its italics on an axis of their own. */
		em {
			font-style: normal;
			font-variation-settings: 'ital' 100;
		}
		a {
			color: inherit;
			text-decoration-color: var(--mark);
			text-underline-offset: 3px;
			transition: text-decoration-color 0.15s;
		}
		.stuck {
			white-space: nowrap;
		}
		.favicon[hidden] {
			display: none;
		}
		.favicon:not([hidden]) {
			display: inline;
			width: 15px;
			height: 15px;
			margin: 0 4px 0 0;
			border-radius: 4px;
			vertical-align: -2.5px;
		}

		ul,
		ol {
			padding-left: 20px;
		}
		li,
		li :is(ul, ol) {
			margin: 5px 0;
		}
		li::marker {
			color: var(--grey);
			font-variant-numeric: tabular-nums;
		}

		blockquote {
			position: relative;
			margin-inline: 0;
			padding-left: 16px;
			color: var(--grey);
		}
		blockquote::before {
			content: '';
			position: absolute;
			inset: 2px auto 2px 0;
			width: 3px;
			border-radius: 2px;
			background: var(--mark);
		}
		blockquote > :first-child {
			margin-top: 0;
		}
		blockquote > :last-child {
			margin-bottom: 0;
		}

		/* See-through, so that a to-do's strike shows behind it. */
		code {
			padding: 2px 5px;
			border-radius: 6px;
			background: var(--fill);
			font: 13px/1 ui-monospace, monospace;
		}
		pre {
			padding: 13px 16px;
			border-radius: 14px;
			background: var(--fill);
			overflow-x: auto;
			scrollbar-width: none;
		}
		pre code {
			padding: 0;
			background: none;
			line-height: 20px;
		}

		table {
			display: block;
			width: fit-content;
			max-width: min(100%, 640px);
			border-spacing: 0;
			overflow-x: auto;
			scrollbar-width: none;
			font-variant-numeric: tabular-nums;
		}
		th,
		td {
			padding: 6px 24px 6px 0;
			border-bottom: 1px solid var(--line);
			text-align: left;
			white-space: nowrap;
		}
		:is(th, td)[align='right'] {
			text-align: right;
		}
		:is(th, td)[align='center'] {
			text-align: center;
		}
		th {
			color: var(--grey);
			font-size: 14px;
			font-weight: 500;
		}
		tr:last-child td {
			border-bottom: 0;
		}
		:is(th, td):last-child {
			padding-right: 0;
		}

		hr {
			margin: 24px 0;
			border: 0;
			border-top: 1px solid var(--line);
		}
		img {
			display: block;
			max-width: 100%;
			border-radius: 16px;
		}

		/* Other files. */
		[data-to] {
			display: inline-flex;
			align-items: center;
			gap: 5px;
			box-sizing: border-box;
			max-width: 100%;
			padding: 0 8px 0 6px;
			border-radius: 8px;
			background: #edf3ff;
			font-weight: 500;
			text-align: left;
			vertical-align: bottom;
			transition: 0.2s;
			transition-property: background, box-shadow, translate;
		}
		[data-to] > span {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		[data-to] > .icon {
			width: 15px;
			height: 15px;
			color: var(--blue);
		}
		[data-to]:active {
			background: #dfe9ff;
		}
		/* To-dos. The circle fills from its rim as the tick draws itself, and then
		   a line runs through the text, however many lines that takes. */
		li:has(> label) {
			margin-left: -20px;
			list-style: none;
		}
		li > label ~ * {
			margin-left: 30px;
		}
		label {
			position: relative;
			display: block;
			padding-left: 30px;
		}
		label > :is(input, svg) {
			position: absolute;
			left: 0;
			top: calc(var(--space, 0px) + (1lh - 20px) / 2);
			width: 20px;
			height: 20px;
		}
		[type='checkbox'] {
			appearance: none;
			border-radius: 50%;
			box-shadow: inset 0 0 0 1.5px var(--mark);
			cursor: pointer;
		}
		input:checked {
			box-shadow: inset 0 0 0 12px var(--green);
		}
		label > svg {
			fill: none;
			stroke: #fff;
			stroke-width: 2;
			stroke-linecap: round;
			stroke-linejoin: round;
			stroke-dasharray: 1 2;
			stroke-dashoffset: 1.2;
			pointer-events: none;
		}
		:checked ~ svg {
			stroke-dashoffset: 0;
		}
		label > span {
			background: linear-gradient(var(--mark), var(--mark)) 0 55% / 0 1.5px no-repeat;
		}
		:checked ~ span {
			background-size: 100% 1.5px;
			color: var(--grey);
		}

		/* Deadlines, which only matter until the to-do is done. */
		time {
			display: inline-block;
			padding: 0 7px;
			border-radius: 99px;
			background: var(--fill);
			color: var(--grey);
			font-size: 14px;
			line-height: 20px;
			font-weight: 500;
			white-space: nowrap;
		}
		.soon {
			background: #fdf1dc;
			color: #8a5600;
		}
		.late {
			background: #fdebea;
			color: #b3352c;
		}
		:checked ~ span time {
			background: var(--fill);
			color: inherit;
		}

		.live input {
			transition: box-shadow 0.22s ease-out;
		}
		.live > svg {
			transition: stroke-dashoffset 0.15s;
		}
		.live > span {
			transition:
				background-size 0.25s ease-out,
				color 0.25s;
		}
		.live :checked,
		.live :checked ~ svg {
			animation: pop 0.4s;
		}
		.live :checked ~ svg {
			transition: stroke-dashoffset 0.25s 0.16s ease-out;
		}
		.live :checked ~ span {
			transition:
				background-size 0.4s 0.12s cubic-bezier(0.4, 0, 0.2, 1),
				color 0.4s 0.12s;
		}
	}
	/* Hovering would stay on after a touch. */
	@media (hover: hover) {
		header button:hover {
			color: var(--ink);
		}
		header button:hover :global(.icon) {
			translate: -2px;
		}
		article :global {
			a:hover {
				text-decoration-color: currentColor;
			}
			[data-to]:hover {
				background: #dfe9ff;
			}
			label:hover input:not(:checked) {
				box-shadow: inset 0 0 0 1.5px var(--green);
			}
		}
	}

	/* Under a finger, the text is larger and what can be touched is 44px tall. */
	@media (pointer: coarse) {
		article,
		textarea {
			font-size: 16px;
			line-height: 24px;
		}
		article :global {
			label {
				--space: 10px;
				padding-block: var(--space);
			}
			li:has(> label),
			li > label ~ :is(ul, ol) {
				margin-block: 0;
			}
			[data-to] {
				position: relative;
			}
			[data-to]::after {
				content: '';
				position: absolute;
				inset: -10px 0;
			}
		}
	}

	/* On a phone the page does the scrolling. */
	@container page (max-width: 860px) {
		:global(.flow) section {
			min-height: var(--tallest);
		}
		:global(.flow) :is(article, textarea) {
			mask: none;
		}
		:global(.flow) textarea {
			field-sizing: content;
			min-height: 50vh;
		}
	}
</style>
