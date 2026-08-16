/**
 * The badge's copy, in the two languages this plugin ships.
 *
 * One namespace named for the package, because a namespace has one owner and
 * a second dictionary under a taken name throws at activation and takes the
 * whole plugin down with it.
 * @module @omdsh-plugins/omdsh-status/src/client/locales
 */

/** Simplified Chinese dictionary (the key-set source of truth). */
export const zh = {
  'aria': '项目状态',
  'loading': '正在读取 git 状态…',
  'failed': '刷新失败：{reason}',
  'nogit': '不是 git 仓库',
  'branch': '分支 {branch}',
  'detached': '分离头指针',
  'ahead': '领先 {count}',
  'behind': '落后 {count}',
  'staged': '已暂存 {count}',
  'modified': '已修改 {count}',
  'untracked': '未跟踪 {count}',
  'conflicts': '冲突 {count}',
  'clean': '工作区干净',
} satisfies Record<string, string>

/** The status namespace key union. */
export type StatusKey = keyof typeof zh

/** English dictionary, checked complete against the zh key set. */
export const en = {
  'aria': 'Project status',
  'loading': 'reading git status…',
  'failed': 'refresh failed: {reason}',
  'nogit': 'not a git repository',
  'branch': 'branch {branch}',
  'detached': 'detached HEAD',
  'ahead': '{count} ahead',
  'behind': '{count} behind',
  'staged': '{count} staged',
  'modified': '{count} modified',
  'untracked': '{count} untracked',
  'conflicts': '{count} conflicts',
  'clean': 'working tree clean',
} satisfies Record<StatusKey, string>
