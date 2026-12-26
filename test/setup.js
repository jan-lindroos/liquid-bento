// Stands in for what Vite does, so that Node's own test runner can read the code as it is.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const lib = new URL('../src/lib/', import.meta.url).href;
const made = {
	'$env/dynamic/private': 'export const { env } = process',
	'$app/environment': 'export const dev = false'
};

registerHooks({
	resolve(name, context, next) {
		if (made[name]) return { url: `data:text/javascript,${made[name]}`, shortCircuit: true };
		const path = name.replace(/^\$lib\//, lib);
		try {
			return next(path, context);
		} catch (problem) {
			if (path.startsWith('.') || path.startsWith(lib)) return next(`${path}.ts`, context);
			throw problem;
		}
	},
	load(url, context, next) {
		if (!url.endsWith('?raw')) return next(url, context);
		const text = readFileSync(new URL(url.slice(0, -4)), 'utf8');
		return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true };
	}
});
