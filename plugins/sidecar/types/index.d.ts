export type NoteStatus = 'open' | 'done' | 'dismissed'

export type NoteContext =
  | { kind: 'location'; path: string; line?: number }
  | { kind: 'task'; summary: string }

export type Note = {
  id: number
  text: string
  context: NoteContext
  createdAt: string
  sessionId?: string
  status: NoteStatus
  resolvedAt?: string
}

declare module 'claude-code' {
  interface PluginState {
    sidecar: {
      // The open notes as last read from the notes file; the pane draws these.
      inbox: Shaped<Note[]>
      // Set when the notes file could not be read, so the pane can say why.
      problem: string | null
    }
  }
}
