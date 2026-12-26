import { clamp } from '../../page/grid';
import type { Media } from '../../types';
import { link, upload } from '../clean';
import type { Kind } from '../kind';
import { tweaks, type Tweaks } from './dither';

// How the characters are drawn, within what's possible, or nothing if it's all as usual.
function tweaked(sent: unknown) {
	const kept = Object.entries(tweaks).flatMap(([what, { min, max, usual }]) => {
		const n = (sent as Record<string, unknown> | undefined)?.[what];
		if (!Number.isFinite(n)) return [];
		const near = clamp(n as number, min, max);
		return near === usual ? [] : [[what, near]];
	});
	return kept.length ? (Object.fromEntries(kept) as Tweaks) : undefined;
}

// A picture or a video that's been uploaded.
export const media: Kind<Media> = {
	name: 'Picture or video',
	icon: 'picture',
	least: 3,
	clean: ({ picture, to, dots, tweaks }, { uploads }) => ({
		picture: upload(picture, uploads()),
		to: link(to),
		dots: dots === true || undefined,
		tweaks: tweaked(tweaks)
	}),
	title: () => 'the picture',
	blank: ({ picture }) => !picture
};
