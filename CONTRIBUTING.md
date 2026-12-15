# Running the writing system

Use a Node version supported by [package.json](package.json) and the pinned
version of pnpm. From this directory, run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. Two linked examples come with a new
library. Drafts and attachments are stored in IndexedDB in this browser
profile, specific to the protocol, hostname and port. Clearing site data
can erase them. Removing a draft can leave its attachments in browser storage.
Keep separate originals of important work. The site export does not back up
your editor library.

## Publishing

Open an island and choose **Publish**. Review the slug, title and description,
then confirm. The browser downloads the whole static site. **View** opens the
local publication. **Republish** replaces that island’s last published version.
Editing another draft leaves its published text unchanged. **Unpublish** leaves
it out of the next download. These actions only affect your browser and the
downloaded files. Upload the new site to make the change live.

Treat the entire archive as public, including searchable text and original
media files with their metadata. Review links and permissions before sharing.
External links and embedded players can direct readers to other services.
Serve the extracted contents at the root of your own HTTPS site. Keep the
editor on a separate, trusted origin. Upload only the contents of the ZIP.
To withdraw a writing, replace the old site and clear any cached copies.

The [README](README.md) describes the wider architecture. This distribution
implements a local editor and a static reader. Gated access, payments, accounts,
server storage and cache invalidation require a separate host implementation.
There is no hosted publishing account or API key to configure.

The editor and reader share [theme variables](src/features/writing/writing-tokens.css).
Change them for your publication. Run `pnpm build:reader` after reader changes
during development to refresh the export.

## Checking a change

```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

The browser check opens the built editor, publishes two islands, serves it on a
second local origin and checks both static and interactive reading. Review
the [permissions](NOTICE.md) before redistributing a build.
