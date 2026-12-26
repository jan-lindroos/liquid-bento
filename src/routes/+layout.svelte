<script lang="ts">
	import { page } from '$app/state';
	import '$lib/look.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>{page.data.site}</title>
	<link rel="icon" href={page.data.favicon ?? '/favicon.svg'} />
</svelte:head>
{@render children()}
<footer><small>© {new Date().getFullYear()} {page.data.site}. All rights reserved.</small></footer>

<style>
	/* The line stays at the bottom of the window, over what's behind it. On a phone it's
	   at the end of the page instead. */
	footer {
		height: var(--footer);
	}
	small {
		position: fixed;
		z-index: 2;
		inset: auto 0 14px;
		pointer-events: none;
		color: var(--grey);
		font-size: 14px;
		line-height: 38px;
		text-align: center;
	}
	@media (max-width: 860px) {
		:global(body) {
			--footer: 52px;
		}
		small {
			position: static;
			display: block;
			line-height: 52px;
		}
	}
</style>
