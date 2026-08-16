/**
 * Package-owned invariant companion for `@omdsh-plugins/omdsh-status`.
 * @module @omdsh-plugins/omdsh-status/invariant
 */

import type { Context } from '@deepseek-ai/cordis'
import type { InvariantInstaller } from '@deepseek-ai/dsh-invariants'

const PACKAGE_NAME = '@omdsh-plugins/omdsh-status'

/** Cordis companion plugin name. */
export const name = 'omdsh-status-invariant'
/** Service required before the companion can reserve package ownership. */
export const inject = ['invariants']

/**
 * No runtime invariant.
 *
 * This package stores nothing: the browser half derives the project name from
 * the live workspace list, and the host half derives the git counts from the
 * working directory itself on every poll. There is no cross-plugin
 * consistency rule an invariant could watch, and the parsing — the part that
 * could actually be wrong — is asserted directly by this package's own specs.
 */
const install: InvariantInstaller = () => {}

/**
 * Register this package's invariant companion.
 * @param ctx - Cordis context carrying the invariant service.
 * @returns the installed registration's disposer after setup succeeds.
 */
export const apply = (ctx: Context): Promise<() => void> =>
  Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install))
