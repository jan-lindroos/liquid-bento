// What a calendar can be coloured in, each from one to another.
export const colours: Record<string, [string, string]> = {
	sunset: ['#ffb02e', '#ff6f91'],
	coral: ['#ff7a59', '#f0506e'],
	violet: ['#a65bea', '#8a3fd6'],
	sky: ['#54b4ff', '#3b7bf0'],
	lagoon: ['#2ec4d6', '#2596e0'],
	mint: ['#2bc492', '#0fa678'],
	meadow: ['#a5cf3b', '#4fae4c'],
	stone: ['#a3a9b8', '#7d8496']
};

// Everyone's own, by their first name alone, so that it's the same wherever they are and however
// much of their name is there.
export const hue = (name: string) => {
	const all = Object.keys(colours);
	const [first] = name.normalize('NFKC').trim().toLowerCase().split(/\s/);
	return all[[...first].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % all.length];
};
export const paint = (name: string) => {
	const [from, to] = colours[name] ?? colours.stone;
	return `--from: ${from}; --to: ${to}`;
};
