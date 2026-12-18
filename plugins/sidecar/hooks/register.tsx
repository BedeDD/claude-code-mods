import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Note, NoteContext } from '../types'
import {
  JsonFileNoteRepository,
  NOTES_PATH,
  describeContext,
  formatNote,
  openNotes,
} from './notes'
import type { NoteFileIO, NoteRepository, Resolution } from './notes'

const PANE = 'sidecar'
const POLL_MS = 3000

// Change the shape tag when Note's fields change: it declines old values.
const inbox = atom({ plugin: 'sidecar', key: 'inbox' } as const, [], {
  shape: 'inbox-1',
})
const problem = atom({ plugin: 'sidecar', key: 'problem' } as const, null)

type Engine = EngineInterface

function fileIO($: Engine): NoteFileIO {
  return {
    async read(path) {
      if (!(await $.fs.exists(path))) return undefined
      const { version } = await $.fs.stat(path)
      const text = await $.fs.read(path)

      return { text, version: version ?? 0 }
    },
    async write(path, text, version) {
      const { isSet } = await $.fs.write(path, text, { ifVersion: version })

      return isSet
    },
  }
}

async function notesPath($: Engine): Promise<string> {
  return `${await $.session.root()}/${NOTES_PATH}`
}

async function repository($: Engine): Promise<NoteRepository> {
  return new JsonFileNoteRepository(fileIO($), await notesPath($))
}

// Last modification time seen, -1 for "absent"; the poller compares against it.
let seenMtime: number | undefined

async function refresh($: Engine): Promise<void> {
  try {
    const notes = openNotes(await (await repository($)).all())
    await update($, inbox, () => notes)
    await update($, problem, () => null)
    $.ui.status(notes.length === 0 ? undefined : `sidecar: ${notes.length} open`)
  } catch (error) {
    await update($, problem, () => (error instanceof Error ? error.message : String(error)))
  }
}

async function refreshIfChanged($: Engine): Promise<void> {
  const path = await notesPath($)
  const mtime = (await $.fs.exists(path)) ? (await $.fs.stat(path)).mtimeMs : -1
  if (mtime === seenMtime) return
  seenMtime = mtime
  await refresh($)
}

async function afterFileEdit($: Engine, path: string): Promise<void> {
  if (path.endsWith(NOTES_PATH)) await refreshIfChanged($).catch(() => undefined)
}

function contextFrom(args: Record<string, unknown>): NoteContext | string {
  const path = typeof args.path === 'string' ? args.path.trim() : ''
  const task = typeof args.task === 'string' ? args.task.trim() : ''
  if (path !== '') {
    const line = typeof args.line === 'number' && Number.isInteger(args.line) ? args.line : undefined

    return line === undefined ? { kind: 'location', path } : { kind: 'location', path, line }
  }
  if (task !== '') return { kind: 'task', summary: task }

  return 'Give a context: either `path` (and optionally `line`) or `task`.'
}

function failure(error: unknown): string {
  return `sidecar: ${error instanceof Error ? error.message : String(error)}`
}

