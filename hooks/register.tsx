import { atom, read, update } from 'claude-code'
import type { AgentInfo, Register } from 'claude-code'

import type { Job, Stats, Worker } from '../types'
import { MIN_DESKS, officeScene, versionLabel } from './scene'
import { isTheme, nextTheme, themeName } from './themes'
import type { ThemeId } from './themes'

const PANE = 'ofis'
const TITLE = 'Ofis'
const PX_PER_COLUMN = 8
// ponytail: pane row height guessed; tune if the 2x2 desks still overflow or leave room.
const PX_PER_ROW = 18
const workers = atom({ plugin: 'ofis', key: 'workers' } as const, [], { shape: 'workers-1' })
// The session's estimated spend so far, in USD.
const total = atom({ plugin: 'ofis', key: 'total' } as const, 0, { shape: 'total-1' })
// The newest version on GitHub, '' until it has been read.
const latest = atom({ plugin: 'ofis', key: 'latest' } as const, '', { shape: 'latest-1' })

// Background commands, drawn as machines in the server rack.
const jobs = atom({ plugin: 'ofis', key: 'jobs' } as const, [], { shape: 'jobs-3' })
const JOB_END: Record<string, Job['status']> = { completed: 'completed', failed: 'failed', killed: 'stopped', stopped: 'stopped' }
const endJob = (id: string, status: Job['status']) => (list: Job[]) =>
  list.map(j => (j.id === id && j.status === 'running' ? { ...j, status, ended: Date.now() } : j))

// The text of a row, whether its content is a string or blocks.
const textOf = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map(b => (typeof b === 'object' && b !== null && 'text' in b && typeof b.text === 'string' ? b.text : '')).join('\n')
      : ''

const BACKGROUND_ID = /^Command running in background with ID: (\w+)/
const NOTICE = /<task-id>([^<]+)<\/task-id>[\s\S]*?<status>([^<]+)<\/status>/g

type History = { session: { messages: (args: { last: number }) => Promise<unknown> } } & Parameters<typeof update>[0]
// Once per load of the module: the first draw after a reload recovers what is running.
let recovered = false

// Background commands started before the mod was loaded (or reloaded): read back
// from the conversation, those whose end has not been reported yet.
// ponytail: reads the main conversation's last 400 messages; an agent's own background commands are not recovered.
const recoverJobs = async ($: History) => {
  const found = await $.session.messages({ last: 400 })
  if (!Array.isArray(found)) return
  const started = new Map<string, string>()
  const ended = new Set<string>()
  for (const m of found as { text?: string; toolUses?: { tool: string; input: Record<string, unknown>; result?: unknown; text?: string }[]; toolResults?: { text: string }[] }[]) {
    for (const u of m.toolUses ?? []) {
      const out = u.result as { backgroundTaskId?: unknown } | undefined
      const id = typeof out?.backgroundTaskId === 'string' ? out.backgroundTaskId : BACKGROUND_ID.exec(u.text ?? '')?.[1]
      if (u.tool === 'Bash' && id !== undefined) started.set(id, describe({ tool: 'Bash', ...u.input }) ?? 'Komut')
      const stopped = u.input.task_id ?? u.input.shell_id
      if (u.tool === 'TaskStop' && typeof stopped === 'string') ended.add(stopped)
    }
    const texts = [m.text ?? '', ...(m.toolResults ?? []).map(r => r.text)]
    for (const t of texts) for (const n of t.matchAll(NOTICE)) if (n[1] !== undefined) ended.add(n[1])
  }
  const known = new Set((await read($, jobs)).map(j => j.id))
  const add: Job[] = [...started].filter(([id]) => !ended.has(id) && !known.has(id)).map(([id, label]) => ({ id, label, status: 'running', started: Date.now() }))
  if (add.length > 0) await update($, jobs, list => [...list, ...add].slice(-12))
}

