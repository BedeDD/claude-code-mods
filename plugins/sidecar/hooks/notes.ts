// Domain core of sidecar: notes, their status transitions and the storage seam.
// Nothing in here touches `$`; storage reaches the outside through `NoteFileIO`.

import type { Note, NoteContext, NoteStatus } from '../types'

export const NOTES_PATH = '.sidecar/notes.json'
export const FILE_VERSION = 1

export type Resolution = Exclude<NoteStatus, 'open'>

export type NewNote = {
  text: string
  context: NoteContext
  sessionId?: string
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string }

/** The only allowed transitions: open -> done, open -> dismissed. */
export function resolveNote(note: Note, to: Resolution, at: string): Outcome<Note> {
  if (note.status !== 'open') {
    return { ok: false, error: `Note #${note.id} is already ${note.status}.` }
  }

  return { ok: true, value: { ...note, status: to, resolvedAt: at } }
}

export function openNotes(notes: readonly Note[]): Note[] {
  return notes.filter(note => note.status === 'open').sort((a, b) => a.id - b.id)
}

export function describeContext(context: NoteContext): string {
  if (context.kind === 'task') return `task: ${context.summary}`

  return context.line === undefined ? context.path : `${context.path}:${context.line}`
}

export function formatNote(note: Note): string {
  return `#${note.id} ${note.text} (${describeContext(note.context)})`
}

/** Persistence seam: swap the implementation without touching callers. */
export interface NoteRepository {
  all(): Promise<Note[]>
  add(input: NewNote, at: string): Promise<Note>
  resolve(id: number, to: Resolution, at: string): Promise<Outcome<Note>>
}

/** What the JSON repository needs from the file system. */
export interface NoteFileIO {
  /** The file's text and a version token, or undefined when the file is absent. */
  read(path: string): Promise<{ text: string; version: number } | undefined>
  /** Writes only while the file is still at `version` (0: absent); false on a miss. */
  write(path: string, text: string, version: number): Promise<boolean>
}

type NotesFile = { version: typeof FILE_VERSION; notes: Note[] }

export function parseNotesFile(text: string): Note[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(`${NOTES_PATH} is not valid JSON; fix or remove it.`)
  }
  if (
    typeof data !== 'object' ||
    data === null ||
    (data as NotesFile).version !== FILE_VERSION ||
    !Array.isArray((data as NotesFile).notes)
  ) {
    throw new Error(`${NOTES_PATH} has an unknown format (expected version ${FILE_VERSION}).`)
  }

  return (data as NotesFile).notes
}

export function serializeNotes(notes: readonly Note[]): string {
  const file: NotesFile = { version: FILE_VERSION, notes: [...notes] }

  return `${JSON.stringify(file, null, 2)}\n`
}

const WRITE_ATTEMPTS = 3

/** Stores all notes in one JSON file; every change is read-modify-write. */
export class JsonFileNoteRepository implements NoteRepository {
  constructor(
    private readonly io: NoteFileIO,
    private readonly path: string,
  ) {}

  async all(): Promise<Note[]> {
    return (await this.load()).notes
  }

  async add(input: NewNote, at: string): Promise<Note> {
    let added: Note | undefined
    await this.change(notes => {
      const id = notes.reduce((max, note) => Math.max(max, note.id), 0) + 1
      added = {
        id,
        text: input.text.trim(),
        context: input.context,
        createdAt: at,
        ...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
        status: 'open',
      }

      return { ok: true, value: [...notes, added] }
    })

    return added as Note
  }

  async resolve(id: number, to: Resolution, at: string): Promise<Outcome<Note>> {
    let resolved: Outcome<Note> = { ok: false, error: `No note #${id}.` }
    await this.change(notes => {
      const note = notes.find(one => one.id === id)
      resolved = note === undefined ? resolved : resolveNote(note, to, at)
      if (!resolved.ok) return resolved

      const next = resolved.value

      return { ok: true, value: notes.map(one => (one.id === id ? next : one)) }
    })

    return resolved
  }

  private async load(): Promise<{ notes: Note[]; version: number }> {
    const file = await this.io.read(this.path)
    if (file === undefined) return { notes: [], version: 0 }

    return { notes: parseNotesFile(file.text), version: file.version }
  }

  // Optimistic concurrency: retry when another writer got in between.
  private async change(fn: (notes: Note[]) => Outcome<Note[]>): Promise<void> {
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
      const { notes, version } = await this.load()
      const changed = fn(notes)
      if (!changed.ok) return
      if (await this.io.write(this.path, serializeNotes(changed.value), version)) return
    }
    throw new Error(`${this.path} kept changing while writing; try again.`)
  }
}
