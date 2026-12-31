import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { Note } from '../types'
import { JsonFileNoteRepository, parseNotesFile, resolveNote, serializeNotes } from './notes'
import type { NoteFileIO } from './notes'

const ROOT = '/project'
const FILE = `${ROOT}/.sidecar/notes.json`
const AT = '2026-12-18T09:00:00.000Z'

function memoryIO(initial?: string) {
  const files = new Map<string, { text: string; version: number }>()
  if (initial !== undefined) files.set(FILE, { text: initial, version: 1 })
  const io: NoteFileIO = {
    read: async path => files.get(path),
    write: async (path, text, version) => {
      if ((files.get(path)?.version ?? 0) !== version) return false
      files.set(path, { text, version: version + 1 })

      return true
    },
  }

  return { io, files }
}

const open: Note = {
  id: 1,
  text: 'Check retry',
  context: { kind: 'task', summary: 'Webhooks' },
  createdAt: AT,
  status: 'open',
}

// --- Domain -----------------------------------------------------------------

test('an open note can be closed as done or dismissed', () => {
  for (const to of ['done', 'dismissed'] as const) {
    const outcome = resolveNote(open, to, AT)
    expect(outcome).toEqual({ ok: true, value: { ...open, status: to, resolvedAt: AT } })
  }
})

test('a closed note cannot change again', () => {
  const done: Note = { ...open, status: 'done', resolvedAt: AT }
  expect(resolveNote(done, 'dismissed', AT)).toEqual({
    ok: false,
    error: 'Note #1 is already done.',
  })
})

test('a file of another version or broken JSON is refused, not overwritten', () => {
  expect(() => parseNotesFile('{"version":2,"notes":[]}')).toThrow(/unknown format/)
  expect(() => parseNotesFile('{nope')).toThrow(/not valid JSON/)
})

// --- Repository ---------------------------------------------------------------

test('adding numbers notes upwards and creates the file', async () => {
  const { io, files } = memoryIO()
  const repo = new JsonFileNoteRepository(io, FILE)

  const first = await repo.add({ text: ' Parser drops offset ', context: { kind: 'location', path: 'a.ts', line: 3 } }, AT)
  const second = await repo.add({ text: 'Second', context: { kind: 'task', summary: 'x' } }, AT)

  expect(first.id).toBe(1)
  expect(first.text).toBe('Parser drops offset')
  expect(second.id).toBe(2)
  expect(parseNotesFile(files.get(FILE)?.text ?? '').map(n => n.id)).toEqual([1, 2])
})

test('resolving keeps the note as history and refuses a second close', async () => {
  const { io } = memoryIO(serializeNotes([open]))
  const repo = new JsonFileNoteRepository(io, FILE)

  expect((await repo.resolve(1, 'done', AT)).ok).toBe(true)
  expect(await repo.resolve(1, 'dismissed', AT)).toEqual({
    ok: false,
    error: 'Note #1 is already done.',
  })
  expect(await repo.resolve(9, 'done', AT)).toEqual({ ok: false, error: 'No note #9.' })
  expect((await repo.all()).map(n => n.status)).toEqual(['done'])
})

test('a write that lost a race is retried on the fresh file', async () => {
  const { io, files } = memoryIO(serializeNotes([open]))
  let raced = false
  const racing: NoteFileIO = {
    read: io.read,
    write: async (path, text, version) => {
      if (!raced) {
        raced = true
        // Another session adds note #2 between our read and our write.
        const other: Note = { ...open, id: 2, text: 'From elsewhere' }
        files.set(path, { text: serializeNotes([open, other]), version: version + 1 })
      }

      return io.write(path, text, version)
    },
  }
  const added = await new JsonFileNoteRepository(racing, FILE).add(
    { text: 'Mine', context: { kind: 'task', summary: 'x' } },
    AT,
  )

  expect(added.id).toBe(3)
  expect(parseNotesFile(files.get(FILE)?.text ?? '').map(n => n.text)).toEqual([
    'Check retry',
    'From elsewhere',
    'Mine',
  ])
})

// --- Through the engine: tools and pane ---------------------------------------

