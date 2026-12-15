# Working on the writing system

Read the [architecture](README.md) and [local workflow](CONTRIBUTING.md).
Inspect Git status first and preserve unrelated edits. Read each file in full
before editing. Use pnpm and a topic branch. Send changes through pull
requests. Commit, push or publish only on explicit instruction.

Keep documents independent of the host. Keep branding, credentials, remote
services, access policies and host-specific embeds out of the shared editor
and article renderer. A local installation must work with its own storage.
An export must include only selected writings and their referenced media.
Fail visibly when an unsupported block would be lost.

For a behavior change, first demonstrate the failure with a focused test.
Prefer observable writing, reading and data integrity checks. Review appearance
by eye. Run the relevant checks in CONTRIBUTING.md before handing off work.
Keep the README focused on architecture and put setup guidance in CONTRIBUTING.md.