// The whiteboard's figures. The day's and month's tallies live in $.store, shared
// by every session; this atom mirrors them so the pane redraws when they change.
const stats = atom({ plugin: 'ofis', key: 'stats' } as const, { cacheRead: 0, input: 0, day: { done: 0, ms: 0, files: 0 } } as Stats, { shape: 'stats-1' })
type Day = { ids: string[]; ms: number; files: string[] }
type Month = Record<string, number>
const dayKey = (t: number) => `day-${new Date(t).toISOString().slice(0, 10)}`
const monthKey = (t: number) => `month-${new Date(t).toISOString().slice(0, 7)}`
type Store = { store: { get: (key: string) => Promise<unknown>; set: (key: string, value: never) => Promise<unknown> } }
const getDay = async ($: Store, t: number): Promise<Day> => ({ ids: [], ms: 0, files: [], ...((await $.store.get(dayKey(t))) as Partial<Day> | undefined) })
const put = ($: Store, key: string, value: unknown) => $.store.set(key, value as never)

// Counts finished agents into today's and this month's tallies, once each.
// ponytail: read-then-write without ifVersion; two sessions finishing at the same instant may lose one count.
const tally = async ($: Store & Parameters<typeof update>[0], list: readonly Worker[]) => {
  const now = Date.now()
  const day = await getDay($, now)
  const fresh = list.filter(w => w.id !== MAIN && w.status === 'completed' && w.ended !== undefined && dayKey(w.ended) === dayKey(now) && !day.ids.includes(w.id))
  let month = ((await $.store.get(monthKey(now))) ?? {}) as Month
  if (fresh.length > 0) {
    month = { ...month }
    for (const w of fresh) month[w.type] = (month[w.type] ?? 0) + 1
    day.ids = [...day.ids, ...fresh.map(w => w.id)].slice(-500)
    day.ms += fresh.reduce((n, w) => n + ((w.ended ?? now) - w.started), 0)
    await put($, dayKey(now), day)
    await put($, monthKey(now), month)
  }
  const best = Object.entries(month).sort((a, b) => b[1] - a[1])[0]
  const shown = { done: day.ids.length, ms: day.ms, files: day.files.length }
  const star = best === undefined ? undefined : { type: best[0], count: best[1] }
  const was = await read($, stats)
  if (JSON.stringify(was.day) !== JSON.stringify(shown) || JSON.stringify(was.star) !== JSON.stringify(star)) {
    await update($, stats, s => ({ ...s, day: shown, star }))
  }
}

// A file edited today, counted once for the whiteboard.
const touchFile = async ($: Store, path: string) => {
  const now = Date.now()
  const day = await getDay($, now)
  if (day.files.includes(path)) return
  day.files = [...day.files, path].slice(-1000)
  await put($, dayKey(now), day)
}

const READS = new Set(['Read', 'Grep', 'Glob', 'LS', 'NotebookRead'])
const EDITS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const lines = (text: unknown) => (typeof text === 'string' && text !== '' ? text.split('\n').length : 0)
// Lines an edit adds and removes, read from its input.
type Diff = { added: number; removed: number }
const diffOf = (tool: string, args: Record<string, unknown>): Diff => {
  if (tool === 'Write') return { added: lines(args.content), removed: 0 }
  if (tool === 'Edit') return { added: lines(args.new_string), removed: lines(args.old_string) }
  if (tool === 'MultiEdit' && Array.isArray(args.edits)) {
    return (args.edits as Record<string, unknown>[]).reduce<Diff>((n, x) => ({ added: n.added + lines(x.new_string), removed: n.removed + lines(x.old_string) }), { added: 0, removed: 0 })
  }
  return { added: 0, removed: 0 }
}

// The quarter hour now; its change redraws the pane, so the light follows the time of day.
const quarter = atom({ plugin: 'ofis', key: 'quarter' } as const, 0, { shape: 'quarter-1' })
const quarterNow = () => Math.floor(Date.now() / 900000)

// The chosen look, kept in $.store so every session shows the same; the atom
// mirrors it so a change redraws the pane.
const theme = atom({ plugin: 'ofis', key: 'theme' } as const, 'klasik', { shape: 'theme-1' })
const THEME_KEY = 'theme'
const themeOf = (v: unknown): ThemeId => (isTheme(v) ? v : 'klasik')
// Picks up a theme another session chose.
const syncTheme = async ($: Store & Parameters<typeof update>[0]) => {
  const stored = themeOf(await $.store.get(THEME_KEY))
  if ((await read($, theme)) !== stored) await update($, theme, () => stored)
}

