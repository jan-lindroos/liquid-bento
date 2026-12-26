<script lang="ts">
	import Bento from './Bento.svelte';
	import Manage from '../owner/Manage.svelte';
	import type { View } from '../types';

	// A page as anyone sees it, or with all there is to manage it for the owner.
	let { data }: { data: View } = $props();
	let problem = $state('');
</script>

<!-- Each page starts afresh. -->
{#key data.id}
	{#if data.manage}
		<Manage {data} manage={data.manage} />
	{:else}
		{@const { manage, favicon, ...page } = data}
		<Bento {...page} bind:problem />
		<p role="status">{problem}</p>
	{/if}
{/key}

<style>
	p {
		position: fixed;
		z-index: 4;
		right: 24px;
		bottom: 22px;
		margin: 0;
		color: var(--red);
		font: 400 var(--small);
	}
</style>
