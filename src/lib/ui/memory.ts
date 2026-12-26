// What this browser keeps, if it's let to keep anything.
export function recall(key: string) {
	try {
		return localStorage.getItem(key) ?? '';
	} catch {
		return '';
	}
}
export function remember(key: string, what: string) {
	try {
		if (what) localStorage.setItem(key, what);
		else localStorage.removeItem(key);
	} catch {
		// Until the page is closed it's still there.
	}
}
