import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'

import { toNext, toShades } from '../hooks/color'
import { fromReply, toName } from '../hooks/name'
import { toRgb } from '../hooks/project'
import { findName } from '../hooks/transcript'

const USAGE = {
  input_tokens: 1,
  output_tokens: 1,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
}

/** A folder whose color has two shades: green, then yellow. */
const ROOT = '/srv/code/blog'
const SHADES = toShades(toRgb('…/code/blog'))

const toTitleLine = (customTitle: string): string =>
  `${JSON.stringify({ type: 'custom-title', customTitle, sessionId: 's' })}\n`

type Session = {
  clock: MockClock
  /** The slash commands that ran. */
  ran: string[]
  /** What the model answers when asked for a name. */
  reply: string
  /** How many commands to refuse before one runs. */
  refusals: number
  transcript: string
}

/** Stands for the engine. A test changes the session it answers from. */
const engine = (on: On): Session => {
  mock.store(on)
  mock.env(on, { HOME: '/home/ann' })
  const session: Session = {
    clock: mock.clock(on),
    ran: [],
    reply: '<name>new-topic</name>',
    refusals: 0,
    transcript: '',
  }
  on('session.root', () => ({ value: ROOT }))
  on('session.cwd', () => ({ value: ROOT }))
  on('session.info', () => ({ value: { transcriptPath: '/s.jsonl' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.state', (_, e) => ({ status: e.status }))
  on('vcs.detect', () => null)
  on('fs.stat', () => ({
    value: { kind: 'file', size: session.transcript.length, mtimeMs: 0, isLink: false, version: 1 },
  }))
  on('fs.read', (_, e) => {
    const { offset = 0, length = session.transcript.length } = e

    return { value: session.transcript.slice(offset, offset + length) }
  })
  on('classic.SessionStart', () => ({}))
  on('classic.UserPromptSubmit', () => ({}))
  on('model.complete', () => ({
    value: { isAnswered: true, text: session.reply, usage: USAGE },
  }))
  on('command.run', (_, e) => {
    if (session.refusals > 0) {
      session.refusals -= 1
      throw new Error('the session was stopped')
    }

    session.ran.push(`${e.command} ${e.args}`)

    return { text: '' }
  })

  return session
}

type Source = 'startup' | 'resume' | 'clear'

const start = async ($: Engine, { clock }: Session, source: Source, isInteractive = true) => {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive })
  await $.classic.SessionStart({ source })
  await clock.settle()
}

const run = ($: Engine, command: string, args = '') =>
  $.command.run({
    command,
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })

const endTurn = async ($: Engine, { clock }: Session) => {
  await $.session.state({ status: 'busy' })
  await $.session.state({ status: 'idle' })
  await clock.settle()
}

const COLOR = `color ${SHADES[0]}`
const OTHER_COLOR = `color ${SHADES[1]}`

test('a session gets its color at the start and its name at the first prompt, once', async ($, on) => {
  const session = engine(on)
  session.reply = '<name>slow-banner</name>'
  await start($, session, 'startup')
  expect(session.ran).toEqual([COLOR])

  const first = await $.classic.UserPromptSubmit({ prompt: 'why is the banner slow' })
  expect(first.sessionTitle).toBe('slow-banner')
  await endTurn($, session)

  const second = await $.classic.UserPromptSubmit({ prompt: 'and now?' })
  expect(second.sessionTitle).toBe(undefined)
  await endTurn($, session)
  expect(session.ran).toEqual([COLOR])
})

test('the next session of a project gets the other shade', async ($, on) => {
  const session = engine(on)
  await start($, session, 'startup')
  await start($, session, 'clear')
  await start($, session, 'startup')
  expect(session.ran).toEqual([COLOR, OTHER_COLOR, COLOR])
})

test('a headless run is left alone', async ($, on) => {
  const session = engine(on)
  await start($, session, 'startup', false)
  const result = await $.classic.UserPromptSubmit({ prompt: 'x' })
  await endTurn($, session)
  expect(result.sessionTitle).toBe(undefined)
  expect(session.ran).toEqual([])
})

test('a resumed session is left alone', async ($, on) => {
  const session = engine(on)
  await start($, session, 'resume')
  const result = await $.classic.UserPromptSubmit({ prompt: 'go on' })
  await endTurn($, session)
  expect(result.sessionTitle).toBe(undefined)
  expect(session.ran).toEqual([])
})

test('a name given at the start stays', async ($, on) => {
  await start($, engine(on), 'startup')
  const result = await $.classic.UserPromptSubmit({ prompt: 'x', session_title: 'mine' })
  expect(result.sessionTitle).toBe(undefined)
})

test('a color picked by hand before the mod gives one stays', async ($, on) => {
  const session = engine(on)
  session.refusals = 1
  await start($, session, 'startup')
  await run($, 'color', 'pink')
  await endTurn($, session)
  expect(session.ran).toEqual(['color pink'])
})

test('/clear leaves its last name on the old session, so the new one has none', async ($, on) => {
  const session = engine(on)
  session.transcript = toTitleLine('first') + toTitleLine('my name')
  await run($, 'clear')
  expect(session.ran).toEqual(['clear my name'])
})

test('the name is found in a large transcript too, where a read cuts its line', async ($, on) => {
  const session = engine(on)
  const title = toTitleLine('my name')
  const filler = `${'x'.repeat(1023)}\n`
  // One read is 1 MiB: the second to last one starts in the middle of the name.
  const after = filler.repeat(1024).slice(title.length / 2)
  session.transcript = filler.repeat(2048) + title + after
  await run($, 'clear')
  expect(session.ran).toEqual(['clear my name'])
})

test('/clear stays as typed with a name of its own or none to leave', async ($, on) => {
  const session = engine(on)
  await run($, 'clear')
  session.transcript = toTitleLine('mine')
  await run($, 'clear', 'other')
  expect(session.ran).toEqual(['clear ', 'clear other'])
})

test('a name that came through a clear all the same is replaced', async ($, on) => {
  await start($, engine(on), 'startup')
  await $.classic.SessionStart({ source: 'clear', session_title: 'mine' })
  const result = await $.classic.UserPromptSubmit({ prompt: 'x', session_title: 'mine' })
  expect(result.sessionTitle).toBe('new-topic')
})

test('a /rename between /clear and the first prompt stays, the same name too', async ($, on) => {
  await start($, engine(on), 'startup')
  await $.classic.SessionStart({ source: 'clear', session_title: 'mine' })
  await run($, 'rename', 'mine')
  const result = await $.classic.UserPromptSubmit({ prompt: 'x', session_title: 'mine' })
  expect(result.sessionTitle).toBe(undefined)
})

test('a color refused at the start comes when the session is idle again', async ($, on) => {
  const session = engine(on)
  session.refusals = 1
  await start($, session, 'startup')
  expect(session.ran).toEqual([])
  await endTurn($, session)
  expect(session.ran.length).toBe(1)
  await endTurn($, session)
  expect(session.ran.length).toBe(1)
})

test('a useless reply falls back to the words of the prompt', async ($, on) => {
  const session = engine(on)
  session.reply = 're'
  await start($, session, 'startup')
  const result = await $.classic.UserPromptSubmit({ prompt: 'Fix the flaky login test' })
  expect(result.sessionTitle).toBe('fix-the-flaky-login')
})

test('names are cut at whole words and keep the letters of their language', () => {
  expect(toName('Błąd logowania: Google!')).toBe('błąd-logowania-google')
  expect(toName('crash illegalstateexception cloudsavemanager')).toBe('crash-illegalstateexception')
  expect(toName('हिन्दी खोज')).toBe('हिन्दी-खोज')
  expect(fromReply('<name>a</name> Wait: <name>price-list</name>')).toBe('price-list')
  expect(fromReply('<name>re</name>')).toBe('')
  expect(fromReply('<name>登录</name>')).toBe('登录')
})

test('a transcript line that does not read gives no name', () => {
  expect(findName(toTitleLine('login-crash'))).toBe('login-crash')
  expect(findName('')).toBe(undefined)
  expect(findName('{"type":"custom-title","custom')).toBe(undefined)
  expect(findName(`${toTitleLine('whole')}{"type":"custom-title","custom`)).toBe('whole')
})

test('every project color has session colors that match it', () => {
  expect(toShades([255, 138, 101])).toEqual(['orange', 'red'])
  expect(toShades([102, 217, 120])).toEqual(['green'])
  expect(toShades([100, 181, 246])).toEqual(['blue', 'cyan'])
  expect(toShades([255, 128, 171])).toEqual(['pink', 'red'])

  for (let i = 0; i < 100; i += 1) {
    expect(toShades(toRgb(`~/project-${i}`)).length).toBeGreaterThan(0)
  }
})

test('colors take turns, from the first one', () => {
  expect(toNext(['blue', 'cyan'], undefined)).toBe('blue')
  expect(toNext(['blue', 'cyan'], 'blue')).toBe('cyan')
  expect(toNext(['blue', 'cyan'], 'cyan')).toBe('blue')
  expect(toNext(['green'], 'green')).toBe('green')
})
