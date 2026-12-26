import { backOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';

// For how long something moves, which for those who'd rather it didn't is not at all.
export const lasting = (duration: number) => (prefersReducedMotion.current ? 0 : duration);

// A card runs out of its link like a drop, first wide and then tall, and a little past its size.
export const pour = (_: Element) => ({
	duration: lasting(440),
	css: (t: number) =>
		`opacity: ${Math.min(1, t * 5)}; scale: ${0.6 + 0.4 * backOut(Math.min(1, t * 1.4))} ${0.35 + 0.65 * backOut(t)}`
});
