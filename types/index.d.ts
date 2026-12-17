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
    ofis: { workers: Shaped<Worker[]>; total: Shaped<number>; latest: Shaped<string>; zoom: Shaped<number>; jobs: Shaped<Job[]> }
  }
}
