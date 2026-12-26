// Days are kept as text, as in 2026-12-21, so that no time zone can move them.
export const add = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export const isDay = (text: unknown): text is string =>
	typeof text === 'string' && /^\d{4}-\d\d-\d\d$/.test(text) && !isNaN(Date.parse(text));

// The one it is here. Swedish dates are written like that.
export const today = () => new Date().toLocaleDateString('sv-SE');
export const monday = (day: string) => add(day, -((new Date(day).getUTCDay() + 6) % 7));
// The month that's some on from a day's, as in 2026-12.
export const month = (day: string, n = 0) =>
	new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + n)).toISOString().slice(0, 7);

export const format = (day: string, options: Intl.DateTimeFormatOptions) =>
	new Date(day).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
// An hour as it's written, from a number such as 9.5.
export const clock = (hour: number) => `${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}`;
