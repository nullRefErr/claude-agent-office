export type Worker = {
  id: string
  type: string
  task: string
  status: 'working' | 'completed' | 'failed' | 'stopped'
  tool?: string
  started: number
  /** Desk index, kept while the worker sits there. */
  desk?: number
  /** What its current tool is working on: a file, a command, a query. */
  detail?: string
  /** Tokens its own requests used, and their estimated price in USD. */
  tokens?: number
  usd?: number
  /** When the worker stopped working. */
  ended?: number
  /** Its tool calls so far: reads (Read, Grep, Glob), edits (Edit, Write, ...), commands (Bash). */
  reads?: number
  edits?: number
  runs?: number
  /** Lines its edits added and removed. */
  added?: number
  removed?: number
  /** Tool calls that came back with an error. */
  errors?: number
}

/** What the whiteboard shows. */
export type Stats = {
  /** Input tokens the session's requests read from the prompt cache, and all their input tokens. */
  cacheRead: number
  input: number
  /** How full the main conversation's context window is, in percent. */
  context?: number
  /** Today's finished agents, their working time in ms, and how many files were edited. */
  day: { done: number; ms: number; files: number }
  /** This month's agent type with the most finished jobs. */
  star?: { type: string; count: number }
}

/** A command running in the background, one machine in the server rack. */
export type Job = {
  id: string
  /** Its description, or the command line. */
  label: string
  status: 'running' | 'completed' | 'failed' | 'stopped'
  started: number
  ended?: number
}

declare module 'claude-code' {
  interface PluginState {
    ofis: { workers: Shaped<Worker[]>; total: Shaped<number>; latest: Shaped<string>; zoom: Shaped<number>; jobs: Shaped<Job[]>; stats: Shaped<Stats>; quarter: Shaped<number>; theme: Shaped<string> }
  }
}
