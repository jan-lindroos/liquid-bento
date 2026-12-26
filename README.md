# liquid-bento

Bento grids of tiles, shared by link. A page is a grid of notes, tables, polls, calendars, and pictures or videos. You drag tiles about, resize them and write in them where they are, and everyone who has the page open sees it as it happens. There are no accounts. Who can do what depends on the link they came by.

It's one small Node server, built with SvelteKit. It has no database, and everything is kept in one folder.

## Try it

You need Node 24 or later.

```sh
npm install
npm run dev
```

Open http://localhost:5173 once, and the owner's link is printed in the terminal. Open that in your browser and you can change the site. What you change is kept in `data/`, which git leaves out.

```sh
npm test         # the logic, what the server accepts, and who can do what
npm run check    # types
npm run build    # into build/
```

To run what you've built:

```sh
ORIGIN=http://localhost:3000 BODY_SIZE_LIMIT=51M node build
```

## The links

| Link | What it lets somebody do |
| --- | --- |
| `/` | See the main page. Only the owner can change it. |
| `/admin?magic=<key>` | The owner's link. It opens the site as its owner in that browser for a year. The owner can change every page, make and delete pages, add calendars and delete any tile. |
| `/shared?magic=<id>` | A page's own link. Anyone who has it can see the page. Unless the page is fixed they can also move and change its tiles and add new ones, though not calendars. They can only delete tiles that guests added. |

A new page is fixed, so its link is only for reading until you change that in its settings. A page can also be turned off, and then its link leads nowhere. Anyone who can see a page can vote in its polls and say when they're free, whether or not it's fixed. Names there are only what people type, so anybody can go by any name.

Treat the owner's link as a password. For a new one, stop the server, take the `key` line out of `site.yaml` and start it again. The old link then stops working, and so does every browser that was let in by it.

## Calendars

A calendar tile shows events from iCal addresses, which Google, Apple and Outlook calendars all have. Only the owner can add one or see its addresses. Each calendar shows either when it's busy or what's on as well. A calendar tile can also be a heatmap, where people put in when they're free.

## Settings

Everything about the pages is set on the site. The server takes these from the environment, and all of them are optional.

| Variable | What it's for | Without it |
| --- | --- | --- |
| `ORIGIN` | The site's address, such as `https://example.org`. Set it wherever the built server runs. | It's taken to be on https at whatever host was asked for, so signing in doesn't work over plain http. |
| `ALIASES` | Other hosts that lead to `ORIGIN`, with commas between them. | None |
| `DATA_DIR` | Where everything's kept. | `data`, or `/data` in Docker |
| `TZ` | The time zone that calendars are shown in, such as `Europe/London`. | The server's own, which is UTC in Docker |
| `PORT` | What the server listens on. | `3000` |
| `ADDRESS_HEADER` | The header that your proxy puts a visitor's address in. How much anyone can send in a minute is limited by address, so behind a proxy everyone shares one limit without it. Only set it if there is a proxy, as anyone could make it up otherwise. | The address that's connected |
| `BODY_SIZE_LIMIT` | The biggest upload. Videos can be up to 50 MB, so it has to be a little over that. | `512K`, or `51M` in Docker |

## Deploy it

### With Docker

```sh
docker build -t liquid-bento .
docker run -d --name bento -p 3000:3000 -v bento:/data -e ORIGIN=http://localhost:3000 liquid-bento
docker logs bento    # has the owner's link
```

On a server, put it behind something that does https and set `ORIGIN` to the address people use. Run only one of it, as pages are kept in a file and changes go out from memory.

### With Fly

```sh
cp fly.example.toml fly.toml    # then put your app's name in it, twice
fly apps create <name>
fly volumes create data --size 1
npm run deploy                  # ends with the owner's link
```

## What's kept, and backing it up

All of it is in `DATA_DIR`: `site.yaml` has the pages, the votes and the owner's key, and `pictures/` has what's been uploaded. Copy that folder to back the site up, and put it back to restore it. `site.yaml` is only ever replaced whole, so it can be copied while the server runs. Keep the copy private, as it has the owner's key and your calendars' addresses in it.

You can also edit `site.yaml` by hand. The server reads it again once it's changed.

## How the code is laid out

- `src/lib/tiles` has a folder for each kind of tile
- `src/lib/page` has the grid, and what keeps everyone's in step
- `src/lib/owner` has the owner's settings
- `src/lib/ui` has the small parts that the others share
- `src/lib/server` keeps, checks and sends everything
- `src/routes` has the addresses

To add a kind of tile, make a folder for it in `tiles` with what it is and how it's drawn. Then add its type to `types.ts`, its line to `tiles/kinds.ts` and its component to `tiles/Tile.svelte`. The server and the menu of new tiles take it from there.

## Licence

The code is under the [MIT licence](LICENSE). The font, Timeless Sans, isn't. It's in `src/lib/fonts` under [its own licence](src/lib/fonts/LICENSE.txt), which lets it be shared as a part of this project but not on its own, changed, renamed or sold.
