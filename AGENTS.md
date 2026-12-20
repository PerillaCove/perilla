# Working on Perilla

Read the [architecture](README.md) and [local workflow](CONTRIBUTING.md).
Inspect Git status first and preserve unrelated edits. Read each file in full
before editing. Use pnpm and a topic branch. Send changes through pull
requests. Commit, push or publish only on explicit instruction.

Keep documents independent of the host. Keep branding, credentials, remote
services, access policies and host-specific embeds out of the shared editor
and article renderer. Perilla keeps writing and media local to the browser.
Publishing, site export and hosted readers belong to separate applications.
Fail visibly when an unsupported block would be lost.

For a behavior change, first demonstrate the failure with a focused test.
Prefer observable writing, reading and data integrity checks. Review appearance
by eye. Run the relevant checks in CONTRIBUTING.md before handing off work.
Keep the README focused on architecture and put setup guidance in CONTRIBUTING.md.

When Perilla is a submodule in the PerillaCove workspace, read the parent
workspace’s `AGENTS.md` before merging. Follow its on-demand sync instructions
to carry the merged Perilla commit into the web app. Skip this step in
standalone checkouts.
