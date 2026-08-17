# omdsh-status

English | [中文](README.zh.md)

Which project, which branch, how much has moved — at a glance. This plugin
puts the current conversation's project name and its git state in the
conversation header of the
[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) web GUI's
Work window, just left of the Session log export button:

```
  omdsh-plugins   ⎇ main ↑1 +2 ~3 ?1    export
```

The project name is the title of the workspace the conversation lives in (the
group heading you already read in the sidebar). Beside it: the checked-out
branch, and whichever of ahead/behind, staged, modified, untracked, and
conflicts are non-zero. A clean tree shows the branch alone; conflicts are the
one count drawn in the alarm colour, because a row where every glyph shouts
says nothing. The tooltip carries the full directory, every count in words,
and why the figures are stale when a refresh failed.

## What it adds

| Surface | Where it comes from |
|---|---|
| The readout left of the Session log button in the conversation header | `conversation.session.header.utilities`, ui-conversation's trailing row — `order: -1` keeps it left of the harness's default-order utilities |
| `GET /omdsh-status/status` | `webServer`, behind the same browser-trust fence as the `/api` gateway |

There is no settings namespace. Nothing here needs a person's decision — the
project name is the workspace's own title, the git counts are the working
directory's own state, and the poll cadence is fixed.

## How the readout is assembled

Each half reads from whoever already knows:

- **The browser derives the project name.** The page already holds the live
  workspace and session lists: find the workspace accounting for the current
  session, and its title is the project. Nothing is guessed or stored — the
  lists move, the readout follows.
- **The host runs git.** A browser cannot read `.git`, so the host half
  resolves the session's working directory and runs
  `git --no-optional-locks -C <dir> status --porcelain=v1 --branch`, then
  answers with the parsed counts as JSON. **No path list, no diff, no branch
  graph** ever reaches the browser — only the handful of numbers it draws —
  and the route sits behind the same trust check as `/api`.
- **A chat is not a project.** When a mode system is composed
  (`@omdsh-plugins/omdsh-base` with `@omdsh-plugins/omdsh-chatmode`), a
  conversation it classifies as a chat gets no readout and no poll: its
  workspace is the managed one under the harness's own home, which is a
  directory the harness keeps rather than one anybody chose. The rule is read
  from `sessionModes` rather than re-derived, so the readout and the mode
  switch cannot disagree.

The poll is kept cheap: one directory's git answer is shared across every open
page for two seconds, a visible page re-asks every four seconds, background
tabs ask nothing, and cold sessions resolve their directory through the
cached persistence listing.

## When pieces are missing

- **The directory is not in a repository, git is not installed, or the command
  times out.** The readout shows the project name alone, and the tooltip says
  "not a git repository". None of these are errors — "no git here" is the
  honest answer.
- **No conversation is selected, or it belongs to no workspace.** The readout
  renders nothing; the blank state has no project to name yet.
- **Chat mode.** The readout renders nothing and the poll stops: a chat names
  no project. Switch to Work and both return.
- **No mode system is composed.** Nothing is a chat, so nothing hides — the
  readout behaves exactly as it did before the rule existed. `sessionModes` is
  read on a restricted fiber and never injected, so its absence costs this
  behaviour and nothing else.
- **Code mode has replaced the conversation column with a terminal.** The
  header is gone, so the readout is too — it lives on the header, it does not
  chase windows. Switch back to Work and it returns.

## Install

```sh
dsh plugin --profile web add @omdsh-plugins/omdsh-status
```

Or from a checkout — the form an unpublished build needs:

```sh
pnpm install && pnpm run build
dsh plugin --profile web add "$PWD"
```

Remove it the same way:

```sh
dsh plugin --profile web remove @omdsh-plugins/omdsh-status
```

**Nothing here is a precondition.** Every service either half injects —
`webServer`, `webRuntime`, `sessions` on the host; `slots`, `sessions`,
`workspaces`, `locale` on the page — is a harness service, and the seat
registers through `slots.inject`. The one companion service it reads,
`sessionModes`, is reached on a restricted fiber inside `apply`, so a profile
without a mode system boots normally and simply hides nothing. A profile with
only this plugin installed starts and works: without a git repository it shows
the project name alone, and without a conversation it shows nothing. Removing
it takes the readout, the route, and the poll with it — the harness itself is
untouched.

## Commands

```sh
pnpm install
pnpm run build                                  # tsdown bundles the host and browser halves
pnpm run typecheck
pnpm run test
pnpm run harness:local <path-to-harness-checkout>   # while developing against a checkout
pnpm run harness:npm                                # back to the registry pin before committing
pnpm run check:harness-pin                          # fails while any harness dep is still linked
```

The pure logic (porcelain parsing, project derivation, the chat gate, polling
rules, route behaviour) tests under plain node; the browser-side slot
registration cannot run against a published harness pin because published
packages ship no sources — that half is exercised under `harness:local`.

`tests/git.run.spec.ts` is the one spec that spawns git, in a throwaway
repository it creates itself. It earns the milliseconds: a parser spec cannot
ask whether git accepts the command being run, and the released argv put
`--no-optional-locks` — an option of `git`, not of `git status` — after the
subcommand, so every read exited 129 and every repository read as "no git".

## Known limitations

- **The seat is borrowed.** The readout lives on the conversation header's
  trailing row, which the harness hides while a conversation is still blank
  and which Code mode replaces with a terminal. In both states the readout is
  simply not drawn — it degrades to nothing rather than to something wrong.
- **The counts are a poll, not a stream.** A change shows up on the next poll,
  so the badge can be up to a few seconds behind the index, and a poll that
  fails keeps the previous figures dimmed until one succeeds.
- **"No git" is one wide net.** Git not installed, a repository it refuses to
  touch (dubious ownership), or a `git status` that outlives its timeout all
  read as "not a git repository" — the tooltip does not distinguish them.
