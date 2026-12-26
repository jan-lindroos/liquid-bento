<script lang="ts">
	import Page from '$lib/page/Page.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<!-- A magic link is for its reader, not for search engines. -->
	<meta name="robots" content="noindex" />
</svelte:head>

<Page {data} />
