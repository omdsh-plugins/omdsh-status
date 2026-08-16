# omdsh-status

English | [中文](README.zh.md)

Which project, which branch, how much has moved — at a glance. This plugin puts
the current conversation's project name and its git state at the far right of
the conversation header in the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
web GUI's Work window:

```
 export    omdsh-plugins   ⎇ main ↑1 +2 ~3 ?1
```

The project name is the title of the workspace the conversation lives in (the
group heading you already read in the sidebar). Beside it: the checked-out
branch, and whichever of ahead/behind, staged, modified, untracked, and
conflicts are non-zero. A clean tree shows the branch alone; conflicts are the
one count drawn in the alarm colour, because a row where every glyph shouts
says nothing. The tooltip carries the full directory, every count in words,
and why the figures are stale when a refresh failed.

## What it provides

| Surface | Where it comes from |
|---|---|
| The readout at the right edge of the conversation header | `conversation.session.header.utilities`, ui-conversation's trailing row — `order: 100` keeps it rightmost |
| `GET /omdsh-status/status` | `webServer`, behind the same browser-trust fence as the `/api` gateway |

There is no settings namespace. Nothing here needs a person's decision — the
project name is the workspace's own title, the git counts are the working
directory's own state, and the poll cadence is fixed.

## Where the readout comes from

Each half reads from whoever already knows:

- **The browser derives the project name.** The page already holds the live
  workspace and session lists: find the workspace accounting for the current
  session, and its title is the project. Nothing is guessed or stored — the
  lists move, the readout follows.
- **The host runs git.** A browser cannot read `.git`, so the host half
  resolves the session's working directory and runs
  `git status --porcelain=v1 --branch --no-optional-locks`, then answers with
  the parsed counts as JSON. **No path list, no diff, no branch graph** ever
  reaches the browser — only the handful of numbers it draws — and the route
  sits behind the same trust check as `/api`.

The poll is kept cheap: one directory's git answer is shared across every open
page for two seconds, a visible page re-asks every four seconds, background
tabs ask nothing, and cold sessions resolve their directory through the
cached persistence listing.

### When pieces are missing

- **The directory is not in a repository, git is not installed, or the command
  times out.** The readout shows the project name alone, and the tooltip says
  "not a git repository". None of these are errors — "no git here" is the
  honest answer.
- **No conversation is selected, or it belongs to no workspace.** The readout
  renders nothing; the blank state has no project to name yet.
- **Code mode has replaced the conversation column with a terminal.** The
  header is gone, so the readout is too — it lives on the header, it does not
  chase windows. Switch back to Work and it returns.

Every service either half injects — `webServer`, `webRuntime`, `sessions` on
the host; `slots`, `sessions`, `workspaces`, `locale` on the page — is a
harness service, and the seat registers through `slots.inject`. No plugin in
the collection is a prerequisite: a profile with only this one installed
starts and works.

## Installation

```sh
dsh plugin --profile web add github:omdsh-plugins/omdsh-status
```

Refresh the page. Removing it takes the readout, the route, and the poll with
it — the harness itself is untouched.

## Development

```sh
pnpm install
pnpm run build && pnpm run typecheck && pnpm test
pnpm run harness:local <path-to-harness-checkout>   # while developing against a checkout
pnpm run harness:npm                                # back to the registry pin before committing
```

The pure logic (porcelain parsing, project derivation, polling rules, route
behaviour) tests under plain node; the browser-side slot registration cannot
run against a published harness pin because published packages ship no
sources — that half is exercised under `harness:local`.
