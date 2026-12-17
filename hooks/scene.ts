import type { Job, Stats, Worker } from '../types'
import { SPRITES } from './sprites'
import { barrel, cityWindow, desertWindow, floorPattern, hazardWalk, lantern, lanternPost, ledLight, ledPanel, lightGradients, minDark, missionConsole, navajoRug, neonLamp, neonPole, neonRunner, neonSign, neonTube, oilLamp, oxygenTank, porthole, themeCss, wantedPosters } from './themes'
import type { ThemeId } from './themes'

// A pixel-art office drawn as one vector SVG. Units are sprite pixels; the
// viewBox scales the whole scene to the pane's width with crisp edges.

// Four desks a row, pushed together two by two, with one aisle between the
// pairs; at least three rows.
const COLS = 4
const MIN_ROWS = 3
const DESK_W = 48
const MARGIN = 16
const AISLE_W = 32
const W = MARGIN * 2 + DESK_W * COLS + AISLE_W
// Centre x of a desk column.
const deskX = (col: number) => MARGIN + DESK_W / 2 + col * DESK_W + (col >= COLS / 2 ? AISLE_W : 0)
const WALL = 44
const CELL_H = 128
// The fewest desks the office has; register.tsx fills these before adding rows.
export const MIN_DESKS = MIN_ROWS * COLS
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

const RESTING: Record<Worker['status'], string> = { working: '', completed: '💤 uyuyor', failed: '😵 takıldı', stopped: '🚪 erken çıktı' }

// The card under a desk: who, what kind, what it spent and what it is on now.
const card = (w: Worker, cx: number, y: number) => `<g${w.status === 'working' ? '' : ' class="resting"'}>
<rect x="${cx - 23}" y="${y}" width="46" height="53" rx="3" class="card"/>
<circle cx="${cx - 19}" cy="${y + 6.2}" r="1.4" class="${w.status === 'working' ? 'dot' : 'dot-off'}"/>
<text x="${cx - 16}" y="${y + 8}" class="name">${esc(cut(w.task, 14))}</text>
<text x="${cx - 20.5}" y="${y + 15}" class="role">${esc(cut(w.type, 10))} · ${minutes(w.started)}</text>
<text x="${cx - 20.5}" y="${y + 22}" class="tokens">${tokensText(w.tokens)}</text>
<text x="${cx + 20.5}" y="${y + 22}" text-anchor="end" class="usd">${usdText(w.usd)}</text>
<text x="${cx - 20.5}" y="${y + 28.5}" class="speed">${w.status === 'working' ? speedText(w) : ''}</text>
<text x="${cx + 20.5}" y="${y + 28.5}" text-anchor="end" class="${(w.errors ?? 0) > 0 ? 'errs' : 'errs-none'}">⚠ ${w.errors ?? 0}</text>
<line x1="${cx - 20.5}" y1="${y + 31.5}" x2="${cx + 20.5}" y2="${y + 31.5}" class="rule"/>
<text x="${cx - 20.5}" y="${y + 37.5}" class="counts">📄${w.reads ?? 0} ✏️${w.edits ?? 0} ⌨️${w.runs ?? 0}</text>
<text x="${cx + 20.5}" y="${y + 37.5}" text-anchor="end" class="diff"><tspan class="diff-add">+${w.added ?? 0}</tspan> <tspan class="diff-del">−${w.removed ?? 0}</tspan></text>
<text x="${cx - 20.5}" y="${y + 43.5}" class="now">${esc(w.status === 'working' ? activity(w.tool) : RESTING[w.status])}</text>
<text x="${cx - 20.5}" y="${y + 49.5}" class="detail">${w.status === 'working' ? esc(cut(w.detail ?? '', 19)) : ''}</text>
</g>`

// Tokens a minute since the worker started; blank in its first half minute.
const speedText = (w: Worker) => {
  const mins = (Date.now() - w.started) / 60000
  if (w.tokens === undefined || mins < 0.5) return ''
  const rate = w.tokens / mins
  return `⚡ ${rate >= 1000 ? `${(rate / 1000).toFixed(1)}K` : Math.round(rate)}/dk`
}

// The whiteboard on the wall: context window, prompt cache, today and the month's best.
const hm = (ms: number) => {
  const m = Math.round(ms / 60000)
  return m >= 60 ? `${Math.floor(m / 60)}sa ${m % 60}dk` : `${m}dk`
}
const whiteboard = (x: number, y: number, st: Stats) => {
  const ctx = st.context
  const tone = ctx === undefined ? 'wb-dim' : ctx < 60 ? 'wb-ok' : ctx < 85 ? 'wb-warn' : 'wb-bad'
  const cache = st.input > 0 ? `%${Math.round((st.cacheRead / st.input) * 100)}` : '—'
  const row = (k: number, text: string, cls = 'wb-text') => `<text x="${x + 3}" y="${y + 6 + k * 4.7}" class="${cls}">${text}</text>`
  return `<g>
<rect x="${x - 1}" y="${y - 1}" width="64" height="29" rx="1" class="wb-frame"/>
<rect x="${x}" y="${y}" width="62" height="27" class="wb"/>
${row(0, 'Bağlam')}
<rect x="${x + 17}" y="${y + 3.4}" width="26" height="3" rx=".6" class="wb-track"/>
<rect x="${x + 17}" y="${y + 3.4}" width="${(26 * Math.min(100, ctx ?? 0)) / 100}" height="3" rx=".6" class="${tone}-bar"/>
<text x="${x + 59}" y="${y + 6}" text-anchor="end" class="wb-text ${tone}">${ctx === undefined ? '—' : `%${ctx}`}</text>
${row(1, `Önbellek ${cache}`)}
${row(2, `Bugün: ${st.day.done} iş · ${hm(st.day.ms)}`)}
${row(3, `${st.day.files} dosya düzenlendi`)}
${row(4, st.star === undefined ? '🏆 Ayın çalışanı: —' : `🏆 ${esc(cut(st.star.type, 14))} ×${st.star.count}`, 'wb-star')}
<rect x="${x + 44}" y="${y + 25}" width="8" height="1.5" class="wb-marker"/>
</g>`
}

