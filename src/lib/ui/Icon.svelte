<script lang="ts">
	import { icons } from './icons';

	let { name }: { name: keyof typeof icons } = $props();
</script>

<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={icons[name]} /></svg>
