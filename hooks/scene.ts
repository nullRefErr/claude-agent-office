import type { Worker } from '../types'
import { SPRITES } from './sprites'

// A pixel-art office drawn as one vector SVG. Units are sprite pixels; the
// viewBox scales the whole scene to the pane's width with crisp edges.

// Four desks a row, in pairs either side of an aisle; at least three rows.
const COLS = 4
const MIN_ROWS = 3
const CELL_W = 64
const W = COLS * CELL_W
const WALL = 44
const CELL_H = 116
// Sofas a row in the coffee corner, leaving room for the big plant.
const LOUNGE_PER_ROW = Math.floor((W - 36) / 40)
const CHARACTERS = 6

const hash = (id: string) => {
  let sum = 0
  for (const ch of id) {
    sum = (sum * 31 + ch.charCodeAt(0)) >>> 0
  }

  return sum
}

const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

const ACTIVITY: Record<string, string> = {
  Read: '📄 okuyor',
  Grep: '🔎 arıyor',
  Glob: '🗂️ karıştırıyor',
  Edit: '⌨️ yazıyor',
  Write: '⌨️ yazıyor',
  NotebookEdit: '⌨️ yazıyor',
  Bash: '🖥️ terminalde',
  WebSearch: '🌐 internette',
  WebFetch: '🌐 sayfa okuyor',
  Agent: '📞 yardım istiyor',
}

const activity = (tool: string | undefined) => {
  if (tool === undefined) return '🤔 düşünüyor'

  return ACTIVITY[tool] ?? (tool.startsWith('mcp__') ? '🔌 dış serviste' : `🛠️ ${cut(tool, 12)}`)
}

const minutes = (since: number) => {
  const m = Math.floor((Date.now() - since) / 60000)

  return m < 1 ? 'az önce' : `${m} dk`
}

const symbol = (name: string) => {
  const s = SPRITES[name]
  if (s === undefined) return ''

  return `<symbol id="${name}" viewBox="0 0 ${s.w} ${s.h}" width="${s.w}" height="${s.h}">${s.paths
    .map(([color, d]) => `<path fill="${color}" d="${d}"/>`)
    .join('')}</symbol>`
}

const use = (name: string, x: number, y: number) => `<use href="#${name}" x="${x}" y="${y}"/>`

const tokensText = (n: number | undefined) =>
  n === undefined || n === 0 ? '— token' : n < 1000 ? `${n} token` : n < 1e6 ? `${(n / 1000).toFixed(1)}K token` : `${(n / 1e6).toFixed(1)}M token`

const usdText = (n: number | undefined) => `$${(n ?? 0).toFixed(2)}`

// The card under a desk: who, what kind, what it spent and what it is on now.
const card = (w: Worker, cx: number, y: number) => `<g>
<rect x="${cx - 29}" y="${y}" width="58" height="40" rx="3" class="card"/>
<circle cx="${cx - 24}" cy="${y + 6.2}" r="1.6" class="dot"/>
<text x="${cx - 20.5}" y="${y + 8}" class="name">${esc(cut(w.task, 18))}</text>
<text x="${cx - 26}" y="${y + 15}" class="role">${esc(cut(w.type, 14))} · ${minutes(w.started)}</text>
<text x="${cx - 26}" y="${y + 22}" class="tokens">${tokensText(w.tokens)}</text>
<text x="${cx + 26}" y="${y + 22}" text-anchor="end" class="usd">${usdText(w.usd)}</text>
<line x1="${cx - 26}" y1="${y + 25.5}" x2="${cx + 26}" y2="${y + 25.5}" class="rule"/>
<text x="${cx - 26}" y="${y + 31}" class="now">${esc(activity(w.tool))}</text>
<text x="${cx - 26}" y="${y + 37}" class="detail">${esc(cut(w.detail ?? '', 24))}</text>
</g>`

// Walking: sprite pixels per second, and the aisle between the two desk columns.
const SPEED = 40
// The aisle beside a desk column (sprite-left x): one between each pair of columns.
const aisleOf = (col: number) => Math.floor(col / 2) * 2 * CELL_W + CELL_W - 8
const AISLE = aisleOf(0)

type Point = readonly [number, number]

const length = (pts: readonly Point[]) =>
  pts.slice(1).reduce((sum, [x, y], i) => sum + Math.abs(x - (pts[i]?.[0] ?? x)) + Math.abs(y - (pts[i]?.[1] ?? y)), 0) / SPEED