// A finished worker's card stays CARD_STAYS seconds, then fades out over CARD_FADE.
const CARD_STAYS = 120
const CARD_FADE = 2
const restingCard = (w: Worker, cx: number, y: number, now: number) => {
  const since = (now - (w.ended ?? now)) / 1000
  if (since >= CARD_STAYS + CARD_FADE) return ''
  return `<g class="card-out" style="animation-delay:${(-since).toFixed(2)}s">${card(w, cx, y)}</g>`
}

// Walking: sprite pixels per second, and the aisle between the two desk columns.
const SPEED = 40
// The aisle every desk is reached by (sprite-left x): the one between the pairs.
const aisleOf = (_col: number) => W / 2 - 8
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

// Negative delays tied to the clock, so a redraw does not restart a cycle.
const phase = (offset: number, period: number, now: number) => (offset - (now / 1000) % period - 2 * period).toFixed(2)

// The manager walks the aisle in a loop, stops beside each desk and cheers.
const SAYINGS = [
  'Harika gidiyorsun!', 'Bu sprint bizim! 🚀', 'Testler yeşil mi? ✅', 'Sen bir yıldızsın ⭐',
  'Cuma deploy yok!', 'Odaklan, başaracağız!', 'Müşteri bayılacak!', 'Bir commit daha! 💪',
  'Kahve benden ☕', 'Muhteşem kod!', 'Hedef: sıfır bug 🎯', 'Gurur duyuyorum!',
]
const STOP = 3
// Speaks at one stop in SPEAK_EVERY; at the others he only looks.
const SPEAK_EVERY = 4
// After each round he sits at his own desk this many seconds before the next.
const REST = 45

type Leg = { from: Point; to: Point; dur: number; say?: string; quiet?: boolean; face: 'l' | 'r' }

const BORED = ['Çok sıkıldım... 🥱', 'Kimse yok mu?', 'Bir iş gelse bari 😩', 'Off, çok sıkıcı...']

// With nobody at a desk, the manager stands at the head of the aisle and sighs.
// The manager's own desk in front of the top row, facing the team: chair,
// the manager when seated, the desk, a laptop seen from behind and a nameplate.
const MGR_ZONE = 44
const bossDesk = (top: number, seated: string) => `<g>
${use('chair', AISLE, top + 2)}
${seated}
${use('desk', W / 2 - 24, top + 5)}
<rect x="${W / 2 + 10}" y="${top + 15}" width="12" height="8" rx="1" class="laptop"/><rect x="${W / 2 + 15}" y="${top + 18}" width="2" height="2" class="laptop-logo"/>
<rect x="${W / 2 + 8}" y="${top + 23}" width="16" height="1.5" class="laptop"/>
${deskPlant(W / 2 - 21, top + 17, 1)}
<rect x="${W / 2 - 11}" y="${top + 26}" width="22" height="6" rx="1" class="plate"/>
<text x="${W / 2}" y="${top + 30.4}" text-anchor="middle" class="plate-text">MÜDÜR</text>
</g>`
const seatedBoss = (top: number, needed: Set<string>) => {
  needed.add('mgrwd1')
  return use('mgrwd1', AISLE, top - 3)
}

const idleManager = (top: number, now: number, needed: Set<string>) => {
  const lines = BORED.map((t, k) => `<text x="8" y="-3.8" text-anchor="middle" class="boss-text bored" style="animation-delay:${phase(k * 15, 60, now)}s">${esc(t)}</text>`).join('')
  const bubble = `<g transform="translate(${AISLE + 34} ${top + 10})"><rect x="-20" y="-10" width="56" height="9" rx="4.5" class="boss-bg"/><path d="M-14 -1l-3 3l5 -2z" class="boss-bg"/>${lines}</g>`
  return `${bossDesk(top, seatedBoss(top, needed))}${bubble}`
}

// The manager waiting in the aisle, for a drawing too big to animate.
const standingManager = (top: number, needed: Set<string>) => bossDesk(top, seatedBoss(top, needed))

