# Contributing

Bug reports and pull requests are welcome. For a larger change, open an issue first so we can agree on it.

## Set up

You need [Claude Code](https://code.claude.com/docs) 2.1.333 or later and Node.js 20 or later. There is nothing to install or build.

```sh
git clone https://github.com/klakiers/claude-code-session-kit
cd claude-code-session-kit
claude --plugin-dir plugins/status-bar --plugin-dir plugins/session-label
```

The last command starts a session with both plugins loaded from your working copy. Saving a file reloads them.

## Check your change

```sh
claude plugin validate --strict plugins/status-bar
claude plugin validate --strict plugins/session-label
claude plugin test plugins/status-bar
claude plugin test plugins/session-label
node scripts/sync-shared.mjs --check
```

`validate` also checks types. CI runs the same commands on Linux, macOS and Windows.

## Code both plugins share

Each plugin is installed on its own, so neither can import from the other. `project.ts`, which finds the project and its color, is in both. Edit the one in `plugins/status-bar/hooks/`, then copy it over:

```sh
node scripts/sync-shared.mjs
```

## Pull requests

- Keep a pull request to one change, and add a test for it.
- Add a line to `CHANGELOG.md` under `## [Unreleased]`.
- Don't use shell commands or Unix-only paths: the plugins must work the same on every system.
