import { clamp } from '../../page/grid';

// What can be changed about the characters: its name, from what to what, in what steps, and
// what it is otherwise. At no variance they're all the same, and the more there is the more
// go to either end. At no vibrancy it's all black and white.
export const tweaks = {
	variance: { name: 'Variance', min: 0, max: 1, step: 0.01, usual: 0.5 },
	vibrancy: { name: 'Vibrancy', min: 0, max: 1, step: 0.01, usual: 0.5 }
};
// Only those that aren't as usual.
export type Tweaks = Partial<Record<keyof typeof tweaks, number>>;

// From the least ink to the most.
const characters = ' .:+*ox%#@';

// What each video was last drawn with: its darkest and lightest tones, and whether it's dark.
const steady = new WeakMap<object, { ends: number[]; night: boolean }>();

// What the squares are worked out on, kept as a video needs it many times a second.
let small: HTMLCanvasElement | undefined;

// Draws a picture softly, with rows of characters over it: dark ones that get heavier where
// it's dark, or on a dark picture white ones that get heavier where it's light. It covers width
// by height, which are in the screen's own pixels, and scale is how many of those there are to
// one of the page's. Of a video it's the frame that it's at.
export function dither(
	picture: HTMLImageElement | HTMLVideoElement,
	canvas: HTMLCanvasElement,
	{ width, height, scale }: { width: number; height: number; scale: number },
	{ variance = tweaks.variance.usual, vibrancy = tweaks.vibrancy.usual }: Tweaks = {}
) {
	// The picture's in squares this big, and a character is on two of them.
	const step = 4.5 * scale;
	const [columns, rows] = [Math.ceil(width / step), Math.ceil(height / step / 2)];
	small ??= document.createElement('canvas');
	Object.assign(small, { width: columns, height: 2 * rows });
	const cells = small.getContext('2d', { willReadFrequently: true })!;
	const moving = 'videoWidth' in picture;
	const [across, down] = moving
		? [picture.videoWidth, picture.videoHeight]
		: [picture.naturalWidth, picture.naturalHeight];
	const zoom = Math.max(width / across, height / down) / step;
	const [wide, tall] = [across * zoom, down * zoom];
	cells.imageSmoothingQuality = 'high';
	cells.fillStyle = '#fff';
	cells.fillRect(0, 0, columns, 2 * rows);
	cells.drawImage(picture, (width / step - wide) / 2, (height / step - tall) / 2, wide, tall);
	const image = cells.getImageData(0, 0, columns, 2 * rows);
	const { data } = image;

	const light = new Float32Array(columns * rows);
	for (let i = 0; i < data.length; i += 4) {
		const tone = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2];
		const [x, y] = [(i / 4) % columns, Math.floor(i / 4 / columns)];
		light[Math.floor(y / 2) * columns + x] += tone / 2;
		for (let at = i; at < i + 3; at++) data[at] = tone + (data[at] - tone) * 2.6 * vibrancy;
	}
	cells.putImageData(image, 0, 0);

	const sorted = light.toSorted();
	const part = (share: number) => sorted[Math.floor(sorted.length * share)];
	let ends = [part(0.02), part(0.98)];
	let night = part(0.5) < 105;
	// From one frame to the next they only follow slowly, or it would flicker.
	const last = moving && steady.get(picture);
	if (last) {
		ends = ends.map((n, i) => last.ends[i] + (n - last.ends[i]) * 0.08);
		night = part(0.5) < (last.night ? 125 : 85);
	}
	if (moving) steady.set(picture, { ends, night });
	const [least, most] = ends;

	if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
	const context = canvas.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	context.drawImage(small, 0, 0, columns * step, 2 * rows * step);

	// As big as makes each as wide as its square.
	const font = (size: number) => `600 ${size}px ui-monospace, Menlo, Consolas, monospace`;
	context.font = font(100);
	context.font = font((100 * step) / context.measureText('@').width);
	context.textBaseline = 'middle';
	context.fillStyle = night ? 'rgb(255 255 255 / 0.85)' : 'rgb(20 20 20 / 0.62)';
	for (let y = 0; y < rows; y++) {
		let row = '';
		for (let x = 0; x < columns; x++) {
			const tone = clamp((light[y * columns + x] - least) / Math.max(1, most - least), 0, 1);
			const ink = clamp(0.5 + ((night ? tone : 1 - tone) - 0.5) * 2 * variance, 0, 1);
			row += characters[Math.min(characters.length - 1, Math.floor(ink * characters.length))];
		}
		context.fillText(row, 0, (2 * y + 1) * step);
	}
}