// One straight segment after another, each a group that shows only while it
// moves. Negative delays keep a redraw in step with the walk already under way.
const walker = (c: string, pts: readonly Point[], elapsed: number, uid: string, needed: Set<string>, css: string[]) => {
  let t = 0
  const out: string[] = []
  pts.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = pts[i] ?? [x1, y1]
    const dur = (Math.abs(x1 - x0) + Math.abs(y1 - y0)) / SPEED
    if (dur === 0) return
    const dir = y1 < y0 ? 'u' : y1 > y0 ? 'd' : 'r'
    const flip = x1 < x0
    const name = `m${uid}${i}`
    css.push(`@keyframes ${name}{from{transform:translate(${x0}px,${y0}px)}to{transform:translate(${x1}px,${y1}px)}}`)
    const frames = [0, 1, 2].map(f => {
      needed.add(`${c}w${dir}${f}`)
      return `<g class="w${f}">${use(`${c}w${dir}${f}`, 0, 0)}</g>`
    })
    const inner = flip ? `<g transform="translate(16 0) scale(-1 1)">${frames.join('')}</g>` : frames.join('')
    out.push(`<g class="step" style="animation:${name} ${dur.toFixed(2)}s linear ${(t - elapsed).toFixed(2)}s both,show ${dur.toFixed(2)}s ${(t - elapsed).toFixed(2)}s">${inner}</g>`)
    t += dur
  })

  return out.join('\n')
}

// The lounge: each sitter turns through four acts, its neighbour one act
// behind, so two of them are chatting at once.
const ACTS = ['chat', 'chat', 'read', 'coffee'] as const
const ACT_SECONDS = 7
const CHAT = ['😂', '☕?', '👍', '🎮 akşam?', '🍕', 'deploy?', '😅', 'bug çıktı!', '🏖️ tatil', 'haha', '🔥', 'toplantı?']

// Negative delays tied to the clock, so a redraw does not restart a cycle.
const phase = (offset: number, period: number, now: number) => (offset - (now / 1000) % period - 2 * period).toFixed(2)

const lounger = (c: string, w: Worker, i: number, x: number, y: number, now: number, needed: Set<string>) => {
  needed.add(`${c}sit`).add(`${c}r2`).add(`${c}f`).add(`${c}g`)
  const cycle = ACTS.length * ACT_SECONDS
  const armCup = w.status === 'completed' ? use('coffee', x + 22, y + 20) : ''
  const h = hash(w.id)
  const lines = [0, 1, 2].map(k => CHAT[(h + k * 5) % CHAT.length] ?? '')
  const scenes: Record<(typeof ACTS)[number], string> = {
    chat: `<g class="talk" style="animation-delay:${phase((i % 2) * 0.6, 1.2, now)}s">${use(`${c}f`, x + 8, y + 4)}</g>
<g class="talk2" style="animation-delay:${phase((i % 2) * 0.6, 1.2, now)}s">${use(`${c}g`, x + 8, y + 4)}</g>
<g class="say" style="animation-delay:${phase((i % 2) * 1.5, 3, now)}s">
<rect x="${x + 12}" y="${y - 4}" width="26" height="8" rx="4" class="bubble-bg"/>
${lines.map((t, k) => `<text x="${x + 25}" y="${y + 1.6}" text-anchor="middle" class="chat-text line" style="animation-delay:${phase(k * 3 + (i % 2) * 1.5, 9, now)}s">${esc(t)}</text>`).join('')}
</g>${armCup}`,
    read: `<g class="page" style="animation-delay:${phase(0, 1.6, now)}s">${use(`${c}sit`, x + 8, y + 4)}</g>
<g class="page2" style="animation-delay:${phase(0, 1.6, now)}s">${use(`${c}r2`, x + 8, y + 4)}</g>${armCup}`,
    coffee: `${use(`${c}f`, x + 8, y + 4)}
<g class="sip" style="animation-delay:${phase(0, 4, now)}s">${use('coffee', x + 6, y + 18)}</g>`,
  }

  return ACTS.map((act, k) => {
    // Act k shows while (phase + i) mod 4 == k.
    const at = ((((k - i) % ACTS.length) + ACTS.length) % ACTS.length) * ACT_SECONDS
    return `<g class="act" style="animation-delay:${phase(at, cycle, now)}s">${scenes[act]}</g>`
  }).join('\n')
}

// The manager walks the aisle in a loop, stops beside each desk and cheers.
const SAYINGS = [
  'Harika gidiyorsun!', 'Bu sprint bizim! 🚀', 'Testler yeşil mi? ✅', 'Sen bir yıldızsın ⭐',
  'Cuma deploy yok!', 'Odaklan, başaracağız!', 'Müşteri bayılacak!', 'Bir commit daha! 💪',
  'Kahve benden ☕', 'Muhteşem kod!', 'Hedef: sıfır bug 🎯', 'Gurur duyuyorum!',
]
const STOP = 3

type Leg = { from: Point; to: Point; dur: number; say?: string; face: 'l' | 'r' }

const BORED = ['Çok sıkıldım... 🥱', 'Kimse yok mu?', 'Bir iş gelse bari 😩', 'Off, çok sıkıcı...']

// With nobody at a desk, the manager stands at the head of the aisle and sighs.
const idleManager = (deskTop: number, now: number, needed: Set<string>) => {
  needed.add('mgrwd1')
  const lines = BORED.map((t, k) => `<text x="8" y="-3.8" text-anchor="middle" class="boss-text bored" style="animation-delay:${phase(k * 4, 16, now)}s">${esc(t)}</text>`).join('')
  return `<g transform="translate(${AISLE} ${deskTop + 36})">${use('mgrwd1', 0, 0)}<g><rect x="-20" y="-10" width="56" height="9" rx="4.5" class="boss-bg"/><path d="M6 -1l2 3l2 -3z" class="boss-bg"/>${lines}</g></g>`
}

