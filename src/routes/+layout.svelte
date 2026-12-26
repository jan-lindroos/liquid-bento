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
<footer>
	<small>
		© 2026 The <a href="https://github.com/jan-lindroos/liquid-bento">liquid-bento</a> contributors.
		<span>
			Made in
			<svg viewBox="0 0 107 128" aria-hidden="true">
				<path fill="#ff3e00" d="M94.1566,22.8189c-10.4-14.8851-30.94-19.2971-45.7914-9.8348L22.2825,29.6078A29.9234,29.9234,0,0,0,8.7639,49.6506a31.5136,31.5136,0,0,0,3.1076,20.2318A30.0061,30.0061,0,0,0,7.3953,81.0653a31.8886,31.8886,0,0,0,5.4473,24.1157c10.4022,14.8865,30.9423,19.2966,45.7914,9.8348L84.7167,98.3921A29.9177,29.9177,0,0,0,98.2353,78.3493,31.5263,31.5263,0,0,0,95.13,58.117a30,30,0,0,0,4.4743-11.1824,31.88,31.88,0,0,0-5.4473-24.1157" />
				<path fill="#fff" d="M45.8171,106.5815A20.7182,20.7182,0,0,1,23.58,98.3389a19.1739,19.1739,0,0,1-3.2766-14.5025,18.1886,18.1886,0,0,1,.6233-2.4357l.4912-1.4978,1.3363.9815a33.6443,33.6443,0,0,0,10.203,5.0978l.9694.2941-.0893.9675a5.8474,5.8474,0,0,0,1.052,3.8781,6.2389,6.2389,0,0,0,6.6952,2.485,5.7449,5.7449,0,0,0,1.6021-.7041L69.27,76.281a5.4306,5.4306,0,0,0,2.4506-3.631,5.7948,5.7948,0,0,0-.9875-4.3712,6.2436,6.2436,0,0,0-6.6978-2.4864,5.7427,5.7427,0,0,0-1.6.7036l-9.9532,6.3449a19.0329,19.0329,0,0,1-5.2965,2.3259,20.7181,20.7181,0,0,1-22.2368-8.2427,19.1725,19.1725,0,0,1-3.2766-14.5024,17.9885,17.9885,0,0,1,8.13-12.0513L55.8833,23.7472a19.0038,19.0038,0,0,1,5.3-2.3287A20.7182,20.7182,0,0,1,83.42,29.6611a19.1739,19.1739,0,0,1,3.2766,14.5025,18.4,18.4,0,0,1-.6233,2.4357l-.4912,1.4978-1.3356-.98a33.6175,33.6175,0,0,0-10.2037-5.1l-.9694-.2942.0893-.9675a5.8588,5.8588,0,0,0-1.052-3.878,6.2389,6.2389,0,0,0-6.6952-2.485,5.7449,5.7449,0,0,0-1.6021.7041L37.73,51.719a5.4218,5.4218,0,0,0-2.4487,3.63,5.7862,5.7862,0,0,0,.9856,4.3717,6.2437,6.2437,0,0,0,6.6978,2.4864,5.7652,5.7652,0,0,0,1.602-.7041l9.9519-6.3425a18.978,18.978,0,0,1,5.2959-2.3278,20.7181,20.7181,0,0,1,22.2368,8.2427,19.1725,19.1725,0,0,1,3.2766,14.5024,17.9977,17.9977,0,0,1-8.13,12.0532L51.1167,104.2528a19.0038,19.0038,0,0,1-5.3,2.3287" />
			</svg>
			Svelte.
		</span>
	</small>
</footer>

<style>
	/* The line stays at the bottom of the window, over what's behind it. On a phone it's
	   at the end of the page instead. */
	footer {
		height: var(--footer);
	}
	small {
		position: fixed;
		z-index: 2;
		inset: auto 0 20px;
		width: fit-content;
		margin: auto;
		pointer-events: none;
		color: var(--grey);
		font: 400 var(--small);
		line-height: 26px;
		white-space: nowrap;
	}
	/* What's behind it blurs a little, and less and less further out. */
	small::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: -28px -80px -20px;
		background: color-mix(in srgb, var(--bg) 20%, transparent);
		-webkit-backdrop-filter: blur(1.5px);
		backdrop-filter: blur(1.5px);
		-webkit-mask: radial-gradient(closest-side, #000 20%, transparent);
		mask: radial-gradient(closest-side, #000 20%, transparent);
	}
	/* The owner's bar is in the middle, so there it's to the left. */
	@media (min-width: 861px) {
		:global(body:has(.manage)) small {
			margin-left: 20px;
		}
	}
	/* Any narrower and all of it would run into the bar. */
	@media (min-width: 861px) and (max-width: 980px) {
		:global(body:has(.manage)) span {
			display: none;
		}
	}
	svg {
		height: 14px;
		vertical-align: -2px;
	}
	a {
		pointer-events: auto;
		color: inherit;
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
		small::before {
			content: none;
		}
	}
</style>