// Visits only the desks someone sits at.
const manager = (rows: number, top: number, deskTop: number, now: number, needed: Set<string>, css: string[], occupied: ReadonlySet<number>) => {
  const legs: Leg[] = []
  // Leaves the desk round its right end, then down to the aisle.
  const seat: Point = [AISLE, top - 3]
  const side = AISLE + 30
  const front = deskTop - 6
  let at: Point = seat
  let said = 0
  const go = (to: Point) => {
    const dur = (Math.abs(to[0] - at[0]) + Math.abs(to[1] - at[1])) / SPEED
    if (dur > 0) legs.push({ from: at, to, dur, face: to[0] < at[0] ? 'l' : 'r' })
    at = to
  }
  const stop = (face: 'l' | 'r') => {
    legs.push({ from: at, to: at, dur: STOP, say: SAYINGS[said % SAYINGS.length], quiet: said++ % SPEAK_EVERY !== 0, face })
  }
  go([side, seat[1]])
  go([side, front])
  go([AISLE, front])
  for (let r = 0; r < rows; r++) {
    const lane = deskTop + r * CELL_H + 36
    for (let col = 0; col < COLS; col += 2) {
      const left = occupied.has(r * COLS + col)
      const right = occupied.has(r * COLS + col + 1)
      if (!left && !right) continue
      const aisle = aisleOf(col)
      go([at[0], lane])
      go([aisle, lane])
      if (left) { go([deskX(col) + 10, lane]); stop('l') }
      if (right) { go([deskX(col + 1) - 26, lane]); stop('r') }
      go([aisle, lane])
    }
  }
  go([AISLE, front])
  go([side, front])
  go([side, seat[1]])
  go(seat)

  const walking = legs.reduce((sum, leg) => sum + leg.dur, 0)
  const total = walking + REST
  const pct = (t: number) => ((t / total) * 100).toFixed(3)
  const delay = (-((now / 1000) % total)).toFixed(2)
  for (const d of ['d', 'u', 'r']) for (const f of [0, 1, 2]) needed.add(`mgrw${d}${f}`)

  let t = 0
  const patrol = legs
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
      const bubble = leg.say === undefined || leg.quiet === true
        ? ''
        : `<rect x="-20" y="-10" width="56" height="9" rx="4.5" class="boss-bg"/><path d="M6 -1l2 3l2 -3z" class="boss-bg"/><text x="8" y="-3.8" text-anchor="middle" class="boss-text">${esc(leg.say)}</text>`
      return `<g class="boss" style="animation:mg${i} ${total.toFixed(2)}s linear ${delay}s infinite">${body}${bubble}</g>`
    })
    .join('\n')
  // Seated at his desk for the rest of the loop.
  css.push(`@keyframes mgseat{0%,${pct(walking)}%{opacity:0}${Math.min(100, Number(pct(walking)) + 0.01).toFixed(3)}%,100%{opacity:1}}`)
  const seated = `<g style="opacity:0;animation:mgseat ${total.toFixed(2)}s linear ${delay}s infinite">${seatedBoss(top, needed)}</g>`
  return `${bossDesk(top, seated)}${patrol}`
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

// "z Z z" rising over a sleeper's head every few seconds, out of step between desks.
const snore = (x: number, y: number, seed: number, now: number) =>
  ['z', 'Z', 'z'].map((ch, k) => `<text x="${x + k * 3.2}" y="${y - k * 1.5}" class="zz zz${k}" style="animation-delay:${phase(k * 0.5 + (seed % 7) * 0.9, 6, now)}s">${ch}</text>`).join('')

// A sleeper seen from behind: shoulders slumped, the head dropped forward and
// over to one side onto the desk. The sprite is cut at the neck (row NECK).
const NECK = 13
const sleeper = (c: string, x: number, y: number, left: boolean) => `<g transform="translate(${x} ${y})">
<g clip-path="url(#sleep-body)"><g transform="translate(0 1.5)">${use(`${c}a`, 0, 0)}</g></g>
<g transform="translate(${left ? -2.5 : 2.5} 3) rotate(${left ? -38 : 38} 8 ${NECK})" clip-path="url(#sleep-head)">${use(`${c}a`, 0, 0)}</g>
</g>`

// The server rack: one machine per background command. Running ones blink,
// finished ones show green, red or grey and fade with their label after a while.
const RACK_SLOTS = 5
const serverRack = (x: number, y: number, jobs: readonly Job[], now: number) => {
  const shown = jobs
    .filter(j => j.status === 'running' || (now - (j.ended ?? now)) / 1000 < CARD_STAYS + CARD_FADE)
    .slice(-RACK_SLOTS)
  const slot = (k: number) => {
    const j = shown[k]
    const uy = y + 7 + k * 7
    const unit = `<rect x="${x + 2}" y="${uy}" width="22" height="6" class="unit"/><rect x="${x + 4}" y="${uy + 2}" width="8" height="2" class="vent"/>`
    if (j === undefined) return `${unit}<rect x="${x + 19}" y="${uy + 2}" width="2" height="2" class="led-off"/>`
    const leds = j.status === 'running'
      ? [0, 1, 2].map(n => `<rect x="${x + 14 + n * 3}" y="${uy + 2}" width="2" height="2" class="led-run" style="animation-delay:-${((hash(j.id) + n * 7) % 10) / 10}s"/>`).join('')
      : `<rect x="${x + 14}" y="${uy + 2}" width="8" height="2" class="led-${j.status}"/>`
    const label = `<text x="${x - 2}" y="${uy + 4.4}" text-anchor="end" class="job job-${j.status}">${esc(cut(j.label, 26))}</text>`
    const since = (now - (j.ended ?? now)) / 1000
    const fade = (body: string) => (j.status === 'running' ? body : `<g class="card-out" style="animation-delay:${(-since).toFixed(2)}s">${body}</g>`)
    return `${unit}${fade(`${leds}${label}`)}`
  }
  return `<g>
<rect x="${x}" y="${y}" width="26" height="${9 + RACK_SLOTS * 7}" rx="1" class="rack"/>
<text x="${x + 13}" y="${y + 4.6}" text-anchor="middle" class="rack-title">SUNUCU</text>
${Array.from({ length: RACK_SLOTS }, (_, k) => slot(k)).join('')}
</g>`
}

// How dark it is outside by the computer's local time: 0 by day (9:00-17:00),
// 1 at night (21:00-5:00), ramping between.
const darkness = (now: number) => {
  const d = new Date(now)
  const h = d.getHours() + d.getMinutes() / 60
  if (h >= 9 && h < 17) return 0
  if (h >= 21 || h < 5) return 1
  return h >= 17 ? (h - 17) / 4 : (9 - h) / 4
}

