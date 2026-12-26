<script lang="ts">
	import { fade } from 'svelte/transition';
	import type { About } from '../server/previews';
	import { shownOnceThere } from '../ui/marks';
	import { lasting, pour } from '../ui/motion';
	import { clamp } from './grid';

	// With a mouse, resting on a link to another site shows what's there on a small card, which
	// can be clicked too. Links to other files of a note have cards of their own, and a calendar's
	// free times need none.
	let { page, within }: { page: string; within: () => HTMLElement } = $props();

	const wide = 280;
	let card = $state.raw<{ link: HTMLAnchorElement; icon?: string; style: string }>();
	// What each is about, once it's known.
	let about = $state.raw<Record<string, About>>({});
	let wait: ReturnType<typeof setTimeout> | undefined;
	function leave() {
		clearTimeout(wait);
		card = undefined;
	}

	const asked = new Set<string>();
	async function ask(to: string) {
		if (asked.has(to)) return;
		asked.add(to);
		const answer = await fetch(`/shared/preview?magic=${page}&to=${encodeURIComponent(to)}`).catch(() => undefined);
		const found: About = answer?.ok ? await answer.json() : {};
		if (!answer?.ok) asked.delete(to);
		about = { ...about, [to]: found };
	}

	function hover({ target, pointerType, buttons, clientY }: PointerEvent) {
		if (pointerType !== 'mouse' || buttons) return;
		const at = target as Element;
		const over = at.closest?.('.about');
		const link = within().contains(at) ? at.closest<HTMLAnchorElement>('.tile:not(.calendar) a[href^="http"]') : null;
		clearTimeout(wait);
		if (over || (link && link === card?.link)) return;
		if (link) ask(link.getAttribute('href')!);
		wait = setTimeout(() => (card = link ? show(link, clientY) : undefined), link ? 260 : 160);
	}
	function show(link: HTMLAnchorElement, y: number) {
		if (!link.isConnected) return;
		// Of a link over two lines, the one that's pointed at.
		const all = [...link.getClientRects()];
		const at = all.find(({ top, bottom }) => y >= top && y <= bottom) ?? all[0];
		if (!at) return;
		const x = clamp(at.left - 12, 12, innerWidth - wide - 12);
		// Under the link, or over it if there's more room there.
		const under = innerHeight - at.bottom > 290 || innerHeight - at.bottom > at.top;
		const place = under ? `top: ${at.bottom + 8}px` : `bottom: ${innerHeight - at.top + 8}px`;
		const origin = `${at.left + Math.min(at.width, wide) / 2 - x}px ${under ? 'top' : 'bottom'}`;
		const icon = link.querySelector<HTMLImageElement>('img:not([hidden])')?.src;
		return { link, icon, style: `left: ${x}px; ${place}; transform-origin: ${origin}` };
	}
</script>

<svelte:window onpointerover={hover} onpointerdown={leave} onscrollcapture={leave} />
<svelte:document onpointerleave={leave} />

{#if card}
	{@const { link, icon, style } = card}
	{@const url = new URL(link.href)}
	{@const host = url.hostname.replace(/^www\./, '')}
	{@const text = link.innerText.replace('\u2060', '').trim()}
	{@const { title, words, image } = about[link.getAttribute('href')!] ?? {}}
	{#key link}
		<!-- For a mouse alone, as the link does the same. -->
		<a
			class="about"
			href={link.href}
			target={link.target || undefined}
			rel="noopener noreferrer"
			aria-hidden="true"
			tabindex="-1"
			style="width: {wide}px; {style}"
			in:pour|global
			out:fade|global={{ duration: lasting(80) }}
		>
			{#if image}
				<img
					class="picture"
					src={image}
					alt=""
					referrerpolicy="no-referrer"
					onerror={({ currentTarget }) => ((currentTarget as HTMLElement).hidden = true)}
				/>
			{/if}
			{#if title || text !== host}<b>{title ?? text}</b>{/if}
			{#if words && words !== title}<p>{words}</p>{/if}
			<small>
				<img
					src={icon ?? `${url.origin}/favicon.ico`}
					alt=""
					referrerpolicy="no-referrer"
					hidden={!icon}
					{@attach shownOnceThere}
				/>
				<!-- If that's all there is to say, all of the address. -->
				<span>{title ? host : host + url.pathname + url.search}</span>
			</small>
		</a>
	{/key}
{/if}

<style>
	.about {
		position: fixed;
		z-index: 5;
		box-sizing: border-box;
		padding: 14px 16px;
		border-radius: 20px;
		background: var(--bg);
		box-shadow: var(--lifted);
		color: inherit;
		font-size: 14px;
		line-height: 19px;
		text-decoration: none;
		overflow: clip;
	}
	[hidden] {
		display: none !important;
	}
	.picture {
		display: block;
		width: calc(100% + 32px);
		margin: -14px -16px 12px;
		aspect-ratio: 1.91;
		background: var(--fill);
		object-fit: cover;
	}
	b,
	p {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	b {
		font-weight: 600;
	}
	p {
		margin: 3px 0 0;
		color: var(--grey);
	}
	small {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 8px;
		color: var(--grey);
		font-size: inherit;
	}
	small img {
		width: 15px;
		height: 15px;
		border-radius: 4px;
	}
	span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