// The manager waiting in the aisle, for a drawing too big to animate.
const standingManager = (deskTop: number, needed: Set<string>) => {
  needed.add('mgrwd1')
  return `<g transform="translate(${AISLE} ${deskTop + 36})">${use('mgrwd1', 0, 0)}</g>`
}

// Visits only the desks someone sits at.
const manager = (rows: number, deskTop: number, now: number, needed: Set<string>, css: string[], occupied: ReadonlySet<number>) => {
  const legs: Leg[] = []
  let at: Point = [AISLE, deskTop + 36]
  let said = 0
  const go = (to: Point) => {
    const dur = (Math.abs(to[0] - at[0]) + Math.abs(to[1] - at[1])) / SPEED
    if (dur > 0) legs.push({ from: at, to, dur, face: to[0] < at[0] ? 'l' : 'r' })
    at = to
  }
  const stop = (face: 'l' | 'r') => {
    legs.push({ from: at, to: at, dur: STOP, say: SAYINGS[said++ % SAYINGS.length], face })
  }
  for (let r = 0; r < rows; r++) {
    const lane = deskTop + r * CELL_H + 36
    for (let col = 0; col < COLS; col += 2) {
      const left = occupied.has(r * COLS + col)
      const right = occupied.has(r * COLS + col + 1)
      if (!left && !right) continue
      const aisle = aisleOf(col)
      go([at[0], lane])
      go([aisle, lane])
      if (left) { go([col * CELL_W + CELL_W / 2 + 10, lane]); stop('l') }
      if (right) { go([(col + 1) * CELL_W + CELL_W / 2 - 26, lane]); stop('r') }
      go([aisle, lane])
    }
  }
  go([AISLE, deskTop + 36])

  const total = legs.reduce((sum, leg) => sum + leg.dur, 0)
  const pct = (t: number) => ((t / total) * 100).toFixed(3)
  const delay = (-((now / 1000) % total)).toFixed(2)
  for (const d of ['d', 'u', 'r']) for (const f of [0, 1, 2]) needed.add(`mgrw${d}${f}`)

  let t = 0
  return legs
    .map((leg, i) => {
      const [x0, y0] = leg.from
      const [x1, y1] = leg.to
      const a = pct(t)
      const b = pct(t + leg.dur)
      t += leg.dur
      // Opacity snaps on and off a hair either side of the leg, so it never fades.
      const a2 = Math.min(100, Number(a) + 0.01).toFixed(3)
      const b2 = Math.min(100, Number(b) + 0.01).toFixed(3)
      const from = `transform:translate(${x0}px,${y0}px)`
      const to = `transform:translate(${x1}px,${y1}px)`
      css.push(`@keyframes mg${i}{0%,${a}%{opacity:0;${from}}${a2}%{opacity:1;${from}}${b}%{opacity:1;${to}}${b2}%,100%{opacity:${b2 === '100.000' ? 1 : 0};${to}}}`)
      const dir = leg.say !== undefined ? 'r' : y1 < y0 ? 'u' : y1 > y0 ? 'd' : 'r'
      const frames = leg.say !== undefined
        ? use(`mgrwr1`, 0, 0)
        : [0, 1, 2].map(f => `<g class="w${f}">${use(`mgrw${dir}${f}`, 0, 0)}</g>`).join('')
      const flip = dir === 'r' && leg.face === 'l'
      const body = flip ? `<g transform="translate(16 0) scale(-1 1)">${frames}</g>` : frames
      const bubble = leg.say === undefined
        ? ''
        : `<rect x="-20" y="-10" width="56" height="9" rx="4.5" class="boss-bg"/><path d="M6 -1l2 3l2 -3z" class="boss-bg"/><text x="8" y="-3.8" text-anchor="middle" class="boss-text">${esc(leg.say)}</text>`
      return `<g class="boss" style="animation:mg${i} ${total.toFixed(2)}s linear ${delay}s infinite">${body}${bubble}</g>`
    })
    .join('\n')
}