// A small window whose sky follows the hour: blue by day, orange at dusk and dawn, stars at night.
const windowView = (x: number, y: number, dark: number) => {
  const sky = dark < 0.2 ? 'sky-day' : dark > 0.8 ? 'sky-night' : 'sky-dusk'
  const extra = sky === 'sky-day'
    ? `<circle cx="${x + 12}" cy="${y + 5}" r="2.2" class="sun"/><rect x="${x + 2}" y="${y + 9}" width="6" height="2" rx="1" class="cloud"/>`
    : sky === 'sky-night'
      ? `<circle cx="${x + 11.5}" cy="${y + 5}" r="2" class="moon"/><circle cx="${x + 12.4}" cy="${y + 4.4}" r="1.7" class="sky-night"/>${[[3, 3], [6, 8], [4, 13], [13, 12]].map(([sx, sy]) => `<rect x="${x + (sx ?? 0)}" y="${y + (sy ?? 0)}" width=".8" height=".8" class="star"/>`).join('')}`
      : `<circle cx="${x + 8}" cy="${y + 15}" r="3" class="sun-low"/>`
  return `<g>
<rect x="${x - 1.5}" y="${y - 1.5}" width="19" height="21" rx=".8" class="win-frame"/>
<rect x="${x}" y="${y}" width="16" height="18" class="${sky}"/>
${extra}
<path d="M${x + 8} ${y}v18M${x} ${y + 9}h16" class="win-bar"/>
<rect x="${x - 2.5}" y="${y + 18}" width="21" height="1.6" class="win-sill"/>
</g>`
}

// Warm light: a soft radial glow, screen-blended over the dimmed room.
const glow = (x: number, y: number, rx: number, ry: number, strength = 1, delay = 0, light = 'warm') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${light})" opacity="${strength}" class="glow" style="animation-delay:-${delay}s"/>`

// A brass wall sconce with a cream shade.
const sconce = (x: number, y: number) => `<g>
<rect x="${x - 1.5}" y="${y + 3}" width="3" height="5" rx=".8" class="sconce-plate"/>
<path d="M${x} ${y + 5.5}q0 -3 0 -4" class="sconce-arm" fill="none"/>
<rect x="${x - 0.8}" y="${y + 0.5}" width="1.6" height="1.6" class="sconce-bulb"/>
<path d="M${x - 3} ${y + 1}l1 -4h4l1 4z" class="sconce-shade"/>
</g>`

// A small green banker's lamp on a desk; lit while someone works there.
const deskLamp = (x: number, y: number, lit: boolean) => `<g>
<rect x="${x - 2}" y="${y}" width="4" height="1.2" class="lamp-base"/>
<path d="M${x} ${y}v-4" class="lamp-arm"/>
<path d="M${x - 3} ${y - 4}q3 -3 6 0z" class="lamp-shade"/>
<rect x="${x - 2}" y="${y - 4.2}" width="4" height=".8" class="${lit ? 'lamp-on' : 'lamp-off'}"/>
</g>`

// An orange tabby curled up asleep on a floor cushion, breathing slowly.
const sleepingCat = (x: number, y: number, now: number) => `<g transform="translate(${x} ${y})">
<ellipse cx="0" cy="3" rx="13" ry="3" class="cat-shadow"/>
<rect x="-12" y="-4" width="24" height="8" rx="3" class="cushion"/>
<rect x="-12" y="-4" width="24" height="2.5" rx="1.2" class="cushion-hi"/>
<path d="M-12 -4l-1.5 -1M12 -4l1.5 -1M-12 4l-1.5 1M12 4l1.5 1" class="tassel"/>
<circle cx="0" cy="0" r=".9" class="cushion-button"/>
<g class="cat-breath" style="animation-delay:${phase(0, 4, now)}s">
<ellipse cx="1" cy="-3.5" rx="7.5" ry="4" class="cat"/>
<path d="M-2 -6.5h1.2M1 -7h1.2M4 -6.5h1.2" class="cat-stripe"/>
<circle cx="-5" cy="-3.2" r="3.2" class="cat"/>
<path d="M-7.6 -5.2l.3 -2.6l2 1.6zM-4.6 -6.2l1.2 -2.2l1.1 2.3z" class="cat"/>
<path d="M-7.1 -5.6l.2 -1.4l1 .9z" class="cat-ear"/>
<path d="M-6.9 -3.4q.6 .7 1.2 0M-4.5 -3.4q.6 .7 1.2 0" class="cat-eye" fill="none"/>
<rect x="-5.6" y="-2" width=".8" height=".6" class="cat-nose"/>
<path d="M8 -1.5q-2 2.5 -8 2.2q-4 -.2 -5 -1" class="cat-tail" fill="none"/>
</g>
<text x="-7" y="-8" class="zz cat-zz" style="animation-delay:${phase(1, 6, now)}s">z</text>
</g>`

// A robot vacuum cleaning its way round the floor in a loop, LED blinking.
const ROOMBA_SPEED = 10
const roomba = (points: readonly Point[], now: number, css: string[]) => {
  const loop = [...points, points[0] ?? [0, 0]]
  const lens = loop.slice(1).map(([x, y], i) => Math.abs(x - (loop[i]?.[0] ?? x)) + Math.abs(y - (loop[i]?.[1] ?? y)))
  const total = lens.reduce((a, b) => a + b, 0)
  let run = 0
  const frames = loop.map(([x, y], i) => {
    const at = i === 0 ? 0 : (run += lens[i - 1] ?? 0)
    return `${((at / total) * 100).toFixed(3)}%{transform:translate(${x}px,${y}px)}`
  })
  const period = total / ROOMBA_SPEED
  css.push(`@keyframes roomba{${frames.join('')}}`)
  return `<g style="animation:roomba ${period.toFixed(1)}s linear ${(-((now / 1000) % period)).toFixed(2)}s infinite">
<ellipse cx="0" cy="1.5" rx="5" ry="2" class="cat-shadow"/>
<circle r="4.5" class="roomba"/><circle r="3.4" class="roomba-top"/>
<rect x="-2.5" y="-4.4" width="5" height="1.2" rx=".6" class="roomba-bumper"/>
<circle cx="1.6" cy="-1.4" r=".6" class="roomba-led"/>
</g>`
}

