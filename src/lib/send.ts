const lost = 'There’s no connection.';

// Sends what's been changed a moment later. One goes after another, so that the last is what
// stays, and what's waiting is sent when the page is left.
export function saver(to: () => string, what: () => unknown, problem: (text: string) => void) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let sending = Promise.resolve();
	function send() {
		clearTimeout(timer);
		timer = undefined;
		const [path, body] = [to(), JSON.stringify(what())];
		sending = sending
			.then(() => fetch(path, { method: 'PUT', body, keepalive: true }))
			.then(async (answer) => problem(answer.ok ? '' : `Not saved. ${await answer.text()}`))
			.catch(() => problem(`Not saved. ${lost}`));
		return sending;
	}
	return {
		send,
		soon() {
			clearTimeout(timer);
			timer = setTimeout(send, 600);
		},
		flush: () => timer && send()
	};
}

// Sends what somebody's put in by their name, one after another, and gives what everyone has.
export function teller<T>(problem: (text: string) => void) {
	let sending = Promise.resolve();
	return (path: string, what: object, done: (all: T) => void) => {
		const body = JSON.stringify(what);
		return (sending = sending.then(async () => {
			try {
				const headers = { 'content-type': 'application/json' };
				const answer = await fetch(path, { method: 'POST', headers, body, keepalive: true });
				if (!answer.ok) throw new Error(await answer.text());
				done(await answer.json());
				problem('');
			} catch (wrong) {
				problem(wrong instanceof TypeError ? `Not saved. ${lost}` : (wrong as Error).message);
			}
		}));
	};
}

// Asks for something, or says why there's no answer.
export async function ask<T>(path: string, what: unknown): Promise<T> {
	const answer = await fetch(path, { method: 'POST', body: JSON.stringify(what) }).catch(() => undefined);
	if (!answer?.ok) throw new Error(answer ? await answer.text() : lost);
	return answer.json();
}

// Uploads a picture or video, and gives the address it's then at.
export async function upload(path: string, file: Blob): Promise<string> {
	const answer = await fetch(path, { method: 'PUT', body: file });
	if (!answer.ok) throw new Error(await answer.text());
	return answer.json();
}
