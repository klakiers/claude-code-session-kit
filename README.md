# Claude Code Session Kit

[![CI](https://github.com/klakiers/claude-code-session-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/klakiers/claude-code-session-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Two plugins for people who keep several [Claude Code](https://code.claude.com/docs) sessions open and want to tell them apart. Install one or both. They work on macOS, Windows and Linux, with nothing to configure.

![A Claude Code session with a purple prompt border, named cart-total-discount-codes. Under the prompt, the status bar shows the project, its branch, the model, the effort, the context used and the usage limit.](docs/images/demo.svg)

| Plugin | What it does |
| --- | --- |
| [`status-bar`](#status-bar) | Shows the project, branch, model, effort, context and usage limit under the prompt. |
| [`session-label`](#session-label) | Names each new session after your first prompt and gives it a color that matches the project. |

## Install

You need Claude Code 2.1.333 or later, in a terminal, and no other tools. Check with `claude --version`, and update with `claude update`.

Start `claude` and type the line for the plugin you want. For both, run both lines, one at a time:

```
/plugin install status-bar --marketplace klakiers/claude-code-session-kit
```

```
/plugin install session-label --marketplace klakiers/claude-code-session-kit
```

Claude Code asks whether to add the marketplace (this repository): answer `y`. It asks this only once. Then choose where to install: the user scope turns the plugin on in all your projects.

`status-bar` appears at once. `session-label` starts with the next session you open.

## status-bar

```
~/code/shop ⧉ cart · fix-cart-total
Opus 5.6 1M ● High · ctx: 12% · session: 8% (↻ 14:00)
```

| Part | Meaning |
| --- | --- |
| `~/code/shop` | The project, in a color of its own that never changes. Long paths keep their last two folders. |
| `⧉ cart` | The Git worktree, when you are in one. |
| `fix-cart-total` | The Git branch, or a short commit hash when no branch is checked out. |
| `Opus 5.6 1M` | The model and the size of its context window. |
| `● High` | The effort level. It can be missing until your first prompt. |
| `ctx: 12%` | How much of the context window is used. |
| `session: 8% (↻ 14:00)` | How much of your five-hour usage limit is used, and when it resets. Only on Claude subscriptions. |

Both percentages turn yellow at 40% and red at 60%.

If you already have a `statusLine` command in your settings, `status-bar` is shown in its place. Your command comes back when you turn the plugin off.

## session-label

- **Color:** each project has its own color, and a new session starts in the closest one that `/color` offers. Most projects have two close ones, such as blue and cyan. Their sessions take turns, so two in a row look different.
- **Name:** when you send your first prompt, it becomes a short name in the language you wrote it in, such as `payment-retry-queue`. The prompt waits for the name for 4 seconds at most.
- **`/clear`:** the old session keeps its name, so you can find it in `/resume`. The new one gets its own.

Your choices win: it never replaces a name from `/rename` or `--name`, or a color from `/color`. It leaves resumed sessions alone.

You don't need `status-bar` for this. With both installed, the prompt's border matches the project's name in the status bar.

## Privacy

- `status-bar` sends nothing anywhere.
- `session-label` sends the first 2,000 characters of your first prompt to Claude Haiku, through the same Claude account as your session. This counts toward your usage. If no name comes back in time, it uses the first words of your prompt.

Like all Claude Code plugins with code, these run with your user's permissions. The code is short: read [`plugins/`](plugins) before you install.

## Update or remove

`session-kit` is this repository's name as a marketplace. For the other plugin, use `session-label@session-kit`.

To update, run this in your shell, then start a new session:

```sh
claude plugin marketplace update session-kit
claude plugin update status-bar@session-kit
```

To remove:

```sh
claude plugin uninstall status-bar@session-kit
```

To turn a plugin off without removing it, use `/plugin` in a session.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report bugs and ideas in [issues](https://github.com/klakiers/claude-code-session-kit/issues), and find changes in the [changelog](CHANGELOG.md).

## License

[MIT](LICENSE). This is a community project, not affiliated with Anthropic.
