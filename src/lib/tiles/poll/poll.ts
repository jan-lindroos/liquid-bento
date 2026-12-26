import { who } from '../../names';
import type { Poll, Vote } from '../../types';
import { id, line, list } from '../clean';
import type { Kind } from '../kind';

// How long a question or an option can be.
export const most = 300;

// It starts with two options to fill in.
const start: Poll = {
	question: '',
	options: [
		{ id: 'one', text: '' },
		{ id: 'two', text: '' }
	]
};

export const poll: Kind<Poll> = {
	name: 'Poll',
	icon: 'poll',
	least: 3,
	tall: 5,
	by: 'writing',
	start,
	clean({ question, options = start.options, many }) {
		const made: Poll = {
			question: line(question),
			options: list(options, 30).map((option) => ({ id: id(option.id), text: line(option.text) })),
			...(many === true && { many })
		};
		if ([made.question, ...made.options.map(({ text }) => text)].some((text) => text.length > most))
			throw new Error('That’s too long.');
		return made;
	},
	title: ({ question }) => question!,
	blank: ({ options }) => !options.some(({ text }) => text.trim())
};

// What somebody's sent: their name, and which options they choose.
export function vote({ options, many }: Poll, sent: unknown, chosen: unknown): Omit<Vote, 'id'> {
	const name = who(sent);
	if (!Array.isArray(chosen) || (!many && chosen.length > 1)) throw new Error('Only one can be chosen.');
	if (!chosen.every((id) => options.some((one) => one.id === id && one.text.trim())))
		throw new Error('That option has gone.');
	return { name, chosen: options.map(({ id }) => id).filter((id) => chosen.includes(id)) };
}

// The votes that are left when some of the options have gone.
export const left = <T extends Vote>(all: T[], { options }: Poll) =>
	all
		.map((one) => ({ ...one, chosen: one.chosen.filter((id) => options.some((option) => option.id === id)) }))
		.filter(({ chosen }) => chosen.length);
