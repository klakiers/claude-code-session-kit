import type { Register } from 'claude-code'

import { type Effort, fromLogo, toLines } from './line'
import { findProject } from './project'

/** Catches what no event tells of, such as a branch switched in another window. */
const REFRESH_MS = 10_000

const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']

export const register: Register = on => {
  /** Unknown until the logo, `/effort` or the first request names it. */
  let effort: Effort | undefined
  let logo = ''

  on('session.start', async ($, e, next) => {
    const result = await next(e)

    if (e.isInteractive) {
      $.clock.every(REFRESH_MS, () => $.ui.invalidate('ui.render'))
    }

    return result
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const [project, model, usage, now] = await Promise.all([
      findProject($),
      $.session.model(),
      $.session.usage(),
      $.clock.now(),
    ])
    const text = toLines({ project, model, effort, usage, now })

    return next({ ...e, props: { ...e.props, text } })
  })

  on('session.measure', ($, e, next) => {
    $.ui.invalidate('ui.render')

    return next(e)
  })

  // The logo is the one place that names the effort before the first request. It
  // is redrawn with old text too, so only a change in it counts.
  on('ui.render', { component: 'Welcome' }, ($, e, next) => {
    if (e.props.isLive && e.props.model !== logo) {
      logo = e.props.model
      effort = fromLogo(logo) ?? effort
      $.ui.invalidate('ui.render')
    }

    return next(e)
  })

  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const result = await next(e)
    const level = e.args.trim()

    if (LEVELS.includes(level)) {
      effort = level
      $.ui.invalidate('ui.render')
    }

    return result
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined && e.effort !== effort) {
      effort = e.effort
      $.ui.invalidate('ui.render')
    }

    return yield* next(e)
  })
}
