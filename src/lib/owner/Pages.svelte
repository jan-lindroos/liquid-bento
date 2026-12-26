<script lang="ts">
	import { slide } from 'svelte/transition';
	import { goto, invalidateAll } from '$app/navigation';
	import { saver } from '$lib/send';
	import type { View } from '$lib/types';
	import Delete from '$lib/ui/Delete.svelte';
	import Grip, { moved } from '$lib/ui/Grip.svelte';
	import Icon from '$lib/ui/Icon.svelte';

	type Page = NonNullable<View['manage']>['pages'][number];
	let { pages, current, onproblem }: { pages: Page[]; current: string; onproblem: (text: string) => void } =
		$props();

	// One that's deleted is gone from here before it is from the server.
	let gone = $state('');
	async function remove(id: string) {
		gone = id;
		if (id === current) await goto('/');
		const answer = await fetch(`/shared/settings?magic=${id}`, { method: 'DELETE' }).catch(() => undefined);
		if (!answer?.ok) {
			gone = '';
			onproblem('That couldn’t be deleted.');
		}
		invalidateAll();
	}

	// The order they've been put in, until it's the server's too.
	let order = $state.raw<string[]>();
	const shown = $derived.by(() => {
		const left = pages.filter(({ id }) => id !== gone);
		const place = ({ id }: Page) => order!.indexOf(id);
		return order ? left.toSorted((a, b) => place(a) - place(b)) : left;
	});
	const { send } = saver(
		() => '/shared/order',
		() => order,
		(text) => onproblem(text)
	);
	async function move(id: string, to: number) {
		const now = moved(shown, id, to).map(({ id }) => id);
		order = now;
		await send();
		await invalidateAll();
		if (order === now) order = undefined;
	}
</script>

<div class="popup" popover id="pages">
	<h3>Pages</h3>
	{#each shown as { id, name, favicon, off } (id)}
		{@const href = id === 'home' ? '/' : `/shared?magic=${id}`}
		{@const what = id === 'home' ? 'Home' : name || 'No name'}
		<div class="one lead" out:slide={{ duration: 240 }}>
			<a class="row" class:off {href} aria-current={id === current ? 'page' : undefined}>
				{#if favicon}<img src={favicon} alt="" />{:else}<Icon name={id === 'home' ? 'home' : 'link'} />{/if}
				<span>{what}</span>
				{#if off}<small>Off</small>{/if}
			</a>
			<Grip {what} onmove={(to) => move(id, to)} onpress={() => goto(href)} />
			{#if id !== 'home'}<div class="end"><Delete {what} ondelete={() => remove(id)} /></div>{/if}
		</div>
	{/each}
	<form method="POST" action="/?/make">
		<button class="row new"><Icon name="add" /><span>New page</span></button>
	</form>
</div>

<style>
	/* Out of its button, which is the last in the bar. */
	#pages {
		transform-origin: calc(50% + 95px) 100%;
	}
	@media (max-width: 860px) {
		#pages {
			transform-origin: calc(50% + 22px) 100%;
		}
	}
	a {
		padding-block: 5px;
		color: inherit;
		text-decoration: none;
	}
	.row:hover {
		background: var(--fill);
	}
	.row[aria-current] {
		background: var(--line);
	}
	a > :global(.icon) {
		width: 16px;
		height: 16px;
		color: var(--grey);
	}
	/* Its plus is under the other icons. */
	.new > :global(.icon) {
		margin: 0 2px;
	}
	img {
		width: 16px;
		height: 16px;
		object-fit: contain;
	}
	span {
		flex: 1;
		overflow-wrap: anywhere;
	}
</style>