// The pane's zoom, 1 = the whole office fits.
const zoom = atom({ plugin: 'ofis', key: 'zoom' } as const, 1, { shape: 'zoom-1' })
const ZOOM_STEP = 1.25
const ZOOM_MIN = 0.5
const ZOOM_MAX = 4
const zoomBy = (factor: number) => (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * factor * 100) / 100))

// Keep in step with .claude-plugin/plugin.json: a hooks module cannot import JSON.
export const VERSION = '0.16.0'
const MANIFEST_URL = 'https://raw.githubusercontent.com/nullRefErr/claude-agent-office/main/.claude-plugin/plugin.json'
const CHECK_EVERY = 6 * 60 * 60 * 1000

// Reads the version GitHub has; a failed read keeps what was known.
const checkLatest = async ($: { http: { fetch: (url: string, init?: { timeoutMs?: number }) => Promise<{ ok: boolean; text: string }> } } & Parameters<typeof update>[0]) => {
  const res = await $.http.fetch(MANIFEST_URL, { timeoutMs: 10000 })
  if (!res.ok) return
  const version: unknown = JSON.parse(res.text)?.version
  if (typeof version === 'string' && version !== (await read($, latest))) await update($, latest, () => version)
}

// Spend is redrawn in steps (a tenth of a thousand tokens, a cent), not on every token.
const roundTokens = (n: number) => (n < 1000 ? n : Math.round(n / 100) * 100)
const roundUsd = (n: number) => Math.round(n * 100) / 100

const spend = (a: AgentInfo) => ({
  tokens: roundTokens((a.usage ?? []).reduce((n, u) => n + u.input_tokens + u.output_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens, 0)),
  usd: roundUsd(a.cost?.usd ?? 0),
})

const base = (path: unknown) => (typeof path === 'string' ? path.split('/').pop() ?? path : undefined)