// A wall-mounted fish tank: water, sand, weed, three fish swimming to and fro, rising bubbles.
const FISH = 'M1 0h3v3h-3zM0 0h1v1h-1zM0 2h1v1h-1zM4 1h1v1h-1z'
const aquarium = (x: number, y: number) => {
  const fish = [
    { color: '#ff8a3d', y: 6, from: 2, to: 26, dur: 9, delay: 0 },
    { color: '#ffd23f', y: 11, from: 24, to: 3, dur: 7, delay: -3 },
    { color: '#ff5c8a', y: 15, from: 6, to: 22, dur: 11, delay: -6 },
  ]
  return `<g transform="translate(${x} ${y})">
<rect x="-1" y="-1" width="36" height="24" class="tank-frame"/>
<rect width="34" height="22" class="tank-water"/>
<rect width="34" height="2" class="tank-top"/>
<rect y="19" width="34" height="3" class="tank-sand"/>
<path d="M5 12h1v7h-1zM4 14h1v2h-1zM6 15h1v2h-1zM27 10h1v9h-1zM28 12h1v2h-1zM26 14h1v2h-1zM16 15h1v4h-1z" class="tank-weed"/>
<path d="M20 17h3v2h-3zM9 18h2v1h-2z" class="tank-rock"/>
${fish.map((f, i) => `<g class="fish fish${i}" style="animation-delay:${f.delay}s"><path d="${FISH}" fill="${f.color}"/><rect x="3" y="1" width="1" height="1" class="fish-eye"/></g>`).join('')}
${[7, 18, 29].map((bx, i) => `<rect x="${bx}" y="18" width="1" height="1" class="bubble-dot" style="animation-delay:${-i * 1.1}s"/>`).join('')}
<rect x="-2" y="22" width="38" height="2" class="tank-frame"/>
</g>`
}
const fishCss = [
  { y: 6, from: 2, to: 26, dur: 9 },
  { y: 11, from: 24, to: 3, dur: 7 },
  { y: 15, from: 6, to: 22, dur: 11 },
]
  .map((f, i) => {
    const out = f.to > f.from ? 1 : -1
    return `.fish${i}{animation:fish${i} ${f.dur}s steps(${Math.abs(f.to - f.from) * 2}) infinite;transform-box:fill-box}@keyframes fish${i}{0%{transform:translate(${f.from}px,${f.y}px) scaleX(${out})}49.9%{transform:translate(${f.to}px,${f.y}px) scaleX(${out})}50%{transform:translate(${f.to}px,${f.y}px) scaleX(${-out})}100%{transform:translate(${f.from}px,${f.y}px) scaleX(${-out})}}`
  })
  .join('')

// The wall clock shows the computer's local time: each hand turns once per
// period, started where the time of the drawing puts it.
const wallClock = (cx: number, cy: number, now: number) => {
  const d = new Date(now)
  const secs = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000
  const hand = (cls: string, len: number, period: number) =>
    `<line x1="${cx}" y1="${cy + 1}" x2="${cx}" y2="${cy - len}" class="${cls}" style="transform-origin:${cx}px ${cy}px;animation:turn ${period}s linear ${(-(secs % period)).toFixed(2)}s infinite"/>`
  const ticks = [0, 1, 2, 3].map(k => {
    const a = (k * Math.PI) / 2
    return `<rect x="${(cx + Math.sin(a) * 6 - 0.5).toFixed(1)}" y="${(cy - Math.cos(a) * 6 - 0.5).toFixed(1)}" width="1" height="1" class="clock-tick"/>`
  })
  return `<g shape-rendering="geometricPrecision"><circle cx="${cx}" cy="${cy}" r="8" class="clock-rim"/><circle cx="${cx}" cy="${cy}" r="7" class="clock-face"/>${ticks.join('')}
${hand('clock-hour', 3.5, 43200)}${hand('clock-min', 5.5, 3600)}${hand('clock-sec', 6, 60)}<circle cx="${cx}" cy="${cy}" r="0.8" class="clock-pin"/></g>`
}

// A Persian rug under the desks: fringe, navy border with gold dots, red field,
// a central medallion and corner pieces.
const persianRug = (x: number, y: number, w: number, h: number) => {
  const cx = x + w / 2
  const cy = y + h / 2
  const m = Math.min(w, h) * 0.22
  const fringe = Array.from({ length: Math.floor(w / 3) }, (_, i) => `M${x + 1 + i * 3} ${y - 3}v3M${x + 1 + i * 3} ${y + h}v3`).join('')
  const k = Math.round(Math.min(w, h) * 0.18)
  const corner = (px: number, py: number, dx: number, dy: number) => `M${px} ${py}h${dx * k}l${-dx * k} ${dy * k}z`
  const ix = x + 8
  const iy = y + 8
  const iw = w - 16
  const ih = h - 16
  return `<g>
<path d="${fringe}" class="rug-fringe"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" class="rug-navy"/>
<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" class="rug-dots" fill="url(#rugdots)"/>
<rect x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" class="rug-gold"/>
<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" class="rug-red"/>
<path d="${corner(ix, iy, 1, 1)}${corner(ix + iw, iy, -1, 1)}${corner(ix, iy + ih, 1, -1)}${corner(ix + iw, iy + ih, -1, -1)}" class="rug-navy"/>
<path d="M${cx} ${cy - m * 1.5}l${m} ${m * 1.5}l${-m} ${m * 1.5}l${-m} ${-m * 1.5}z" class="rug-medal"/>
<path d="M${cx} ${cy - m * 0.9}l${m * 0.6} ${m * 0.9}l${-m * 0.6} ${m * 0.9}l${-m * 0.6} ${-m * 0.9}z" class="rug-red rug-line"/>
<circle cx="${cx}" cy="${cy}" r="${(m * 0.25).toFixed(1)}" class="rug-cream"/>
<path d="M${cx} ${iy + 4}v${cy - m * 1.5 - iy - 6}M${cx} ${cy + m * 1.5 + 2}V${iy + ih - 4}" class="rug-vine"/>
</g>`
}

