import { format, today } from '../days';

// What to-dos and deadlines look like, in notes and in tables.
export const tick =
	'<svg viewBox="0 0 20 20"><path d="M6.3 10.3 8.8 12.8 13.7 7.2" pathLength="1" /></svg>';

// A deadline, as it stands today.
export function due(day: string) {
	const away = (Date.parse(day) - Date.parse(today())) / 864e5;
	const near: Record<number, string> = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' };
	const date = format(day, { weekday: 'short', day: 'numeric', month: 'short' });
	const when = away < 0 ? 'late' : away < 2 ? 'soon' : '';
	return `<time datetime="${day}" title="Due ${date}" class="${when}">${near[away] ?? date}</time>`;
}

// A site's favicon is hidden until it turns out to be there.
export const shownOnceThere = (image: HTMLImageElement) =>
	void image.decode().then(
		() => (image.hidden = false),
		() => (image.hidden = true)
	);
