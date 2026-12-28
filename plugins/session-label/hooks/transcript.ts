import type { EngineInterface } from 'claude-code'

const CHUNK = 1024 * 1024
/** More than a name's line is long, so one that a chunk cuts is whole in the next. */
const OVERLAP = 4096

/** The last name in a piece of a transcript; undefined when it holds none. */
export const findName = (text: string): string | undefined => {
  for (const [line] of [...text.matchAll(/^\{"type":"custom-title".*$/gm)].reverse()) {
    try {
      const { customTitle } = JSON.parse(line) as { customTitle?: unknown }

      if (typeof customTitle === 'string') {
        return customTitle
      }
    } catch {
      // Cut by the end of the chunk, or still being written.
    }
  }

  return undefined
}

/**
 * The session's name as its transcript holds it: the one place with every name,
 * this mod's, a bare `/rename`'s and `--name`'s; '' when there is none. Read
 * from the end, where the last name is, as a transcript can be large.
 */
export async function readName($: EngineInterface): Promise<string> {
  const { transcriptPath } = await $.session.info()
  const { size } = await $.fs.stat(transcriptPath)

  for (let end = size; end > 0; end -= CHUNK) {
    const offset = Math.max(0, end - CHUNK)
    const length = Math.min(size, end + OVERLAP) - offset
    const name = findName(await $.fs.read(transcriptPath, { offset, length }))

    if (name !== undefined) {
      return name
    }
  }

  return ''
}