// A water dispenser: blue bottle upside down on a white cabinet with two taps.
const waterCooler = (x: number, y: number) => `<g>
<rect x="${x + 2}" y="${y}" width="8" height="11" rx="2" class="cooler-water"/>
<rect x="${x + 3}" y="${y + 1}" width="2" height="8" class="cooler-shine"/>
<rect x="${x + 4}" y="${y + 11}" width="4" height="2" class="cooler-water"/>
<rect x="${x}" y="${y + 13}" width="12" height="18" class="cooler-body"/>
<rect x="${x}" y="${y + 13}" width="12" height="2" class="cooler-top"/>
<rect x="${x + 2}" y="${y + 18}" width="2" height="2" class="cooler-cold"/><rect x="${x + 8}" y="${y + 18}" width="2" height="2" class="cooler-hot"/>
<rect x="${x + 2}" y="${y + 21}" width="8" height="3" class="cooler-tray"/>
<rect x="${x}" y="${y + 30}" width="12" height="1" class="cooler-tray"/>
</g>`

// A small potted plant for a desk corner; three kinds, picked by desk.
const deskPlant = (x: number, y: number, kind: number) => {
  const leaves = [
    `<path d="M${x + 2} ${y}h1v5h-1zM${x} ${y + 2}h2v1h-2zM${x + 3} ${y + 1}h2v1h-2zM${x + 4} ${y + 3}h1v2h-1zM${x} ${y + 4}h1v1h-1z" class="leaf"/>`,
    `<path d="M${x + 1} ${y + 1}h3v4h-3zM${x} ${y + 2}h5v2h-5z" class="cactus"/><rect x="${x + 2}" y="${y}" width="1" height="1" class="flower"/>`,
    `<path d="M${x} ${y + 3}h5v2h-5zM${x + 1} ${y + 1}h3v2h-3z" class="leaf"/><path d="M${x + 1} ${y}h1v1h-1zM${x + 3} ${y + 1}h1v1h-1z" class="flower"/>`,
  ]
  return `<g>${leaves[kind % 3]}<path d="M${x} ${y + 5}h5v1h-5zM${x + 1} ${y + 6}h3v2h-3z" class="pot"/></g>`
}