// Each theme's props, in the same slots: the wall piece left of the whiteboard,
// the two wall lights, the window, the cooler, the lamp by the manager, the
// runner down the aisle, the desk lamps, and whether desks grow cacti.
type Decor = {
  wallArt: (x: number, y: number) => string
  wallLight: (x: number, y: number, right: boolean) => string
  window: (x: number, y: number, dark: number) => string
  cooler: (x: number, y: number) => string
  bossLamp: (x: number, y: number) => string
  runner: (x: number, y: number, w: number, h: number) => string
  deskLamp: (x: number, y: number, lit: boolean) => string
  cacti: boolean
}
const decorOf = (theme: ThemeId): Decor => {
  switch (theme) {
    case 'cyberpunk':
      return { wallArt: neonSign, wallLight: (x, y, right) => neonTube(x, y, right), window: x => cityWindow(x, 8), cooler: (x, y) => waterCooler(x, y), bossLamp: neonPole, runner: neonRunner, deskLamp: neonLamp, cacti: false }
    case 'western':
      return { wallArt: (x, y) => wantedPosters(x - 2, y - 2), wallLight: lantern, window: desertWindow, cooler: barrel, bossLamp: lanternPost, runner: navajoRug, deskLamp: oilLamp, cacti: true }
    case 'uzay':
      return { wallArt: missionConsole, wallLight: ledLight, window: x => porthole(x, 8), cooler: (x, y) => waterCooler(x, y), bossLamp: oxygenTank, runner: hazardWalk, deskLamp: ledPanel, cacti: false }
    default:
      return { wallArt: aquarium, wallLight: sconce, window: windowView, cooler: (x, y) => waterCooler(x, y), bossLamp: floorLamp, runner: (x, y, w, h) => persianRug(x, y, w, h), deskLamp, cacti: false }
  }
}

// A standing lamp in the corner of the room.
const floorLamp = (x: number, y: number) => `<g>
<path d="M${x} ${y}v-26" class="floor-lamp-pole"/>
<rect x="${x - 3}" y="${y - 0.5}" width="6" height="1.5" rx=".7" class="lamp-base"/>
<path d="M${x - 4} ${y - 26}l1.5 -6h5l1.5 6z" class="floor-lamp-shade"/>
</g>`

// Hidden until the walk ends, then shown for good.
const arrive = (content: string, at: number) => `<g class="arrive" style="animation-delay:${at.toFixed(2)}s">${content}</g>`

