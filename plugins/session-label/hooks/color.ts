import type { Rgb } from './project'

/**
 * The colors `/color` takes that read as a shade of the project's, the nearest
 * first, by the hue (0-360) each range ends before.
 */
const SHADES: readonly (readonly [end: number, colors: readonly string[]])[] = [
  [22, ['orange', 'red']],
  [50, ['yellow', 'orange']],
  [100, ['green', 'yellow']],
  [150, ['green']],
  [177, ['cyan', 'green']],
  [197, ['cyan', 'blue']],
  [222, ['blue', 'cyan']],
  [246, ['blue', 'purple']],
  [275, ['purple']],
  [320, ['purple', 'pink']],
  [350, ['pink', 'red']],
  [361, ['red', 'orange']],
]

const toHue = ([red, green, blue]: Rgb): number => {
  const max = Math.max(red, green, blue)
  const range = max - Math.min(red, green, blue)

  if (range === 0) {
    return 0
  }

  const sector =
    max === red
      ? (green - blue) / range
      : max === green
        ? (blue - red) / range + 2
        : (red - green) / range + 4

  return (sector * 60 + 360) % 360
}

export const toShades = (rgb: Rgb): readonly string[] => {
  const hue = toHue(rgb)

  return SHADES.find(([end]) => hue < end)?.[1] ?? []
}

/** The color after the last one given, so sessions opened in a row differ. */
export const toNext = (colors: readonly string[], last: unknown): string =>
  colors[(colors.indexOf(String(last)) + 1) % colors.length] ?? 'purple'