// Compares dotted version numbers: below zero when a is older than b.
const compareVersions = (a: string, b: string) => {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

export type Versions = { current: string; latest: string }

// The version line: up to date, a newer one on GitHub, or not checked yet.
export const versionLabel = (current: string, latest: string): { text: string; tone: 'ok' | 'old' | 'plain' } => {
  if (latest === '') return { text: `v${current}`, tone: 'plain' }
  if (compareVersions(current, latest) < 0) return { text: `v${current} · GitHub'da v${latest} var`, tone: 'old' }
  return { text: `v${current} · güncel`, tone: 'ok' }
}

// A tear-off wall calendar with today's month, day and weekday, in local time.
// ponytail: the day turns over only when the pane redraws (any agent change or a reload).
const MONTHS = ['OCA', 'ŞUB', 'MAR', 'NİS', 'MAY', 'HAZ', 'TEM', 'AĞU', 'EYL', 'EKİ', 'KAS', 'ARA']
const WEEKDAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
const wallCalendar = (x: number, y: number, now: number) => {
  const d = new Date(now)
  return `<g>
<rect x="${x + 1}" y="${y + 3}" width="12" height="13" class="cal-stack"/>
<rect x="${x + 0.5}" y="${y + 2.5}" width="12" height="13" class="cal-stack2"/>
<rect x="${x}" y="${y + 2}" width="12" height="13" class="cal-page"/>
<rect x="${x - 0.5}" y="${y}" width="13" height="3" class="cal-head"/>
<text x="${x + 6}" y="${y + 2.3}" text-anchor="middle" class="cal-month">${MONTHS[d.getMonth()]}</text>
<text x="${x + 6}" y="${y + 10.6}" text-anchor="middle" class="cal-day">${d.getDate()}</text>
<text x="${x + 6}" y="${y + 14}" text-anchor="middle" class="cal-week">${WEEKDAYS[d.getDay()]}</text>
</g>`
}

// Hidden until the walk ends, then shown for good.
const arrive = (content: string, at: number) => `<g class="arrive" style="animation-delay:${at.toFixed(2)}s">${content}</g>`

export const officeScene = (list: readonly Worker[], now = Date.now(), animate = true, totalUsd = 0, level = animate ? 3 : 0, versions: Versions = { current: '', latest: '' }): { svg: string; width: number; height: number; desksHeight: number } => {
  // What moves, cut back step by step while the drawing is over the Svg source limit:
  // 3 everything, 2 the coffee corner sits still, 1 no walking in or out,
  // 0 the manager stands in the aisle too.
  const lively = level >= 3
  const walks = level >= 2
  const patrols = level >= 1
  const busy = list.filter(w => w.status === 'working')
  const done = list.filter(w => w.status !== 'working').slice(-6).reverse()

  // Desks: each worker keeps the one it was given; older records get the lowest free one.
  const deskOf = new Map<string, number>()
  for (const w of busy) {
    if (w.desk !== undefined && ![...deskOf.values()].includes(w.desk)) deskOf.set(w.id, w.desk)
  }
  for (const w of busy) {
    if (deskOf.has(w.id)) continue
    let i = 0
    while ([...deskOf.values()].includes(i)) i++
    deskOf.set(w.id, i)
  }
  const back = (w: Worker) => walks && w.ended !== undefined && w.desk !== undefined && now - w.ended < 8000
  const used = [...deskOf.values(), ...done.filter(back).map(w => w.desk ?? 0)]
  const top = Math.max(1, ...used.map(i => i + 1))
  // At least MIN_ROWS full rows.
  const desks = Math.max(MIN_ROWS * COLS, Math.ceil(top / COLS) * COLS)
  const sitter = new Map([...deskOf].map(([id, i]) => [i, busy.find(w => w.id === id)]))
  const deskTop = WALL + 14
  const loungeTop = deskTop + (desks / COLS) * CELL_H
  const loungeRows = Math.ceil(done.length / LOUNGE_PER_ROW)
  const height = loungeTop + (done.length > 0 ? 16 + loungeRows * 58 : 0) + 6

  const needed = new Set(['floor', 'desk', 'pc', 'chair', 'shelf'])
  const cast = (w: Worker) => `c${hash(w.id) % CHARACTERS}`
  const body: string[] = []
  const walkers: string[] = []
  const css: string[] = []
  const deskAt = (i: number) => [(i % COLS) * CELL_W + CELL_W / 2, deskTop + Math.floor(i / COLS) * CELL_H] as const

  // A rug in the middle of the office, between the desks.
  const rugW = 64
  const rugH = 84
  body.push(persianRug(W / 2 - rugW / 2, (deskTop + loungeTop) / 2 - rugH / 2, rugW, rugH))

  for (let i = 0; i < desks; i++) {
    const [cx, y] = deskAt(i)
    const w = sitter.get(i)
    const plant = deskPlant(i % COLS === 0 ? cx - 20 : cx + 15, y + 28, i)

    if (w === undefined) {
      body.push(`<g>${use('desk', cx - 24, y + 16)}${plant}${use('pc', cx - 8, y + 10)}${use('chair', cx - 8, y + 44)}</g>`)
      continue
    }

    const c = cast(w)
    needed.add(`${c}a`).add(`${c}b`).add('pc1').add('pc2').add('pc3').add('chair')
    const delay = ((i % 4) * 0.15).toFixed(2)
    // Walks in from the lounge, up the aisle, then along the row to the chair.
    const aisle = aisleOf(i % COLS)
    const path: Point[] = [[aisle, loungeTop], [aisle, y + 40], [cx - 8, y + 40], [cx - 8, y + 30]]
    const elapsed = (now - w.started) / 1000
    const walking = walks && elapsed < length(path)
    if (walking) walkers.push(walker(c, path, elapsed, `i${i}`, needed, css))
    const seated = `<g class="bubble" style="animation-delay:${delay}s">
<rect x="${cx - 27}" y="${y}" width="54" height="11" rx="5.5" class="bubble-bg"/>
<path d="M${cx - 6} ${y + 11}l2 3l2 -3z" class="bubble-bg"/>
<text x="${cx}" y="${y + 7.8}" text-anchor="middle" class="bubble-text">${esc(activity(w.tool))}</text>
</g>
<g class="scr1">${use('pc1', cx - 8, y + 10)}</g>
<g class="scr2">${use('pc2', cx - 8, y + 10)}</g>
<g class="scr3">${use('pc3', cx - 8, y + 10)}</g>
<g class="frame-a" style="animation-delay:${delay}s">${use(`${c}a`, cx - 8, y + 30)}</g>
<g class="frame-b" style="animation-delay:${delay}s">${use(`${c}b`, cx - 8, y + 30)}</g>`
    body.push(`<g>
${use('desk', cx - 24, y + 16)}
${plant}
${use('pc', cx - 8, y + 10)}
${walking ? arrive(seated, length(path) - elapsed) : seated}
${use('chair', cx - 8, y + 48)}
${card(w, cx, y + 70)}
</g>`)
  }

  if (done.length > 0) {
    needed.add('sofa').add('coffee').add('bigplant')
    body.push(`<rect x="0" y="${loungeTop}" width="${W}" height="${height - loungeTop}" class="rug"/>`)
    body.push(`<text x="6" y="${loungeTop + 10}" class="title">☕ Kahve köşesi</text>`)
    body.push(use('bigplant', W - 30, loungeTop + 2))
    done.forEach((w, i) => {
      const c = cast(w)
      const x = 6 + (i % LOUNGE_PER_ROW) * 40
      const y = loungeTop + 16 + Math.floor(i / LOUNGE_PER_ROW) * 58
      const mark = w.status === 'failed' ? '😵' : '🚪'
      const badge = w.status === 'completed' ? '' : `<text x="${x + 26}" y="${y + 10}" class="mark">${mark}</text>`
      needed.add(`${c}sit`)
      const seated = lively
        ? `${lounger(c, w, i, x, y, now, needed)}${badge}`
        : `${use(`${c}sit`, x + 8, y + 4)}${w.status === 'completed' ? use('coffee', x + 22, y + 20) : badge}`
      let shown = seated
      if (back(w)) {
        // Walks from its chair down the aisle to its sofa.
        const [cx, dy] = deskAt(w.desk ?? 0)
        const aisle = aisleOf((w.desk ?? 0) % COLS)
        const path: Point[] = [[cx - 8, dy + 30], [cx - 8, dy + 40], [aisle, dy + 40], [aisle, y + 4], [x + 8, y + 4]]
        const elapsed = (now - (w.ended ?? now)) / 1000
        if (elapsed < length(path)) {
          walkers.push(walker(c, path, elapsed, `o${i}`, needed, css))
          shown = arrive(seated, length(path) - elapsed)
        }
      }
      body.push(`<g>
${use('sofa', x, y + 16)}
${shown}
<text x="${x + 16}" y="${y + 46}" text-anchor="middle" class="lounge-name">${esc(cut(w.task, 14))}</text>
<text x="${x + 16}" y="${y + 51.5}" text-anchor="middle" class="lounge-usd">${tokensText(w.tokens)} · ${usdText(w.usd)}</text>
</g>`)
    })
  }

  const boss = busy.length === 0 ? idleManager(deskTop, now, needed) : !patrols ? standingManager(deskTop, needed) : manager(desks / COLS, deskTop, now, needed, css, new Set(deskOf.values()))
  const headline = `${busy.length === 0 ? 'Ofis boş' : `${busy.length} kişi çalışıyor`} · ${usdText(totalUsd)}`

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="100%" height="100%" preserveAspectRatio="xMidYMin meet" shape-rendering="crispEdges">
<style>
.act{opacity:0;animation:act ${ACTS.length * ACT_SECONDS}s steps(1) infinite}@keyframes act{0%{opacity:1}${100 / ACTS.length}%{opacity:0}}
.talk{animation:fa 1.2s steps(1) infinite}.talk2{animation:fb 1.2s steps(1) infinite}
.page{animation:fa 1.6s steps(1) infinite}.page2{animation:fb 1.6s steps(1) infinite}
.say{animation:fa 3s steps(1) infinite}.line{opacity:0;animation:line 9s steps(1) infinite}@keyframes line{0%{opacity:1}33.3%{opacity:0}}
.sip{animation:sip 4s steps(1) infinite}@keyframes sip{0%{transform:translate(0,0)}60%{transform:translate(-1px,-5px)}85%{transform:translate(0,0)}}
.chat-text{font:4.2px sans-serif;fill:#241b33}
.card{fill:#1c1628;opacity:.92;stroke:#4a3d66;stroke-width:.4}.dot{fill:#5fe3a1}
.name{font:600 4.6px sans-serif;fill:#f3eefc}.role{font:600 3.8px sans-serif;fill:#f2c46d}.tokens{font:600 3.8px sans-serif;fill:#9fc3ff}
.usd{font:600 3.8px sans-serif;fill:#7fe0a8}.rule{stroke:#4a3d66;stroke-width:.3}.now{font:3.8px sans-serif;fill:#f3eefc}.detail{font:3.6px monospace;fill:#c9bde0}
.lounge-usd{font:3.4px sans-serif;fill:#c9bde0}
.bored{opacity:0;animation:bored 16s steps(1) infinite}@keyframes bored{0%{opacity:1}25%{opacity:0}}
.tank-frame{fill:#2b2f3a}.tank-water{fill:#3f86d4}.tank-top{fill:#8fc3f2}.tank-sand{fill:#d9c08a}.tank-weed{fill:#3fae5a}.tank-rock{fill:#7b7f8c}
.fish-eye{fill:#1b1b24}.bubble-dot{fill:#d8efff;animation:rise 3.3s linear infinite}@keyframes rise{from{transform:translateY(0);opacity:1}to{transform:translateY(-16px);opacity:0}}
${fishCss}
.clock-rim{fill:#c0392b}.clock-face{fill:#f7f3ea}.clock-tick{fill:#3a3346}.clock-pin{fill:#3a3346}
.clock-hour{stroke:#2b2533;stroke-width:1.2}.clock-min{stroke:#2b2533;stroke-width:.8}.clock-sec{stroke:#d63b3b;stroke-width:.4}
@keyframes turn{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.rug-navy{fill:#1f2a5a}.rug-red{fill:#8e1f2c}.rug-gold{fill:#d9a441}.rug-medal{fill:#1f2a5a;stroke:#d9a441;stroke-width:1}
.rug-line{stroke:#d9a441;stroke-width:.6}.rug-cream{fill:#f1e2c0}.rug-vine{stroke:#d9a441;stroke-width:.8;stroke-dasharray:2 2}
.rug-fringe{stroke:#efe4cc;stroke-width:.8}
.cooler-water{fill:#5aa9e6}.cooler-shine{fill:#a9d6f5}.cooler-body{fill:#eef0f4}.cooler-top{fill:#c9ced8}.cooler-tray{fill:#7b8190}
.cooler-cold{fill:#3b7fd6}.cooler-hot{fill:#d64545}
.leaf{fill:#47a85a}.cactus{fill:#5f9e4a}.flower{fill:#ff7aa8}.pot{fill:#b5603b}
.ver{font:600 3.6px sans-serif}.ver-plain{fill:#c9bde0}.ver-ok{fill:#7fe0a8}.ver-old{fill:#ffcf5c}
.cal-page{fill:#f7f3ea}.cal-stack{fill:#bdb4a4}.cal-stack2{fill:#ddd5c6}.cal-head{fill:#c0392b}
.cal-month{font:700 2.2px sans-serif;fill:#fff}.cal-day{font:700 7px sans-serif;fill:#241b33}.cal-week{font:2.4px sans-serif;fill:#6b5f80}
.boss{opacity:0}.boss-bg{fill:#fff4c2;stroke:#2f2542;stroke-width:.6}.boss-text{font:600 4.2px sans-serif;fill:#241b33}
.step{opacity:0}.arrive{opacity:0;animation:show .01s forwards}@keyframes show{from,to{opacity:1}}
.w0{animation:w0 .45s steps(1) infinite}.w1{animation:w1 .45s steps(1) infinite}.w2{animation:w2 .45s steps(1) infinite}
@keyframes w0{0%{opacity:1}33%{opacity:0}}@keyframes w1{0%{opacity:0}33%{opacity:1}66%{opacity:0}}@keyframes w2{0%{opacity:0}66%{opacity:1}}
${css.join('')}
.wall{fill:#5b4a7a}.wall-top{fill:#463860}.base{fill:#2f2542}.rug{fill:#1f1930;opacity:.6}.pill{fill:#2f2542;opacity:.85}
.title{font:600 6px sans-serif;fill:#f3eefc}.headline{font:600 5.5px sans-serif;fill:#f3eefc}
.name{font:600 5px sans-serif;fill:#f3eefc}.meta{font:4.2px sans-serif;fill:#c9bde0}.mark{font:8px sans-serif}.lounge-name{font:4.2px sans-serif;fill:#f3eefc}
.bubble-bg{fill:#ffffff;stroke:#2f2542;stroke-width:.6}.bubble-text{font:5px sans-serif;fill:#241b33}
.frame-a{animation:fa .5s steps(1) infinite}.frame-b{animation:fb .5s steps(1) infinite}
@keyframes fa{0%{opacity:1}50%{opacity:0}}@keyframes fb{0%{opacity:0}50%{opacity:1}}
.scr1{animation:s1 1.2s steps(1) infinite}.scr2{animation:s2 1.2s steps(1) infinite}.scr3{animation:s3 1.2s steps(1) infinite}
@keyframes s1{0%{opacity:1}33%{opacity:0}}@keyframes s2{0%{opacity:0}33%{opacity:1}66%{opacity:0}}@keyframes s3{0%{opacity:0}66%{opacity:1}}
.bubble{animation:float 3s ease-in-out infinite}@keyframes float{50%{transform:translateY(-1px)}}
</style>
<defs>
${[...needed].map(symbol).join('\n')}
<pattern id="rugdots" width="4" height="4" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="1" height="1" fill="#d9a441"/></pattern>
<pattern id="tiles" width="16" height="16" patternUnits="userSpaceOnUse">${use('floor', 0, 0)}</pattern>
</defs>
<rect width="${W}" height="${height}" fill="url(#tiles)"/>
<rect width="${W}" height="${WALL}" class="wall"/>
<rect width="${W}" height="6" class="wall-top"/>
${versions.current === '' ? '' : (() => { const v = versionLabel(versions.current, versions.latest); return `<text x="${W - 3}" y="4.4" text-anchor="end" class="ver ver-${v.tone}">${esc(v.text)}</text>` })()}
<rect y="${WALL - 3}" width="${W}" height="3" class="base"/>
${aquarium(8, 12)}
${wallClock(W / 2 - 4, 14, now)}
${wallCalendar(W / 2 + 8, 9, now)}
${use('shelf', W - 42, 9)}
${waterCooler(W - 13, WALL - 12)}
<rect x="${W / 2 - 34}" y="${WALL + 2}" width="68" height="9" rx="4.5" class="pill"/>
<text x="${W / 2}" y="${WALL + 8.4}" text-anchor="middle" class="headline">${headline}</text>
${body.join('\n')}
${boss}
${walkers.join('\n')}
</svg>`

  // Past the Svg source limit the coffee corner sits still first, so the manager
  // and the walks stay; only if that is still too big does everything stop.
  if (level > 0 && svg.length > 125000) return officeScene(list, now, animate, totalUsd, level - 1, versions)

  return { svg, width: W, height, desksHeight: loungeTop }
}
