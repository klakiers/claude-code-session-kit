// Shared by both plugins: each one is installed on its own, so each has a copy.
// Edit the one in status-bar, then run `node scripts/sync-shared.mjs`.
import type { EngineInterface } from 'claude-code'

export type Rgb = readonly [red: number, green: number, blue: number]

export type Project = {
  /** The project's path, shortened: what the status bar shows. */
  label: string
  /** The project's own color: the same in every session and on every machine. */
  rgb: Rgb
  /** The branch, or a short commit where none is checked out; '' outside Git. */
  branch: string
  /** The Git worktree's folder name; '' in the repository's main copy. */
  worktree: string
}

const PALETTE: readonly Rgb[] = [
  [255, 138, 101],
  [255, 179, 71],
  [190, 220, 90],
  [102, 217, 120],
  [77, 208, 180],
  [77, 208, 225],
  [100, 181, 246],
  [130, 150, 255],
  [179, 136, 255],
  [224, 130, 240],
  [255, 128, 171],
  [215, 185, 145],
]

const MAX_FOLDERS = 2
const SHORT_COMMIT = 7

/** Windows paths with forward slashes, and no slash at the end of any path. */
const normalize = (path: string): string => path.replace(/\\/g, '/').replace(/(?<=.)\/+$/, '')

/** Ignores case, as the file systems of Windows and macOS do. */
const isInside = (path: string, folder: string): boolean =>
  `${path}/`.toLowerCase().startsWith(`${folder}/`.toLowerCase())

/** `~` for the home folder, and the last two folders alone of a deeper path. */
export const toLabel = (path: string, home: string): string => {
  const full = normalize(path)
  const base = normalize(home)
  const label = base !== '' && isInside(full, base) ? `~${full.slice(base.length)}` : full
  const folders = label.split('/')

  return folders.length > MAX_FOLDERS + 1 ? `…/${folders.slice(-MAX_FOLDERS).join('/')}` : label
}

/** Picks from the palette by a hash (FNV-1a) of the label. */
export const toRgb = (label: string): Rgb => {
  let hash = 0x811c9dc5

  for (const byte of new TextEncoder().encode(label.toLowerCase())) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0
  }

  return PALETTE[hash % PALETTE.length] ?? [255, 255, 255]
}

/**
 * The project Claude works in: the repository of the current folder, or of the
 * session's own folder while Claude is somewhere outside it (a temp folder).
 */
export async function findProject($: EngineInterface): Promise<Project> {
  const [root, cwd] = await Promise.all([$.session.root(), $.session.cwd()])
  const path = isInside(normalize(cwd), normalize(root)) ? cwd : root
  const copy = await $.vcs.detect({ path }).catch(() => null)
  const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? ''

  const folder = normalize(copy?.root ?? path)
  const main = normalize(copy?.mainRoot ?? folder)
  const label = toLabel(main, home)

  return {
    label,
    rgb: toRgb(label),
    branch: copy?.branch ?? copy?.revision?.slice(0, SHORT_COMMIT) ?? '',
    worktree: folder.toLowerCase() === main.toLowerCase() ? '' : (folder.split('/').at(-1) ?? ''),
  }
}