export const officeScene = (list: readonly Worker[], now = Date.now(), animate = true, totalUsd = 0, level = animate ? 2 : 0, versions: Versions = { current: '', latest: '' }, jobs: readonly Job[] = [], stats: Stats = { cacheRead: 0, input: 0, day: { done: 0, ms: 0, files: 0 } }, theme: ThemeId = 'klasik'): { svg: string; width: number; height: number; desksHeight: number } => {
  // What moves, cut back step by step while the drawing is over the Svg source limit:
  // 2 everything, 1 no walking in, 0 the manager stands in the aisle too.
  const walks = level >= 2
  const patrols = level >= 1
  const busy = list.filter(w => w.status === 'working')
  // Finished workers sleep at their desks, most recent first.
  const resting = list.filter(w => w.status !== 'working').sort((a, b) => (b.ended ?? 0) - (a.ended ?? 0))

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
  const top = Math.max(1, ...[...deskOf.values()].map(i => i + 1))
  // At least MIN_ROWS full rows; working workers add rows, sleepers never do.
  const desks = Math.max(MIN_DESKS, Math.ceil(top / COLS) * COLS)
  const sitter = new Map<number, Worker>()
  for (const [id, i] of deskOf) {
    const w = busy.find(b => b.id === id)
    if (w !== undefined) sitter.set(i, w)
  }
  // A sleeper keeps its desk while it is free, else takes a free one; with none left it goes home.
  for (const w of resting) {
    const free = w.desk !== undefined && w.desk < desks && !sitter.has(w.desk) ? w.desk : [...Array(desks).keys()].find(i => !sitter.has(i))
    if (free !== undefined) sitter.set(free, w)
  }
  const bossTop = WALL + 8
  const dark = Math.max(minDark(theme), darkness(now))
  const decor = decorOf(theme)
  const deskTop = bossTop + MGR_ZONE
  // The bottom of the office: the door workers walk in from.
  const loungeTop = deskTop + (desks / COLS) * CELL_H
  const height = loungeTop + 6

  const needed = new Set(['desk', 'pc', 'chair', 'shelf'])
  const cast = (w: Worker) => `c${hash(w.id) % CHARACTERS}`
  const body: string[] = []
  const walkers: string[] = []
  const css: string[] = []
  const deskAt = (i: number) => [deskX(i % COLS), deskTop + Math.floor(i / COLS) * CELL_H] as const

  // A rug in the middle of the office, between the desks.
  const rugW = 30
  const rugH = 84
  const rugArgs = [W / 2 - rugW / 2, (deskTop + loungeTop) / 2 - rugH / 2, rugW, rugH] as const
  body.push(decor.runner(...rugArgs))
  // Round the edges of the room and down the aisle, under the desks' cards.
  const lane = deskTop - 4
  const floor = loungeTop - 8
  body.push(roomba([[W / 2, lane], [W / 2, floor], [W - 9, floor], [W - 9, lane], [9, lane], [9, floor], [W / 2, floor]], now, css))

  const lights: string[] = []
  for (let i = 0; i < desks; i++) {
    const [cx, y] = deskAt(i)
    const w = sitter.get(i)
    const lampX = i % 2 === 0 ? cx + 15 : cx - 15
    const lit = w?.status === 'working'
    if (lit) lights.push(glow(lampX, y + 26, 16, 11, 0.9, i * 0.7, 'lamp'))
    const plant = `${deskPlant(i % 2 === 0 ? cx - 20 : cx + 15, y + 28, decor.cacti ? 1 : i)}${decor.deskLamp(lampX, y + 26, lit)}`

    if (w === undefined) {
      body.push(`<g>${use('desk', cx - 24 + (i % 2 === 0 ? 2 : -2), y + 16)}${plant}${use('pc', cx - 8, y + 10)}${use('chair', cx - 8, y + 44)}</g>`)
      continue
    }

    const c = cast(w)
    if (w.status !== 'working') {
      // Head down on the desk, screen off, snoring now and then.
      needed.add(`${c}a`)
      body.push(`<g>
${use('desk', cx - 24 + (i % 2 === 0 ? 2 : -2), y + 16)}
${plant}
${use('pc', cx - 8, y + 10)}
${sleeper(c, cx - 8, y + 30, i % 2 === 0)}
${use('chair', cx - 8, y + 48)}
${w.status === 'completed' ? snore(cx + 4, y + 33, hash(w.id), now) : `<text x="${cx + 6}" y="${y + 32}" class="mark">${w.status === 'failed' ? '😵' : '🚪'}</text>`}
${restingCard(w, cx, y + 70, now)}
</g>`)
      continue
    }
    needed.add(`${c}a`).add(`${c}b`).add('pc1').add('pc2').add('pc3').add('chair')
    const delay = ((i % 4) * 0.15).toFixed(2)
    // Walks in at the door, up the aisle, then along the row to the chair.
    const aisle = aisleOf(i % COLS)
    const path: Point[] = [[aisle, loungeTop], [aisle, y + 40], [cx - 8, y + 40], [cx - 8, y + 30]]
    const elapsed = (now - w.started) / 1000
    const walking = walks && elapsed < length(path)
    if (walking) walkers.push(walker(c, path, elapsed, `i${i}`, needed, css))
    const seated = `<g class="bubble" style="animation-delay:${delay}s">
<rect x="${cx - 23}" y="${y}" width="46" height="11" rx="5.5" class="bubble-bg"/>
<path d="M${cx - 6} ${y + 11}l2 3l2 -3z" class="bubble-bg"/>
<text x="${cx}" y="${y + 7.8}" text-anchor="middle" class="bubble-text">${esc(activity(w.tool))}</text>
</g>
<g class="scr1">${use('pc1', cx - 8, y + 10)}</g>
<g class="scr2">${use('pc2', cx - 8, y + 10)}</g>
<g class="scr3">${use('pc3', cx - 8, y + 10)}</g>
<g class="frame-a" style="animation-delay:${delay}s">${use(`${c}a`, cx - 8, y + 30)}</g>
<g class="frame-b" style="animation-delay:${delay}s">${use(`${c}b`, cx - 8, y + 30)}</g>`
    body.push(`<g>
${use('desk', cx - 24 + (i % 2 === 0 ? 2 : -2), y + 16)}
${plant}
${use('pc', cx - 8, y + 10)}
${walking ? arrive(seated, length(path) - elapsed) : seated}
${use('chair', cx - 8, y + 48)}
${card(w, cx, y + 70)}
</g>`)
  }

  const boss = busy.length === 0 ? idleManager(bossTop, now, needed) : !patrols ? standingManager(bossTop, needed) : manager(desks / COLS, bossTop, deskTop, now, needed, css, new Set(deskOf.values()))
  const headline = `${busy.length === 0 ? 'Ofis boş' : `${busy.length} kişi çalışıyor`} · ${usdText(totalUsd)}`

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="100%" height="100%" preserveAspectRatio="xMidYMin meet" shape-rendering="crispEdges">
<style>
.card{fill:#241a13;opacity:.92;stroke:#6b4e34;stroke-width:.4}.dot{fill:#5fe3a1}
.name{font:600 4.6px sans-serif;fill:#fbf1e2}.role{font:600 3.8px sans-serif;fill:#f2c46d}.tokens{font:600 3.8px sans-serif;fill:#9fc3ff}
.usd{font:600 3.8px sans-serif;fill:#7fe0a8}.rule{stroke:#6b4e34;stroke-width:.3}.now{font:3.8px sans-serif;fill:#f3eefc}.detail{font:3.6px monospace;fill:#d9c7ad}
.bored{opacity:0;animation:bored 60s steps(1) infinite}@keyframes bored{0%{opacity:1}6.67%{opacity:0}}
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
.ver{font:600 3.6px sans-serif}.ver-plain{fill:#d9c7ad}.ver-ok{fill:#7fe0a8}.ver-old{fill:#ffcf5c}
.cal-page{fill:#f7f3ea}.cal-stack{fill:#bdb4a4}.cal-stack2{fill:#ddd5c6}.cal-head{fill:#c0392b}
.cal-month{font:700 2.2px sans-serif;fill:#fff}.cal-day{font:700 7px sans-serif;fill:#2a1a10}.cal-week{font:2.4px sans-serif;fill:#6b5f80}
.zz{font:700 5px sans-serif;fill:#e6edff;stroke:#3a2618;stroke-width:.35;paint-order:stroke;opacity:0;animation:zz 6s linear infinite}.zz1{font-size:6.5px}
@keyframes zz{0%{opacity:0;transform:translate(0,0)}8%{opacity:1}30%{opacity:.9;transform:translate(2px,-7px)}36%,100%{opacity:0;transform:translate(2px,-8px)}}
.dot-off{fill:#8a7a66}.resting{opacity:.8}
.card-out{animation:card-out ${CARD_STAYS + CARD_FADE}s linear forwards}@keyframes card-out{0%,${((CARD_STAYS / (CARD_STAYS + CARD_FADE)) * 100).toFixed(2)}%{opacity:1}100%{opacity:0}}
.laptop{fill:#3b3f4a}.laptop-logo{fill:#c9ced8}.plate{fill:#d9a441;stroke:#7a5a1e;stroke-width:.4}.plate-text{font:700 3.4px sans-serif;fill:#3a2a10}
.rack{fill:#22252e;stroke:#4a4f5c;stroke-width:.6}.rack-title{font:700 3px sans-serif;fill:#9aa3b5}.unit{fill:#363a46}.vent{fill:#2a2d36}
.led-off{fill:#4a4f5c}.led-completed{fill:#5fe3a1}.led-failed{fill:#ff5c5c}.led-stopped{fill:#8a8fa0}
.led-run{fill:#5fe3a1;animation:led 1s steps(1) infinite}@keyframes led{0%{fill:#5fe3a1}50%{fill:#f2c46d}}
.job{font:600 3.2px sans-serif}.job-running{fill:#fbf1e2}.job-completed{fill:#7fe0a8}.job-failed{fill:#ff8a8a}.job-stopped{fill:#a9a3b8}
.boss{opacity:0}.boss-bg{fill:#fff4c2;stroke:#3a2618;stroke-width:.6}.boss-text{font:600 4.2px sans-serif;fill:#2a1a10}
.step{opacity:0}.arrive{opacity:0;animation:show .01s forwards}@keyframes show{from,to{opacity:1}}
.w0{animation:w0 .45s steps(1) infinite}.w1{animation:w1 .45s steps(1) infinite}.w2{animation:w2 .45s steps(1) infinite}
@keyframes w0{0%{opacity:1}33%{opacity:0}}@keyframes w1{0%{opacity:0}33%{opacity:1}66%{opacity:0}}@keyframes w2{0%{opacity:0}66%{opacity:1}}
${css.join('')}
.wall{fill:#7a5a40}.wall-top{fill:#4a3424}.base{fill:#3a2618}.rug{fill:#2a1a10;opacity:.6}.pill{fill:#2e1f15;opacity:.88}
.wainscot{fill:#5a3d27}.rail{fill:#8a6440}.panel{fill:none;stroke:#4a3020;stroke-width:.6}
.plank{fill:#5b3f2a}.plank-line{stroke:#47301f;stroke-width:.5}.plank-hi{fill:#614430}
.sconce-plate{fill:#3a2618}.sconce-arm{stroke:#c99a4a;stroke-width:.8}.sconce-shade{fill:#f2c98a}.sconce-bulb{fill:#fff1c9}
.lamp-base{fill:#3a2a1c}.lamp-arm{stroke:#3a2a1c;stroke-width:.7}.lamp-shade{fill:#2f5d3a}.lamp-off{fill:#2b2118}.lamp-on{fill:#ffe7a8}
.floor-lamp-pole{stroke:#2e2218;stroke-width:.9}.floor-lamp-shade{fill:#e8c48a}
.cushion{fill:#a8423a}.cushion-hi{fill:#c45a4c}.cushion-button{fill:#e0b04a}.tassel{stroke:#e0b04a;stroke-width:.7}.cat-shadow{fill:#1a0e05;opacity:.35}
.cat{fill:#e8923a;stroke:#a85a22;stroke-width:.35}.cat-tail{stroke:#c9742c;stroke-width:2.2;stroke-linecap:round}.cat-stripe{stroke:#b8652a;stroke-width:.8;stroke-linecap:round}
.cat-ear{fill:#f4b9a4;stroke:none}.cat-eye{stroke:#3a2214;stroke-width:.45;stroke-linecap:round}.cat-nose{fill:#d77a8a}.cat-zz{font-size:3.5px}
.cat-breath{transform-box:fill-box;transform-origin:50% 100%;animation:breathe 4s ease-in-out infinite}@keyframes breathe{50%{transform:scaleY(1.06)}}
.speed{font:600 3.4px sans-serif;fill:#ffcf7a}.errs{font:600 3.4px sans-serif;fill:#ff8a8a}.errs-none{font:600 3.4px sans-serif;fill:#8a7a66}
.counts{font:3.4px sans-serif;fill:#e8dcc8}.diff{font:600 3.4px monospace}.diff-add{fill:#7fe0a8}.diff-del{fill:#ff8a8a}
.wb-frame{fill:#b8b2a6}.wb{fill:#f4f1ea}.wb-text{font:600 3.3px sans-serif;fill:#2a3a5a}.wb-star{font:700 3.3px sans-serif;fill:#a8461e}.wb-track{fill:#d9d4ca}
.wb-ok{fill:#2f8a4a}.wb-warn{fill:#c27a12}.wb-bad{fill:#c0392b}.wb-dim{fill:#8a8478}.wb-ok-bar{fill:#3fae5a}.wb-warn-bar{fill:#e0a030}.wb-bad-bar{fill:#d64545}.wb-dim-bar{fill:#d9d4ca}.wb-marker{fill:#2f6bd6}
.win-frame{fill:#5a3d27}.win-bar{stroke:#5a3d27;stroke-width:1}.win-sill{fill:#8a6440}
.sky-day{fill:#8ec9f0}.sky-dusk{fill:#e8915a}.sky-night{fill:#1b2340}.sun{fill:#ffe27a}.sun-low{fill:#ffd36a}.cloud{fill:#f4f8fc}.moon{fill:#f2ecd0}.star{fill:#fff6c8}
.roomba{fill:#2b2d33}.roomba-top{fill:#3d4048}.roomba-bumper{fill:#1b1c20}.roomba-led{fill:#5fe3a1;animation:led 1.6s steps(1) infinite}
.glow{mix-blend-mode:screen;animation:flicker 5s ease-in-out infinite}@keyframes flicker{50%{opacity:.85}}
.title{font:600 6px sans-serif;fill:#fbf1e2}.headline{font:600 5.5px sans-serif;fill:#fbf1e2}
.name{font:600 5px sans-serif;fill:#fbf1e2}.meta{font:4.2px sans-serif;fill:#d9c7ad}.mark{font:8px sans-serif}
.bubble-bg{fill:#fff8ec;stroke:#3a2618;stroke-width:.6}.bubble-text{font:5px sans-serif;fill:#2a1a10}
.frame-a{animation:fa .5s steps(1) infinite}.frame-b{animation:fb .5s steps(1) infinite}
@keyframes fa{0%{opacity:1}50%{opacity:0}}@keyframes fb{0%{opacity:0}50%{opacity:1}}
.scr1{animation:s1 1.2s steps(1) infinite}.scr2{animation:s2 1.2s steps(1) infinite}.scr3{animation:s3 1.2s steps(1) infinite}
@keyframes s1{0%{opacity:1}33%{opacity:0}}@keyframes s2{0%{opacity:0}33%{opacity:1}66%{opacity:0}}@keyframes s3{0%{opacity:0}66%{opacity:1}}
.bubble{animation:float 3s ease-in-out infinite}@keyframes float{50%{transform:translateY(-1px)}}
${themeCss(theme)}
</style>
<defs>
${[...needed].map(symbol).join('\n')}
<clipPath id="sleep-head"><rect width="16" height="${NECK}"/></clipPath>
<clipPath id="sleep-body"><rect y="${NECK}" width="16" height="${32 - NECK}"/></clipPath>
<pattern id="rugdots" width="4" height="4" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="1" height="1" fill="#d9a441"/></pattern>
${floorPattern(theme)}
${lightGradients(theme)}
<radialGradient id="vignette" cx=".5" cy=".45" r=".75"><stop offset=".45" stop-color="#140a04" stop-opacity="0"/><stop offset="1" stop-color="#140a04" stop-opacity=".6"/></radialGradient>
</defs>
<rect width="${W}" height="${height}" fill="url(#tiles)"/>
<rect width="${W}" height="${WALL}" class="wall"/>
<rect width="${W}" height="6" class="wall-top"/>
${versions.current === '' ? '' : (() => { const v = versionLabel(versions.current, versions.latest); return `<text x="${W - 3}" y="4.4" text-anchor="end" class="ver ver-${v.tone}">${esc(v.text)}</text>` })()}
<rect y="${WALL - 15}" width="${W}" height="12" class="wainscot"/>
${Array.from({ length: Math.floor(W / 20) }, (_, k) => `<rect x="${k * 20 + 3}" y="${WALL - 13}" width="14" height="8" class="panel"/>`).join('')}
<rect y="${WALL - 16}" width="${W}" height="1.5" class="rail"/>
<rect y="${WALL - 3}" width="${W}" height="3" class="base"/>
${decor.wallLight(50, 14, false)}${decor.wallLight(200, 14, true)}${decor.window(169, 8, dark)}${decor.wallArt(8, 12)}
${whiteboard(56, 6, stats)}
${wallClock(W / 2 + 14, 14, now)}
${wallCalendar(W / 2 + 26, 9, now)}
${use('shelf', W - 42, 9)}
${decor.cooler(W - 13, WALL - 12)}
<rect x="4" y="${WALL + 2}" width="68" height="9" rx="4.5" class="pill"/>
<text x="38" y="${WALL + 8.4}" text-anchor="middle" class="headline">${headline}</text>
${serverRack(W - 46, bossTop - 4, jobs, now)}
${body.join('\n')}
${boss}
${walkers.join('\n')}
${decor.bossLamp(92, bossTop + 30)}
${sleepingCat(40, bossTop + 30, now)}
<rect width="${W}" height="${height}" fill="#fff1d2" opacity="${(0.07 * (1 - dark)).toFixed(3)}"/>
<rect width="${W}" height="${height}" fill="#0d0703" opacity="${(0.04 + 0.4 * dark).toFixed(3)}"/>
<rect width="${W}" height="${height}" fill="url(#vignette)" opacity="${(0.35 + 0.65 * dark).toFixed(3)}"/>
<g opacity="${(0.35 + 0.65 * dark).toFixed(3)}">
${glow(50, 16, 20, 16, 1, 0)}
${glow(200, 16, 22, 16, 1, 2)}
${glow(92, bossTop + 2, 22, 20, 0.9, 1)}
${Array.from({ length: desks / COLS }, (_, r) => [0, 2].map(c => glow((deskX(c) + deskX(c + 1)) / 2, deskTop + r * CELL_H + 40, 50, 30, 0.45, r + c)).join('')).join('')}
${lights.join('')}
</g>
</svg>`

  // Past the Svg source limit the coffee corner sits still first, so the manager
  // and the walks stay; only if that is still too big does everything stop.
  if (level > 0 && svg.length > 125000) return officeScene(list, now, animate, totalUsd, level - 1, versions, jobs, stats, theme)

  return { svg, width: W, height, desksHeight: loungeTop }
}
