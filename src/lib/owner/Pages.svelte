<script lang="ts">
	import { slide } from 'svelte/transition';
	import { goto, invalidateAll } from '$app/navigation';
	import Delete from '$lib/ui/Delete.svelte';
	import Icon from '$lib/ui/Icon.svelte';

	type Page = { id: string; name: string; favicon?: string; off: boolean };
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
</script>

<div class="popup" popover id="pages">
	{#each pages.filter(({ id }) => id !== gone) as { id, name, favicon, off } (id)}
		<div class="page one" out:slide={{ duration: 240 }}>
			<a class="row" class:off href={id === 'home' ? '/' : `/shared?magic=${id}`} aria-current={id === current ? 'page' : undefined}>
				{#if favicon}<img src={favicon} alt="" />{:else}<Icon name={id === 'home' ? 'home' : 'link'} />{/if}
				<span>{id === 'home' ? 'Home' : name || 'No name'}</span>
				{#if off}<small>Off</small>{/if}
			</a>
			{#if id !== 'home'}
				<div class="end"><Delete what={name || 'No name'} ondelete={() => remove(id)} /></div>
			{/if}
		</div>
	{/each}
	<form method="POST" action="/?/make">
		<button class="row off"><Icon name="add" /><span>New page</span></button>
	</form>
</div>

<style>
	#pages {
		inset: auto auto 60px 14px;
		width: min(220px, 100vw - 32px);
		transform-origin: 19px 100%;
	}
	.row {
		padding-block: 6px;
		color: inherit;
		font-weight: 500;
		text-decoration: none;
	}
	.row:hover {
		background: var(--fill);
	}
	.row[aria-current] {
		background: var(--line);
	}
	.row > :global(.icon) {
		width: 16px;
		height: 16px;
		color: var(--grey);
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
	.off {
		color: var(--grey);
	}
	@media (max-width: 860px) {
		#pages {
			bottom: 68px;
			left: 16px;
		}
	}
</style>
