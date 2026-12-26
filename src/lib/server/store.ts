import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { env } from '$env/dynamic/private';
import { parse, stringify } from 'yaml';
import type { Tile, Times, Votes } from '$lib/types';
import start from './start.yaml?raw';

// A page of tiles. The main one's id is home, and any other's is the end of its magic link,
// /shared?magic=<id>, so it's long and random. Anyone with the link can change the page,
// along with the owner, unless it's fixed, and one that's off is no page.
export type Page = {
	id: string;
	name: string;
	// The address of a picture that was uploaded, or it has the site's own.
	favicon?: string;
	fixed?: boolean;
	off?: boolean;
	tiles: Tile[];
	// What people have put in its heatmaps.
	times?: Times[];
	// And who's chosen what in its polls.
	votes?: Votes[];
};
type Site = {
	// What the owner's magic link ends in.
	key?: string;
	pages: Page[];
};

// Everything that can be changed is in one file that outlives a deploy. On Fly it's on a
// volume, and locally in data/, which git leaves out. Until there is one it's as in
// start.yaml.
export const folder = () => env.DATA_DIR || 'data';
const file = () => join(folder(), 'site.yaml');

// Only read again once it's changed, here or by hand.
let kept: { at?: number; site: Site } | undefined;
export function read(): Readonly<Site> {
	const at = statSync(file(), { throwIfNoEntry: false })?.mtimeMs;
	if (!kept || kept.at !== at)
		try {
			kept = { at, site: parse(at === undefined ? start : readFileSync(file(), 'utf8')) };
		} catch (problem) {
			// After its first line this goes on to what's written there, which may be a secret.
			throw new Error((problem as Error).message.split('\n')[0]);
		}
	return kept.site;
}

// All of an edit is made, or if it throws nothing. It's written beside the file first, so
// that a crash can't leave half of it.
export function change(edit: (site: Site) => void) {
	const site = structuredClone(read()) as Site;
	edit(site);
	mkdirSync(folder(), { recursive: true });
	writeFileSync(`${file()}.new`, stringify(site), { mode: 0o600, flush: true });
	renameSync(`${file()}.new`, file());
	kept = { at: statSync(file()).mtimeMs, site };
}