// A registered tool is an MCP tool: its result must be text (or content blocks).
function answer(text: string) {
  return { result: text }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'note_add',
      description:
        'Add a side note to the sidecar inbox: something noticed on the way that should be ' +
        'checked later (a suspicion, a TODO, a code smell) without pursuing it now. ' +
        'Give `text` (one or two lines) and a context: `path` (+ optional `line`) when it is ' +
        'about a spot in the code, else `task` with a short summary of the current goal.',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The note, one or two lines.' },
          path: { type: 'string', description: 'File path relative to the project root.' },
          line: { type: 'integer', minimum: 1 },
          task: { type: 'string', description: 'The current goal, when no file spot fits.' },
        },
        required: ['text'],
      },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'note_resolve',
      description:
        'Close a sidecar note: status `done` after it was worked off, `dismissed` when it is ' +
        'dropped. Only open notes can be closed.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'integer', minimum: 1 },
          status: { type: 'string', enum: ['done', 'dismissed'] },
        },
        required: ['id', 'status'],
      },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'note_list',
      description:
        'List the open sidecar notes, or with `id` show that one note whatever its status.',
      inputSchema: { type: 'object', properties: { id: { type: 'integer', minimum: 1 } } },
      isDeferred: false,
      isReadOnly: true,
      isConcurrencySafe: true,
    })
    await $.command.register({
      name: 'sidecar-pane',
      description: 'Open the sidecar pane with the open side notes',
    })

    await refreshIfChanged($)
    $.clock.every(POLL_MS, () => {
      refreshIfChanged($).catch(() => undefined)
    })
    // Rejects where nothing draws (claude -p, SDK); commands and skills still work.
    $.ui.open({ id: PANE, title: 'Sidecar' }).catch(() => undefined)

    return next(e)
  })

  on('command.run', { command: 'sidecar-pane' }, async $ => {
    const { isPlaced } = await $.ui.open({ id: PANE, title: 'Sidecar', focus: true })

    return {
      text: isPlaced
        ? 'Sidecar pane opened.'
        : 'The sidecar pane waits for a wider window; /sidecar:list works meanwhile.',
      isTextDisplayOnly: true,
    }
  })

  on('tool.run', { tool: 'mcp__sidecar__note_add' }, async ($, e) => {
    const args = e as unknown as Record<string, unknown>
    const text = typeof args.text === 'string' ? args.text.trim() : ''
    if (text === '') return { deny: 'A note needs `text`.' }
    const context = contextFrom(args)
    if (typeof context === 'string') return { deny: context }

    const note = await (await repository($)).add(
      { text, context, sessionId: await $.session.id() },
      new Date(await $.clock.now()).toISOString(),
    )
    await refresh($)

    return answer(`Noted ${formatNote(note)}.`)
  }).catch(($, e, next) => ({ deny: failure(next.error) }))

  on('tool.run', { tool: 'mcp__sidecar__note_resolve' }, async ($, e) => {
    const args = e as unknown as Record<string, unknown>
    const id = args.id
    const status = args.status
    if (typeof id !== 'number' || (status !== 'done' && status !== 'dismissed')) {
      return { deny: 'Give an integer `id` and `status` done or dismissed.' }
    }

    const outcome = await (await repository($)).resolve(
      id,
      status as Resolution,
      new Date(await $.clock.now()).toISOString(),
    )
    if (!outcome.ok) return { deny: outcome.error }
    await refresh($)

    return answer(`Note #${id} is now ${status}: ${outcome.value.text}`)
  }).catch(($, e, next) => ({ deny: failure(next.error) }))

  on('tool.run', { tool: 'mcp__sidecar__note_list' }, async ($, e) => {
    const args = e as unknown as Record<string, unknown>
    const notes = await (await repository($)).all()
    if (typeof args.id === 'number') {
      const note = notes.find(one => one.id === args.id)
      if (note === undefined) return { deny: `No note #${args.id}.` }

      return answer(`${formatNote(note)} [${note.status}]`)
    }
    const open = openNotes(notes)
    const text = open.length === 0 ? 'No open side notes.' : open.map(formatNote).join('\n')

    return answer(text)
  }).catch(($, e, next) => ({ deny: failure(next.error) }))

  // Claude edited the notes file by hand (fallback path): show it at once.
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const ran = await next(e)
    if (e.tool === 'Write') await afterFileEdit($, e.file_path)

    return ran
  }).catch(($, e, next) => next(e))
  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const ran = await next(e)
    if (e.tool === 'Edit') await afterFileEdit($, e.file_path)

    return ran
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const notes: Note[] = await read($, inbox)
    const trouble = await read($, problem)
    const room = Math.max(1, Math.floor(((e.viewport?.rows ?? 24) - 3) / 2))
    const shown = notes.slice(0, room)

    return (
      <Box flexDirection="column" gap={0}>
        {trouble !== null && <Text color="error">{trouble}</Text>}
        {notes.length === 0 && trouble === null && <Text dimColor>No open side notes.</Text>}
        {shown.map(note => (
          <Box flexDirection="column">
            <Text wrap="truncate-end">
              <Text bold>#{note.id}</Text> {note.text}
            </Text>
            <Text dimColor wrap="truncate-end">
              {'   '}
              {describeContext(note.context)}
            </Text>
          </Box>
        ))}
        {notes.length > shown.length && (
          <Text dimColor>… {notes.length - shown.length} more, see /sidecar:list</Text>
        )}
      </Box>
    )
  })
}
