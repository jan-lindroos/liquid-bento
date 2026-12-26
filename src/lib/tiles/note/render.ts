import { Marked, Parser, TextRenderer, type Token, type Tokens } from 'marked';
import { icons } from '../../ui/icons';
import { due, tick } from '../../ui/marks';
import type { File, Note } from '../../types';

const sign = (text: string) => text.replace(/[&"<>]/g, (one) => `&#${one.charCodeAt(0)};`);

// What goes into another file.
const into = (name: string, text: string) =>
	`<button data-to="${sign(name)}"><svg class="icon" viewBox="0 0 24 24"><path d="${icons.note}" /></svg><span>${text}</span></button>`;

const marked = new Marked({
	extensions: [
		{
			name: 'due',
			level: 'inline',
			start: (text) => text.search(/\(due \d/),
			tokenizer(text) {
				const [raw, day] = /^\(due (\d{4}-\d\d-\d\d)\)/.exec(text) ?? [];
				if (raw) return { type: 'due', raw, day };
			},
			renderer: ({ day }) => due(day)
		}
	],
	renderer: {
		link({ href, tokens, file, icon, sure }: Tokens.Link & { file?: string; icon?: string; sure?: boolean }) {
			const text = this.parser.parseInline(tokens);
			if (file) return into(file, text);
			if (!href) return text;
			if (!icon) return false;
			// Joined to the first word, so that a line doesn't end between them. One that's
			// only a guess is hidden until it turns out to be there.
			const image = `<img class="favicon" src="${sign(icon)}" alt="" referrerpolicy="no-referrer"${sure ? '' : ' hidden'}>`;
			return `<a href="${sign(href)}"><span class="stuck">${image}&NoBreak;</span>${text}</a>`;
		},
		// A to-do is a checkbox and its text, in a label so that either can be
		// clicked.
		listitem({ task, checked, tokens }) {
			if (!task) return false;
			const written = (all: Token[] = []) => all.filter((token) => token.type !== 'checkbox');
			const [first, ...rest] = written(tokens);
			const text = this.parser.parseInline(written((first as Tokens.Text | undefined)?.tokens));
			const box = `<input class="ring" type="checkbox"${checked ? ' checked' : ''}>`;
			return `<li><label>${box}${tick}<span>${text}</span></label>${this.parser.parse(rest)}</li>`;
		}
	}
});

// Where a link to another file of the same note goes, such as to Papers.md.
function other(href: string) {
	try {
		const name = decodeURI(href);
		if (/^[^/#?:]+\.md$/i.test(name)) return name;
	} catch {
		// It isn't an address, so it leads nowhere.
	}
}

// Anyone can write one, so HTML in it is only text, and a link can't be a script.
function read({ name, text }: File, favicons: Record<string, string>) {
	const tokens = marked.lexer(text.trim());
	const links: string[] = [];
	marked.walkTokens(tokens, (token) => {
		if (token.type === 'html') token.text = token.text.replaceAll('<', '&lt;');
		if (token.type !== 'link' && token.type !== 'image') return;
		const file = token.type === 'link' && other(token.href);
		if (file) {
			(token as Tokens.Generic).file = file;
			links.push(file);
			return;
		}
		if (!/^(https?:|mailto:|tel:|[/#?])/i.test(token.href)) token.href = '';
		const url = token.type === 'link' && URL.parse(token.href);
		if (url && url.protocol === 'https:' && !token.tokens?.some(({ type }) => type === 'image')) {
			// A site can be called constructor, which every object has.
			const sure = Object.hasOwn(favicons, url.hostname);
			Object.assign(token, { sure, icon: sure ? favicons[url.hostname] : `${url.origin}/favicon.ico` });
		}
	});
	// A file's title is the heading it starts with, or else its name.
	const heading = tokens[0]?.type === 'heading' && (tokens.shift() as Tokens.Heading);
	// A deadline is only one in the text, and in a title it's as it was written.
	if (heading)
		marked.walkTokens(heading.tokens, (token) => {
			if (token.type === 'due') Object.assign(token, { type: 'text', text: token.raw });
		});
	const title = heading
		? new Parser().parseInline(heading.tokens, new TextRenderer())
		: name.replace(/\.md$/i, '');
	return { title, links, html: marked.parser(tokens) };
}

// Turns the files of a note into HTML. The first is the one that's shown first, and those no
// link leads to are listed at the end of it.
export function render(files: File[], icons: Record<string, string> = {}): Note[] {
	const all = files.map((file) => {
		try {
			return { ...file, ...read(file, icons) };
		} catch {
			// It's got too much in itself to be read, so it's shown as it was written.
			return { ...file, title: file.name, links: [], html: `<p>${sign(file.text)}</p>` };
		}
	});
	const reached = new Set([files[0].name]);
	for (const name of reached)
		for (const link of all.find((one) => one.name === name)?.links ?? []) reached.add(link);
	const rest = all.filter(({ name }) => !reached.has(name));
	if (rest.length) all[0].html += `<p>${rest.map(({ name, title }) => into(name, sign(title))).join(' ')}</p>`;
	return all.map(({ links, ...note }, n) => (n ? note : { ...note, icons }));
}
