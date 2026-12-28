import type { EngineInterface, Register } from 'claude-code'

import { toNext, toShades } from './color'
import { fromReply, SYSTEM, toName, toRequest } from './name'
import { findProject } from './project'
import { readName } from './transcript'

/** The first prompt waits for its name, so this caps the delay. */
const NAME_TIMEOUT_MS = 4000

const proposeName = async ($: EngineInterface, prompt: string): Promise<string> => {
  const reply = await $.model
    .complete({
      model: 'haiku',
      system: SYSTEM,
      prompt: toRequest(prompt),
      maxTokens: 300,
      effort: 'low',
      timeoutMs: NAME_TIMEOUT_MS,
    })
    .catch(() => undefined)

  return (reply?.isAnswered && fromReply(reply.text)) || toName(prompt)
}

const pickColor = async ($: EngineInterface): Promise<string> => {
  const { label, rgb } = await findProject($)
  const key = `lastColor:${label}`
  const color = toNext(toShades(rgb), await $.store.get(key))
  await $.store.set(key, color)

  return color
}

type ColorState = {
  isInteractive: boolean
  /** True once the session has a color of its own or the person's `/color`. */
  hasColor: boolean
  isDue: boolean
}

const giveColor = async ($: EngineInterface, state: ColorState): Promise<void> => {
  if (!state.isDue || !state.isInteractive) {
    return
  }

  state.isDue = false

  try {
    const color = await pickColor($)

    if (!state.hasColor) {
      await $.command.run({ command: 'color', args: color })
    }
  } catch {
    // Refused after an interrupted turn: the next turn's end tries again.
    state.isDue = true
  }
}

export const register: Register = on => {
  const color: ColorState = { isInteractive: false, hasColor: false, isDue: false }
  /** True from a start or `/clear` until the first prompt; never after a resume. */
  let isFresh = false
  /** A name that came through a clear all the same: it is replaced. */
  let carriedName: string | undefined
  let hasName = false

  on('session.start', ($, e, next) => {
    color.isInteractive = e.isInteractive

    return next(e)
  })

  on('classic.SessionStart', ($, e, next) => {
    if (e.source !== 'compact') {
      isFresh = e.source === 'startup' || e.source === 'clear'
      carriedName = e.source === 'clear' ? e.session_title : undefined
      hasName = false
      color.hasColor = false
      color.isDue = isFresh
      // A command is refused inside this hook, which the start waits on.
      $.clock.after(0, () => void giveColor($, color))
    }

    return next(e)
  })

  // A bare `/clear` hands its name on to the new session. Given a name, it puts
  // that on the session it leaves, and the new one starts without any.
  on('command.run', { command: 'clear' }, async ($, e, next) => {
    const name = e.args.trim() === '' ? await readName($).catch(() => '') : ''

    return next(name === '' ? e : { ...e, args: name })
  })

  on('command.run', { command: 'rename' }, ($, e, next) => {
    hasName = true

    return next(e)
  })

  on('command.run', { command: 'color' }, ($, e, next) => {
    color.hasColor = true

    return next(e)
  })

  on('classic.UserPromptSubmit', async ($, e, next) => {
    const isTyped = e.source === undefined || e.source === 'user'

    if (!color.isInteractive || !isFresh || !isTyped) {
      return next(e)
    }

    isFresh = false
    const title = e.session_title

    if (hasName || (title !== undefined && title !== carriedName)) {
      return next(e)
    }

    const [result, name] = await Promise.all([next(e), proposeName($, e.prompt)])

    if (name === '' || result.block !== undefined || result.sessionTitle !== undefined) {
      return result
    }

    return { ...result, sessionTitle: name }
  })

  on('session.state', ($, e, next) => {
    if (e.status === 'idle') {
      void giveColor($, color)
    }

    return next(e)
  })
}