const PANE = {
  plugin: 'sidecar',
  component: 'Pane',
  requestId: 'sidecar',
  props: {
    title: 'Sidecar',
    isFocused: false,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

type FakeFile = { text: string; version: number; mtimeMs: number }

// The engine beneath the mod: a project root with an in-memory file system.
function fakeProject(on: On, statusLines: unknown[] = []): Map<string, FakeFile> {
  const files = new Map<string, FakeFile>()
  on('session.root', () => ({ value: ROOT }))
  on('session.id', () => ({ value: 'session-1' }))
  on('ui.status', (_, e) => {
    statusLines.push(e.text)

    return { value: undefined }
  })
  on('fs.exists', (_, e) => ({ value: files.has(e.path) }))
  on('fs.stat', (_, e) => {
    const file = files.get(e.path)

    return {
      value: { kind: 'file', size: file?.text.length ?? 0, mtimeMs: file?.mtimeMs ?? 0, isLink: false, version: file?.version ?? 0 },
    }
  })
  on('fs.read', (_, e) => ({ value: files.get(e.path)?.text ?? '' }))
  on('fs.write', (_, e) => {
    const current = files.get(e.path)?.version ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== current) {
      return { value: { isSet: false, version: current } }
    }
    files.set(e.path, { text: e.text, version: current + 1, mtimeMs: current + 1 })

    return { value: { isSet: true, version: current + 1 } }
  })


  return files
}

test('note_add stores the note and the pane shows it, on every surface', async ($, on) => {
  const files = fakeProject(on)
  mock.clock(on, { now: Date.parse(AT) })

  const added = await $.tool.run({
    tool: 'mcp__sidecar__note_add',
    tool_use_id: 'call-1',
    text: 'Retry ignores 429',
    path: 'lib/client.ts',
    line: 88,
  })
  expect('result' in added && added.result).toBe('Noted #1 Retry ignores 429 (lib/client.ts:88).')
  expect(parseNotesFile(files.get(FILE)?.text ?? '')[0]).toMatchObject({ id: 1, status: 'open', sessionId: 'session-1', createdAt: AT })

  const refused = await $.tool.run({ tool: 'mcp__sidecar__note_add', tool_use_id: 'call-2', text: 'No context' })
  expect('deny' in refused && refused.deny).toMatch(/Give a context/)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Retry ignores 429/ }))?.text).toContain('#1')
    expect((await ui.find({ type: 'Text', text: /lib\/client\.ts:88/ }))?.text).toContain('lib/client.ts:88')
    await ui.unmount()
  }

  const closed = await $.tool.run({
    tool: 'mcp__sidecar__note_resolve',
    tool_use_id: 'call-3',
    id: 1,
    status: 'dismissed',
  })
  expect('result' in closed && closed.result).toBe('Note #1 is now dismissed: Retry ignores 429')
  expect(parseNotesFile(files.get(FILE)?.text ?? '')[0]).toMatchObject({ status: 'dismissed', resolvedAt: AT })

  const again = await $.tool.run({
    tool: 'mcp__sidecar__note_resolve',
    tool_use_id: 'call-4',
    id: 1,
    status: 'done',
  })
  expect('deny' in again && again.deny).toBe('Note #1 is already dismissed.')

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /No open side notes/ }))?.text).toBe('No open side notes.')
  await ui.unmount()
})

test('the status line gives the count without the plugin name, which Claude Code adds', async ($, on) => {
  const shown: unknown[] = []
  fakeProject(on, shown)
  mock.clock(on, { now: Date.parse(AT) })

  await $.tool.run({ tool: 'mcp__sidecar__note_add', tool_use_id: 'call-1', text: 'Retry ignores 429', path: 'lib/client.ts' })
  await $.tool.run({ tool: 'mcp__sidecar__note_resolve', tool_use_id: 'call-2', id: 1, status: 'done' })

  expect(shown).toEqual(['1 open', undefined])
})

test('the pane picks up a change made behind its back within one poll', async ($, on) => {
  const files = fakeProject(on)
  const clock = mock.clock(on, { now: Date.parse(AT) })
  on('tool.register', (_, e) => ({ value: { tool: `mcp__sidecar__${e.name}` } }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: ROOT, surface: 'terminal', isInteractive: true })

  const before = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await before.find({ type: 'Text', text: /No open side notes/ }))?.text).toBe('No open side notes.')
  await before.unmount()

  // Another session or an editor writes the file; the mod is not told.
  files.set(FILE, { text: serializeNotes([open]), version: 1, mtimeMs: 1000 })
  await clock.advance(3000)

  const after = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await after.find({ type: 'Text', text: /Check retry/ }))?.text).toContain('#1')
  await after.unmount()
})