// A few words on what a tool call works on, from its own arguments.
const describe = (e: Record<string, unknown>): string | undefined => {
  const text = (v: unknown) => (typeof v === 'string' && v.length > 0 ? v.replace(/\s+/g, ' ') : undefined)
  switch (e.tool) {
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      return base(e.file_path ?? e.notebook_path)
    case 'Bash':
      return text(e.description) ?? text(e.command)
    case 'Grep':
    case 'Glob':
      return text(e.pattern)
    case 'WebSearch':
      return text(e.query)
    case 'WebFetch':
      return typeof e.url === 'string' ? e.url.replace(/^https?:\/\//, '').split('/')[0] : undefined
    case 'Agent':
      return text(e.description)
    default:
      return undefined
  }
}

const FACES = ['👩‍💼', '👨‍💼', '🧑‍💻', '👩‍💻', '👨‍💻', '🧑‍🔬', '👩‍🔧', '🧑‍🎨']

const face = (id: string) => {
  let sum = 0
  for (const ch of id) {
    sum += ch.charCodeAt(0)
  }

  return FACES[sum % FACES.length]
}

const ACTIVITY: Record<string, string> = {
  Read: '📄 dosya okuyor',
  Grep: '🔎 arşivde arıyor',
  Glob: '🗂️ dosyaları karıştırıyor',
  Edit: '⌨️ yazıyor',
  Write: '⌨️ yazıyor',
  NotebookEdit: '⌨️ yazıyor',
  Bash: '🖥️ terminalde çalışıyor',
  WebSearch: '🌐 internette araştırıyor',
  WebFetch: '🌐 sayfa okuyor',
  Agent: '📞 yardım çağırıyor',
}

const doing = (w: Worker) => {
  if (w.status === 'completed') return '💤 işini bitirdi, masasında uyuyor'
  if (w.status === 'failed') return '😵 takıldı'
  if (w.status === 'stopped') return '🚪 erken çıktı'
  if (w.tool === undefined) return '🤔 düşünüyor'

  return ACTIVITY[w.tool] ?? (w.tool.startsWith('mcp__') ? '🔌 dış servisle konuşuyor' : `🛠️ ${w.tool} kullanıyor`)
}

const minutes = (since: number) => {
  const m = Math.floor((Date.now() - since) / 60000)

  return m < 1 ? 'az önce' : `${m} dk`
}

// The main conversation sits at a desk too, while a turn of it runs.
const MAIN = 'main'
const TURN_END: Record<string, Worker['status']> = { answer: 'completed', aborted: 'stopped', refusal: 'failed', error: 'failed' }
const headline = (text: string) => {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > 40 ? `${line.slice(0, 39)}…` : line
}

const FINISHED: Record<string, Worker['status']> = { completed: 'completed', failed: 'failed', killed: 'stopped' }

type Sync = { agent: { list: () => Promise<AgentInfo[]> }; session: { usage: () => Promise<{ cost?: { usd: number }; context: { percent?: number } }> } } & Store

// Reconciles the office with the engine's own list of agents, so a missed event
// never leaves a worker out or stuck at a desk.
// A desk for a worker starting now: the one it asks for if no one works there,
// else the lowest empty desk, else the desk of whoever has slept longest, else a new one.
const freeDesk = (list: Worker[], preferred?: number) => {
  const working = new Set(list.filter(w => w.status === 'working').map(w => w.desk))
  if (preferred !== undefined && !working.has(preferred)) return preferred
  const sleepers = list.filter(w => w.status !== 'working' && w.desk !== undefined && !working.has(w.desk))
  const held = new Set([...working, ...sleepers.map(w => w.desk)])
  for (let i = 0; i < MIN_DESKS; i++) if (!held.has(i)) return i
  const oldest = sleepers.sort((a, b) => (a.ended ?? 0) - (b.ended ?? 0))[0]
  if (oldest?.desk !== undefined) return oldest.desk
  let i = 0
  while (working.has(i)) i++
  return i
}

const sync = async ($: Sync & Parameters<typeof update>[0]) => {
  const live = (await $.agent.list()).filter(a => a.kind === 'local_agent')
  const now = Date.now()
  const list = await read($, workers)
  let next = list
  {
    for (const a of live) {
      const status = FINISHED[a.status] ?? 'working'
      const known = next.find(w => w.id === a.id)
      const { tokens, usd } = spend(a)
      if (known === undefined) {
        next = [...next, { id: a.id, type: a.type, task: a.description, status, started: now, desk: freeDesk(next), tokens, usd, ...(status === 'working' ? {} : { ended: now }) }]
        continue
      }
      if (known.tokens !== tokens || known.usd !== usd) {
        next = next.map(w => (w.id === a.id ? { ...w, tokens, usd } : w))
      }
      if (known.status !== status && known.status === 'working') {
        next = next.map(w => (w.id === a.id ? { ...w, status, tool: undefined, ended: now } : w))
      }
    }
    const ids = new Set(live.map(a => a.id))
    next = next.map(w => (w.status === 'working' && w.id !== MAIN && !ids.has(w.id) ? { ...w, status: 'completed', tool: undefined, ended: now } : w))
  }
  const usage = await $.session.usage()
  const usd = roundUsd(usage.cost?.usd ?? 0)
  if ((await read($, total)) !== usd) await update($, total, () => usd)
  const context = usage.context.percent === undefined ? undefined : Math.round(usage.context.percent)
  if ((await read($, stats)).context !== context) await update($, stats, s => ({ ...s, context }))
  await tally($, next)
  await syncTheme($)
  // Writes only on a real change: every write redraws the pane, which flickers.
  if (next.length !== list.length || next.some((w, i) => w !== list[i])) {
    // ponytail: keeps the last 20 workers; older ones leave the office.
    await update($, workers, () => next.slice(-20))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'ofis', description: 'Çalışan agentları ofis olarak gösteren paneli aç' })
    void $.ui.open({ id: PANE, title: TITLE })
    $.clock.every(3000, () => void sync($).catch(() => undefined))
    void checkLatest($).catch(() => undefined)
    void syncTheme($).catch(() => undefined)
    recovered = true
    void recoverJobs($).catch(() => undefined)
    $.clock.every(60000, () => void (async () => { if ((await read($, quarter)) !== quarterNow()) await update($, quarter, quarterNow) })().catch(() => undefined))
    $.clock.every(CHECK_EVERY, () => void checkLatest($).catch(() => undefined))

    return next(e)
  })

  on('command.run', { command: 'ofis' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'Ofis paneli açıldı.' }
  })

  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    const id = 'agentId' in result ? result.agentId : undefined

    if (id !== undefined) {
      await update($, workers, list => {
        const rest = list.filter(w => w.id !== id)
        const worker: Worker = { id, type: e.subagentType, task: e.description, status: 'working', started: Date.now(), desk: freeDesk(rest) }
        // ponytail: keeps the last 20 workers; older ones leave the office.
        return [...rest, worker].slice(-20)
      })
    }

    return result
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await update($, workers, list => {
        const me = list.find(w => w.id === MAIN)
        if (me?.status === 'working') return e.text === '' ? list : list.map(w => (w.id === MAIN ? { ...w, task: headline(e.text) } : w))
        const rest = list.filter(w => w.id !== MAIN)
        const task = e.text === '' ? me?.task ?? 'Devam ediyor' : headline(e.text)
        const worker: Worker = { id: MAIN, type: 'Ana sohbet', task, status: 'working', started: Date.now(), desk: freeDesk(rest, me?.desk) }
        return [...rest, worker].slice(-20)
      })
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const u = e.usage
    if (u !== undefined) {
      await update($, stats, s => ({ ...s, cacheRead: s.cacheRead + u.cache_read_input_tokens, input: s.input + u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens }))
    }
    if (e.agentId === undefined) {
      const status = TURN_END[e.reason] ?? 'completed'
      await update($, workers, list =>
        list.map(w => (w.id === MAIN && w.status === 'working' ? { ...w, status, tool: undefined, detail: undefined, ended: Date.now() } : w)),
      )
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const id = e.agentId ?? MAIN

    if (id !== undefined) {
      const list = await read($, workers)
      if (id !== MAIN && !list.some(w => w.id === id)) {
        await sync($)
      }
      const me = (await read($, workers)).find(w => w.id === id)
      const detail = describe(e as unknown as Record<string, unknown>)
      if (me?.status === 'working' && (me.tool !== e.tool || me.detail !== detail)) {
        await update($, workers, all => all.map(w => (w.id === id ? { ...w, tool: e.tool, detail } : w)))
      }
    }

    const args = e as unknown as Record<string, unknown>
    if (e.tool === 'TaskStop') {
      const task = args.task_id ?? args.shell_id
      if (typeof task === 'string') await update($, jobs, endJob(task, 'stopped'))
    }

    const result = await next(e)

    // The worker's tallies: what kind of call, the lines it changed, whether it failed.
    const kind = READS.has(e.tool) ? 'reads' : EDITS.has(e.tool) ? 'edits' : e.tool === 'Bash' ? 'runs' : undefined
    const failed = 'isError' in result && result.isError === true
    if (kind !== undefined || failed) {
      const diff = failed ? { added: 0, removed: 0 } : diffOf(e.tool, args)
      await update($, workers, all =>
        all.map(w =>
          w.id !== id
            ? w
            : {
                ...w,
                ...(kind === undefined ? {} : { [kind]: (w[kind] ?? 0) + 1 }),
                added: (w.added ?? 0) + diff.added,
                removed: (w.removed ?? 0) + diff.removed,
                errors: (w.errors ?? 0) + (failed ? 1 : 0),
              },
        ),
      )
    }
    const path = args.file_path ?? args.notebook_path
    if (EDITS.has(e.tool) && !failed && typeof path === 'string') await touchFile($, path)

    // A command sent to the background gets a machine in the rack.
    const out = 'result' in result ? (result.result as { backgroundTaskId?: unknown } | undefined) : undefined
    if (e.tool === 'Bash' && typeof out?.backgroundTaskId === 'string') {
      const job: Job = { id: out.backgroundTaskId, label: describe(args) ?? 'Komut', status: 'running', started: Date.now() }
      // ponytail: keeps the last 12 jobs.
      await update($, jobs, list => [...list.filter(j => j.id !== job.id), job].slice(-12))
    }

    return result
  })

  // A background task's end comes back as a notification row naming its id and status.
  on('session.append', async ($, e, next) => {
    const text = textOf(e.message.content)
    if (text.includes('<task-notification>')) {
      const id = /<task-id>([^<]+)<\/task-id>/.exec(text)?.[1]
      const status = /<status>([^<]+)<\/status>/.exec(text)?.[1]
      if (id !== undefined && status !== undefined && (await read($, jobs)).some(j => j.id === id && j.status === 'running')) {
        await update($, jobs, endJob(id, JOB_END[status] ?? 'completed'))
      }
    }

    return next(e)
  })

  on('agent.report', async ($, e, next) => {
    await update($, workers, list =>
      list.map(w => (w.id === e.agentId ? { ...w, status: e.status, tool: undefined, detail: undefined, ended: w.ended ?? Date.now() } : w)),
    )

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    if (!recovered) {
      recovered = true
      void recoverJobs($).catch(() => undefined)
    }
    const list = await read($, workers)
    await read($, quarter)
    const look = themeOf(await read($, theme))

    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Svg, Box, Button, Text } = $.ui.resolve(e)
      const z = await read($, zoom)
      const working = list.filter(w => w.status === 'working').length
      const scene = officeScene(list, Date.now(), true, await read($, total), undefined, { current: VERSION, latest: await read($, latest) }, await read($, jobs), await read($, stats), look)
      // ponytail: pane width guessed from its columns; tune PX_PER_COLUMN if it draws too small or too wide.
      // Wide enough for the pane, small enough that the desks fit its height.
      const byWidth = Math.min(900, Math.max(240, (e.viewport?.columns ?? 60) * PX_PER_COLUMN))
      const byHeight = ((e.viewport?.rows ?? 60) * PX_PER_ROW * scene.width) / scene.desksHeight
      const width = Math.round(Math.max(200, Math.min(byWidth, byHeight)) * z)

      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" gap={1} alignItems="center">
            <Button key="zoom-out" label="−" hotkey="-" onPress={async () => void (await update($, zoom, zoomBy(1 / ZOOM_STEP)))} />
            <Text dimColor>%{Math.round(z * 100)}</Text>
            <Button key="zoom-in" label="+" hotkey="=" onPress={async () => void (await update($, zoom, zoomBy(ZOOM_STEP)))} />
            <Button key="zoom-fit" label="Sığdır" hotkey="0" onPress={async () => void (await update($, zoom, () => 1))} />
            <Button
              key="theme"
              label={`🎨 ${themeName(look)}`}
              hotkey="t"
              onPress={async () => {
                const next = nextTheme(themeOf(await read($, theme)))
                await put($, THEME_KEY, next)
                await update($, theme, () => next)
              }}
            />
          </Box>
          <Box overflowX="scroll">
            <Svg
              source={scene.svg}
              width={width}
              height={Math.round((width * scene.height) / scene.width)}
              alt={`Ofis: ${working} agent çalışıyor`}
              isInteractive
            />
          </Box>
        </Box>
      )
    }

    const { Box, Text } = $.ui.resolve(e)

    const busy = list.filter(w => w.status === 'working')
    const done = list.filter(w => w.status !== 'working').slice(-6).reverse()

    const desk = (w: Worker) => (
      <Box borderStyle="round" padding={1} flexDirection="column">
        <Text bold>
          {face(w.id)} {w.task}
        </Text>
        <Text dimColor>
          {w.type} · {minutes(w.started)}
        </Text>
        <Text dimColor={w.status !== 'working'}>{doing(w)}</Text>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>🏢 Çalışanlar ({busy.length})</Text>
        <Text dimColor>{versionLabel(VERSION, await read($, latest)).text}</Text>
        {busy.length === 0 && <Text dimColor>Ofis şu an boş. Bir agent başlayınca masasına oturur.</Text>}
        {busy.map(desk)}
        {done.length > 0 && <Text bold>🕒 Bugün çıkanlar</Text>}
        {done.map(desk)}
      </Box>
    )
  })
}
