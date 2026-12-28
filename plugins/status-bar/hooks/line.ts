import type { SessionUsage } from 'claude-code'

import type { Project } from './project'

export type Effort = string | number

export type Status = {
  project: Project
  /** The model's id, as `$.session.model()` has it. */
  model: string
  effort: Effort | undefined
  usage: SessionUsage
  /** The time now, in milliseconds. */
  now: number
}

const YELLOW = '1;33'
const GREEN = '1;32'
const RED = '1;31'
const MAGENTA = '1;35'
const MAGENTA_THIN = '35'
const ALERT = '38;2;255;80;80'
const GRAY = '38;2;168;168;168'
const DARK_GRAY = '38;2;100;100;100'

const WARN_PERCENT = 40
const ALERT_PERCENT = 60

const EFFORTS: Readonly<Record<string, readonly [icon: string, name: string]>> = {
  low: ['○', 'Low'],
  medium: ['◐', 'Medium'],
  high: ['●', 'High'],
  xhigh: ['◉', 'xHigh'],
  max: ['◆', 'Max'],
}

const paint = (style: string, text: string): string => `\x1b[${style}m${text}\x1b[0m`

const SEPARATOR = ` ${paint(DARK_GRAY, '·')} `

const toPercent = (value: number): string => {
  const style = value >= ALERT_PERCENT ? ALERT : value >= WARN_PERCENT ? YELLOW : GREEN

  return paint(style, `${Math.floor(value)}%`)
}

/** `claude-opus-5-6` as `Opus 5.6`; an id of any other form as it is. */
export const toModelName = (id: string): string => {
  const [, family, major, minor] =
    /(?:^|[./])claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?![\d.])/.exec(id) ?? []

  if (family === undefined) {
    return id
  }

  const version = minor === undefined ? major : `${major}.${minor}`

  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${version}`
}

/** A context window's size: `200K`, `1M`. */
export const toWindow = (tokens: number): string =>
  tokens >= 1_000_000 ? `${Math.round(tokens / 100_000) / 10}M` : `${Math.round(tokens / 1000)}K`

/** The effort the welcome logo names: `Opus 5.6 with high effort`. */
export const fromLogo = (model: string): string | undefined => / with (\S+) effort/.exec(model)?.[1]

const toEffort = (effort: Effort): string => {
  const [icon, name] = EFFORTS[effort] ?? ['◆', String(effort)]

  return `${paint(RED, icon)} ${paint(MAGENTA_THIN, name)}`
}

const toTime = (at: number): string => {
  const date = new Date(at)

  return [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, '0')).join(':')
}

/** The five-hour limit; '' without a subscription or before the first reading. */
const toLimit = ({ rateLimits }: SessionUsage, now: number): string => {
  const limit = rateLimits.find(({ kind }) => kind === 'five_hour')

  if (limit === undefined) {
    return ''
  }

  const resetsAt = Date.parse(limit.resetsAt ?? '')
  const label = paint(GRAY, 'session:')

  // The reading is older than the reset, so the window it tells of is over.
  if (resetsAt <= now) {
    return `${label} ${toPercent(0)}`
  }

  const reset = Number.isNaN(resetsAt) ? '' : ` ${paint(DARK_GRAY, `(↻ ${toTime(resetsAt)})`)}`

  return `${label} ${toPercent(limit.percentUsed)}${reset}`
}

const join = (parts: readonly string[], separator: string): string =>
  parts.filter(part => part !== '').join(separator)

/** The status bar: the project on its first line, the session on its second. */
export const toLines = ({ project, model, effort, usage, now }: Status): string => {
  const { label, rgb, branch, worktree } = project

  const place = join(
    [
      paint(`1;38;2;${rgb.join(';')}`, label),
      worktree && paint(GRAY, `⧉ ${worktree}`),
    ],
    ' ',
  )

  const engine = join(
    [
      paint(MAGENTA, toModelName(model)),
      paint(MAGENTA_THIN, toWindow(usage.context.window)),
      effort === undefined ? '' : toEffort(effort),
    ],
    ' ',
  )

  const context = `${paint(GRAY, 'ctx:')} ${toPercent(usage.context.percent ?? 0)}`

  return [
    join([place, branch && paint(YELLOW, branch)], SEPARATOR),
    join([engine, context, toLimit(usage, now)], SEPARATOR),
  ].join('\n')
}
