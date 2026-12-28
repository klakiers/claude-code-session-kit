import type { On, SessionUsage, VcsWorkingCopy } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'

import { fromLogo, toLines, toModelName, toWindow } from '../hooks/line'
import { toLabel, toRgb } from '../hooks/project'

const strip = (text: string): string => text.replace(/\x1b\[[\d;]*m/g, '')

const NOW = Date.UTC(2026, 0, 1, 12)

const usageOf = (percent: number, fiveHour?: number, resetsAt = NOW + 60_000): SessionUsage => ({
  startedAt: 0,
  context: { window: 1_000_000, percent },
  rateLimits:
    fiveHour === undefined
      ? []
      : [{ kind: 'five_hour', percentUsed: fiveHour, resetsAt: new Date(resetsAt).toISOString() }],
})

const ROOT = '/srv/code/shop'

/** The engine reads paths as this machine does, so on Windows they gain a drive. */
const toShop = (path: string): string => path.slice(0, path.lastIndexOf('shop') + 'shop'.length)

type Session = {
  clock: MockClock
  usage: SessionUsage
  /** What Git says of a folder, over a plain copy on `main`; null for no Git. */
  copy: Partial<VcsWorkingCopy> | null
  isWorktree: boolean
  cwd: string
  detected: string[]
}

/** Stands for the engine, which draws the bar without its colors here. */
const engine = (on: On): Session => {
  mock.env(on, { HOME: '/home/ann' })
  const session: Session = {
    clock: mock.clock(on),
    usage: usageOf(12),
    copy: {},
    isWorktree: false,
    cwd: ROOT,
    detected: [],
  }
  on('session.root', () => ({ value: ROOT }))
  on('session.cwd', () => ({ value: session.cwd }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({ value: session.usage }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('command.run', () => ({ text: '' }))
  on('ui.render', { component: 'StatusLine' }, ($, e) =>
    $.ui.resolve(e).Text({ children: strip(e.props.text ?? '') }),
  )
  on('vcs.detect', (_, e) => {
    session.detected.push(e.path.replace(/\\/g, '/').replace(/^[A-Z]:/i, ''))

    return session.copy === null
      ? null
      : {
          vcs: 'git',
          root: session.isWorktree ? e.path : toShop(e.path),
          mainRoot: toShop(e.path),
          revision: '0123456789abcdef',
          branch: 'main',
          defaultBranch: 'main',
          remote: null,
          ...session.copy,
        }
  })

  return session
}

const PROPS = { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 116 }

const mount = ($: Engine) =>
  $.ui.mount({ plugin: 'status-bar', surface: 'terminal', component: 'StatusLine', props: PROPS })

type Bar = Awaited<ReturnType<typeof mount>>

const read = async (bar: Bar): Promise<string[]> =>
  ((await bar.find({ type: 'Text' }))?.text ?? '').split('\n')

const start = ($: Engine) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

test('the bar shows the project and the branch, then the session', async ($, on) => {
  const session = engine(on)
  session.usage = usageOf(12.7, 8.5)
  const [place, status] = await read(await mount($))
  expect(place).toBe('…/code/shop · main')
  expect(status).toMatch(/^Opus 5\.6 1M · ctx: 12% · session: 8% \(↻ \d\d:\d\d\)$/)
})

test('a worktree is named beside its repository', async ($, on) => {
  const session = engine(on)
  session.cwd = `${ROOT}/.claude/worktrees/fix`
  session.isWorktree = true
  session.copy = { branch: 'fix-cart' }
  const [place] = await read(await mount($))
  expect(place).toBe('…/code/shop ⧉ fix · fix-cart')
})

test('a commit stands in for the branch, and a plain folder has neither', async ($, on) => {
  const session = engine(on)
  session.copy = { branch: null }
  expect((await read(await mount($)))[0]).toBe('…/code/shop · 0123456')
  session.copy = null
  expect((await read(await mount($)))[0]).toBe('…/code/shop')
})

test('the project is the one Claude is in, unless it left the session folder', async ($, on) => {
  const session = engine(on)
  session.cwd = `${ROOT}/packages/api`
  await mount($)
  session.cwd = '/tmp/scratch'
  await mount($)
  expect(session.detected).toEqual([`${ROOT}/packages/api`, ROOT])
})

test('the bar follows the limits and the time', async ($, on) => {
  const session = engine(on)
  await start($)
  const bar = await mount($)
  expect((await read(bar))[1]).toBe('Opus 5.6 1M · ctx: 12%')

  session.usage = usageOf(45, 70)
  await $.session.measure({ ...session.usage, changed: ['context', 'rateLimits'] })
  expect((await read(bar))[1]).toContain('ctx: 45% · session: 70%')

  session.copy = { branch: 'other' }
  await session.clock.advance(10_000)
  expect((await read(bar))[0]).toBe('…/code/shop · other')
})

test('the effort comes from the logo, then from /effort and each request', async ($, on) => {
  engine(on)
  on('turn.step', async function* (_, { turnId, index }) {
    return { turnId, index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  await $.ui.mount({
    plugin: 'status-bar',
    surface: 'terminal',
    component: 'Welcome',
    props: {
      version: '2.1.358',
      model: 'Opus 5.6 with high effort',
      plan: 'Claude Max',
      cwd: '~',
      agent: null,
      isLive: true,
    },
  })
  const bar = await mount($)
  expect((await read(bar))[1]).toContain('1M ● High ·')

  await $.command.run({
    command: 'effort',
    args: 'low',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect((await read(bar))[1]).toContain('1M ○ Low ·')

  const step = { turnId: 't', index: 0, model: 'claude-opus-5-6', messageCount: 1 }
  for await (const _ of $.turn.step({ ...step, effort: 'max', agentId: 'a1' }));
  expect((await read(bar))[1]).toContain('1M ○ Low ·')
  for await (const _ of $.turn.step({ ...step, effort: 'xhigh' }));
  expect((await read(bar))[1]).toContain('1M ◉ xHigh ·')
})

test('a limit that has reset since its reading is back at zero', () => {
  const project = { label: '~', rgb: [1, 2, 3], branch: '', worktree: '' } as const
  const status = { project, model: 'claude-haiku-4-5', effort: undefined, now: NOW }
  const [, line] = strip(toLines({ ...status, usage: usageOf(0, 93, NOW - 1) })).split('\n')
  expect(line).toBe('Haiku 4.5 1M · ctx: 0% · session: 0%')
})

test('model ids read as names', () => {
  expect(toModelName('claude-opus-5-6')).toBe('Opus 5.6')
  expect(toModelName('claude-opus-5-6[1m]')).toBe('Opus 5.6')
  expect(toModelName('claude-fable-5')).toBe('Fable 5')
  expect(toModelName('claude-sonnet-4-20250514')).toBe('Sonnet 4')
  expect(toModelName('us.anthropic.claude-haiku-4-5-20251001-v1:0')).toBe('Haiku 4.5')
  expect(toModelName('my-gateway-model')).toBe('my-gateway-model')
  expect(toWindow(200_000)).toBe('200K')
  expect(toWindow(1_000_000)).toBe('1M')
  expect(fromLogo('Opus 5.6')).toBe(undefined)
})

test('long paths keep their last two folders', () => {
  expect(toLabel('/home/ann', '/home/ann')).toBe('~')
  expect(toLabel('/home/ann/a/b', '/home/ann/')).toBe('~/a/b')
  expect(toLabel('/home/ann/a/b/c', '/home/ann')).toBe('…/b/c')
  expect(toLabel('/home/anna/a', '/home/ann')).toBe('…/anna/a')
  expect(toLabel('C:/Users/ann/shop', 'c:\\Users\\Ann')).toBe('~/shop')
  expect(toLabel('E:\\work\\shop\\', 'C:\\Users\\ann')).toBe('E:/work/shop')
  expect(toLabel('/', '')).toBe('/')
})

test('a project has one color, whatever the case of its path', () => {
  expect(toRgb('~/Code/Shop')).toEqual(toRgb('~/code/shop'))
  const colors = new Set(Array.from({ length: 200 }, (_, i) => toRgb(`~/project-${i}`).join()))
  expect(colors.size).toBe(12)
})
