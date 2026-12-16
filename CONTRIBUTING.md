# Working on Perilla

Perilla keeps drafts and attachments in your browser. You can write, search,
connect islands and follow references without a publishing account or a server
for your writing. The shared article renderer can also serve a separate host.
Perilla has no publishing or site export.

## Run locally

Use a Node version supported by [package.json](package.json) and the pinned
version of pnpm.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. A new library starts with two connected
examples. Return to the same browser profile, protocol, hostname and port to
reopen your library. Keep a separate copy of important work. Clearing site
data can erase your writing, and deleting a draft can leave attachments in
the browser.

If you used an earlier version to export a site, this editor leaves those
snapshots alone. Only the site operator can take down files already hosted.

## Contribute

Fork the repository and open a pull request against `main`. The maintainer
decides which changes to merge after the checks pass. Use sample content in
reports and tests. Leave personal drafts, media and browser data out of Git.

```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

Read the [architecture](README.md) and [permissions](NOTICE.md) before
redistributing a build.
