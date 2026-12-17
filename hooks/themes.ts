// The office's looks. 'klasik' is the warm, dim office the scene draws by
// default; the others swap its colours, its floor, its light and a few props.

export type ThemeId = 'klasik' | 'cyberpunk' | 'western' | 'uzay'

export const THEMES: readonly { id: ThemeId; name: string }[] = [
  { id: 'klasik', name: 'Klasik' },
  { id: 'cyberpunk', name: 'Cyberpunk' },
  { id: 'western', name: 'Western' },
  { id: 'uzay', name: 'Uzay İstasyonu' },
]

export const isTheme = (v: unknown): v is ThemeId => THEMES.some(t => t.id === v)
export const nextTheme = (id: ThemeId): ThemeId => {
  const i = THEMES.findIndex(t => t.id === id)
  return THEMES[(i + 1) % THEMES.length]?.id ?? 'klasik'
}
export const themeName = (id: ThemeId) => THEMES.find(t => t.id === id)?.name ?? id

// Floor tile pattern, always id "tiles".
export const floorPattern = (id: ThemeId) =>
  id === 'uzay'
    ? '<pattern id="tiles" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" class="plank"/><rect x="1" y="1" width="18" height="18" rx="1" class="plank-hi"/><path d="M4 4h12M4 7h12M4 10h12M4 13h12M4 16h12" class="plank-line"/><rect x="1.5" y="1.5" width="1" height="1" class="nail"/><rect x="17.5" y="17.5" width="1" height="1" class="nail"/></pattern>'
    : id === 'cyberpunk'
    ? '<pattern id="tiles" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" class="plank"/><path d="M0 .3h16M.3 0v16" class="plank-line"/><rect x="7.5" y="7.5" width="1" height="1" class="plank-hi"/></pattern>'
    : id === 'western'
      ? '<pattern id="tiles" width="40" height="12" patternUnits="userSpaceOnUse"><rect width="40" height="12" class="plank"/><rect width="40" height="1.2" class="plank-hi"/><path d="M0 5.8h40M0 11.8h40M14 0v6M34 6v6" class="plank-line"/><rect x="2" y="2.5" width=".8" height=".8" class="nail"/><rect x="12" y="2.5" width=".8" height=".8" class="nail"/><rect x="22" y="8.5" width=".8" height=".8" class="nail"/></pattern>'
      : '<pattern id="tiles" width="60" height="10" patternUnits="userSpaceOnUse"><rect width="60" height="10" class="plank"/><rect width="22" height="5" class="plank-hi"/><rect x="38" y="5" width="22" height="5" class="plank-hi"/><path d="M0 4.8h60M0 9.8h60M22 0v5M52 0v5M8 5v5M38 5v5M3 2.4h12M27 2.2h18M14 7.4h16M42 7.6h10" class="plank-line"/></pattern>'

// The room light (#warm) and the desk lamps' light (#lamp).
export const lightGradients = (id: ThemeId) => {
  const [room, lamp] = id === 'cyberpunk' ? ['#ff3fd0', '#2fe8ff'] : id === 'uzay' ? ['#bfe4ff', '#6fd0ff'] : id === 'western' ? ['#ffb04a', '#ffb04a'] : ['#ffc66e', '#ffc66e']
  const g = (name: string, c: string) =>
    `<radialGradient id="${name}"><stop offset="0" stop-color="${c}" stop-opacity=".55"/><stop offset=".5" stop-color="${c}" stop-opacity=".18"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`
  return `${g('warm', room)}${g('lamp', lamp)}`
}

// Cyberpunk is never brighter than dusk.
// The station keeps its own soft day-night cycle, never fully dark.
export const minDark = (id: ThemeId) => (id === 'cyberpunk' ? 0.6 : id === 'uzay' ? 0.25 : 0)

// Rules that override the scene's own, appended after them.
export const themeCss = (id: ThemeId) =>
  id === 'uzay'
    ? `.wall{fill:#c9ced8}.wall-top{fill:#3a4150}.base{fill:#2a2f3a}.wainscot{fill:#9aa3b2}.rail{fill:#4fb3ff}.panel{stroke:#7d8696}
.plank{fill:#5d6573}.plank-hi{fill:#6b7484}.plank-line{stroke:#555d6b;stroke-width:.6}.nail{fill:#3a4150}
.pill{fill:#1c2230;opacity:.9}.headline,.title{fill:#e6f2ff}
.card{fill:#141a26;stroke:#4fb3ff}.rule{stroke:#36425a}.role{fill:#ffcf5c}.name{fill:#eef6ff}.detail,.meta{fill:#a9b8cf}
.bubble-bg{fill:#eef6ff;stroke:#2a3a5a}.bubble-text{fill:#1c2a44}.boss-bg{fill:#fff4c2;stroke:#2a3a5a}
.cushion{fill:#e07a2a}.cushion-hi{fill:#f0954a}.cushion-button,.tassel{fill:#d9dde5;stroke:#d9dde5}
.wb{fill:#0f1a2a}.wb-frame{fill:#7d8696}.wb-text{fill:#9fe0ff}.wb-star{fill:#ffcf5c}.wb-track{fill:#23324a}
.cooler-body{fill:#e3e7ee}.cooler-top{fill:#9aa3b2}
.port-rim{fill:#7d8696;stroke:#3a4150;stroke-width:.8}.port-space{fill:#060914}.port-bolt{fill:#3a4150}.star{fill:#ffffff}
.earth{fill:#2f6bd6}.land{fill:#3fae5a}.cloud-w{fill:#f4f8fc;opacity:.8}.earth-spin{animation:spin 60s linear infinite;transform-box:fill-box;transform-origin:center}@keyframes spin{to{transform:rotate(360deg)}}
.console{fill:#141a26;stroke:#7d8696;stroke-width:.6}.console-line{stroke:#4fe3a1;stroke-width:.5;fill:none}.console-dot{fill:#ffcf5c;animation:led 1.4s steps(1) infinite}.console-text{font:600 2.4px monospace;fill:#9fe0ff}
.led-panel{fill:#e6f2ff}.led-panel-off{fill:#3a4150}.ceiling-led{fill:#e6f2ff}.ceiling-ring{fill:#7d8696}
.tank{fill:#d9dde5;stroke:#7d8696;stroke-width:.5}.tank-band{fill:#e07a2a}.tank-text{font:700 2.6px sans-serif;fill:#3a4150}
.hazard{fill:#2a2f3a}.hazard-y{fill:#ffcf3a}
.win-frame,.win-sill{fill:#7d8696}.win-bar{stroke:#7d8696}`
    : id === 'cyberpunk'
    ? `.wall{fill:#1b1c30}.wall-top{fill:#0c0d1a}.base{fill:#08080f}.wainscot{fill:#24263e}.rail{fill:#ff3fd0}.panel{stroke:#3a3d66}
.plank{fill:#141526}.plank-line{stroke:#24274a;stroke-width:.6}.plank-hi{fill:#2fe8ff;opacity:.5}
.pill{fill:#0c0d1a;opacity:.9}.headline,.title{fill:#aef4ff}
.card{fill:#0d0e1c;stroke:#2fe8ff}.rule{stroke:#3a3d66}.role{fill:#ff6be0}.name{fill:#e8f7ff}.detail,.meta{fill:#9fb0d9}
.bubble-bg{fill:#0d0e1c;stroke:#2fe8ff}.bubble-text{fill:#aef4ff}.boss-bg{fill:#1a0d22;stroke:#ff3fd0}.boss-text{fill:#ffc2f2}
.zz{fill:#aef4ff;stroke:#0c0d1a}.cushion{fill:#3b1f63}.cushion-hi{fill:#5a2f8f}.cushion-button,.tassel{fill:#2fe8ff;stroke:#2fe8ff}
.rack{stroke:#ff3fd0}.wb{fill:#10121f}.wb-frame{fill:#2fe8ff}.wb-text{fill:#aef4ff}.wb-star{fill:#ff6be0}.wb-track{fill:#24274a}
.cooler-body{fill:#2a2c44}.cooler-top{fill:#3a3d66}.cooler-water{fill:#2fe8ff}
.neon-pink{fill:#ff3fd0}.neon-cyan{fill:#2fe8ff}.neon-frame{fill:#0c0d1a;stroke:#3a3d66;stroke-width:.6}
.neon-text{font:700 5px monospace;fill:#ff6be0;stroke:#ff3fd0;stroke-width:.25;animation:neon 4s steps(1) infinite}@keyframes neon{0%,47%,53%,100%{opacity:1}50%{opacity:.35}}
.neon-sub{font:600 2.6px monospace;fill:#2fe8ff}
.tube-cyan{stroke:#2fe8ff;stroke-width:1.4;stroke-linecap:round}.tube-pink{stroke:#ff3fd0;stroke-width:1.4;stroke-linecap:round}.tube-off{stroke:#3a3d66;stroke-width:1.4;stroke-linecap:round}
.city-sky{fill:#140a2a}.city{fill:#0a0a14}.city-win{fill:#ffd36a}.city-win2{fill:#2fe8ff}.rain{stroke:#7fa8ff;stroke-width:.3;opacity:.6}
.strip{fill:#10111f;stroke:#2fe8ff;stroke-width:.6}.strip-dot{fill:#ff3fd0;animation:neon 2s steps(1) infinite}
.win-frame,.win-sill{fill:#24263e}.win-bar{stroke:#24263e}`
    : id === 'western'
      ? `.wall{fill:#9a6538}.wall-top{fill:#4a2c16}.base{fill:#3a2210}.wainscot{fill:#7a4a26}.rail{fill:#3a2210}.panel{stroke:#5a3418}
.plank{fill:#b07a48}.plank-line{stroke:#7a5230;stroke-width:.6}.plank-hi{fill:#c08a55}.nail{fill:#4a3020}
.pill{fill:#3a2210;opacity:.9}.headline,.title{fill:#f6e3b8}
.card{fill:#2e1c10;stroke:#c9a066}.rule{stroke:#7a5230}.role{fill:#e8a040}.name{fill:#f6e3b8}.detail,.meta{fill:#d9c09a}
.bubble-bg{fill:#f3e2b8;stroke:#5a3418}.bubble-text{fill:#3a2210}.boss-bg{fill:#f3e2b8;stroke:#5a3418}
.cushion{fill:#8a2a1a}.cushion-hi{fill:#a8442a}
.wb{fill:#efe0bc}.wb-frame{fill:#5a3418}.wb-text{fill:#3a2210}.wb-star{fill:#8a2a1a}
.poster{fill:#e9d3a0;stroke:#7a5230;stroke-width:.4}.poster-head{font:700 3.2px serif;fill:#3a2210}.poster-text{font:700 2.2px serif;fill:#8a2a1a}.poster-face{fill:#7a5230}
.lantern-frame{fill:none;stroke:#2e1c10;stroke-width:.6}.lantern-glass{fill:#ffd88a;opacity:.85}.lantern-flame{fill:#ff9a3c;animation:flame 1.2s steps(2) infinite}@keyframes flame{50%{opacity:.6}}
.barrel{fill:#8a5530}.barrel-band{fill:#3a2a1c}.barrel-top{fill:#a06a3c}
.rug-r{fill:#9a2a1a}.rug-b{fill:#2a1a10}.rug-c{fill:#ead7b0}
.desert-sky{fill:#9cd0ee}.desert-dusk{fill:#f0a060}.desert-night{fill:#1b2340}.mesa{fill:#c0603a}.sand{fill:#e0b070}.sun{fill:#ffe27a}.moon{fill:#f2ecd0}.star{fill:#fff6c8}
.win-frame,.win-sill{fill:#4a2c16}.win-bar{stroke:#4a2c16}
.hat{fill:#6b4226}.hat-band{fill:#2e1c10}`
      : ''

// --- cyberpunk props

// A neon sign where the classic office keeps its fish tank.
export const neonSign = (x: number, y: number) => `<g>
<rect x="${x - 1}" y="${y - 1}" width="38" height="24" rx="1.5" class="neon-frame"/>
<text x="${x + 18}" y="${y + 10}" text-anchor="middle" class="neon-text">NEO//</text>
<text x="${x + 18}" y="${y + 16}" text-anchor="middle" class="neon-text" style="animation-delay:-1.3s">OFİS</text>
<text x="${x + 18}" y="${y + 21}" text-anchor="middle" class="neon-sub">24/7 · 2077</text>
</g>`

// A vertical neon tube on the wall.
export const neonTube = (x: number, y: number, pink: boolean) => `<path d="M${x} ${y - 2}v12" class="${pink ? 'tube-pink' : 'tube-cyan'}"/>`

// A thin neon bar on a desk; dark when nobody works there.
export const neonLamp = (x: number, y: number, lit: boolean) => `<path d="M${x - 3} ${y - 2}h6" class="${lit ? 'tube-cyan' : 'tube-off'}"/>`

// A tall pink tube by the manager's desk.
export const neonPole = (x: number, y: number) => `<path d="M${x} ${y}v-30" class="tube-pink"/>`

// The window: a city at night in the rain, whatever the hour.
export const cityWindow = (x: number, y: number) => {
  const towers = [[0, 9, 4], [4, 5, 3], [7, 11, 4], [11, 3, 5]] as const
  const lit = [[1, 11], [2, 14], [5, 7], [5, 12], [8, 13], [12, 6], [13, 10], [12, 14]] as const
  return `<g>
<rect x="${x - 1.5}" y="${y - 1.5}" width="19" height="21" rx=".8" class="win-frame"/>
<rect x="${x}" y="${y}" width="16" height="18" class="city-sky"/>
${towers.map(([tx, ty, tw]) => `<rect x="${x + tx}" y="${y + ty}" width="${tw}" height="${18 - ty}" class="city"/>`).join('')}
${lit.map(([lx, ly], k) => `<rect x="${x + lx}" y="${y + ly}" width=".8" height=".8" class="${k % 3 === 0 ? 'city-win2' : 'city-win'}"/>`).join('')}
<path d="M${x + 2} ${y + 1}l-1 3M${x + 7} ${y + 2}l-1 3M${x + 12} ${y + 1}l-1 3M${x + 4} ${y + 9}l-1 3M${x + 10} ${y + 8}l-1 3M${x + 14} ${y + 12}l-1 3" class="rain"/>
<path d="M${x + 8} ${y}v18M${x} ${y + 9}h16" class="win-bar"/>
<rect x="${x - 2.5}" y="${y + 18}" width="21" height="1.6" class="win-sill"/>
</g>`
}

// A glowing runner down the aisle in place of the rug.
export const neonRunner = (x: number, y: number, w: number, h: number) => `<g>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" class="strip"/>
${Array.from({ length: Math.floor(h / 10) }, (_, k) => `<rect x="${x + w / 2 - 1}" y="${y + 4 + k * 10}" width="2" height="2" class="strip-dot" style="animation-delay:-${(k * 0.3).toFixed(1)}s"/>`).join('')}
</g>`

// --- space station props

// A mission console where the classic office keeps its fish tank: an orbit plot and readouts.
export const missionConsole = (x: number, y: number) => `<g>
<rect x="${x - 1}" y="${y - 1}" width="38" height="24" rx="1.5" class="console"/>
<ellipse cx="${x + 11}" cy="${y + 11}" rx="8" ry="5" class="console-line"/>
<circle cx="${x + 11}" cy="${y + 11}" r="2" class="earth"/>
<circle cx="${x + 19}" cy="${y + 11}" r=".9" class="console-dot"/>
<text x="${x + 22}" y="${y + 6}" class="console-text">ORB 412</text>
<text x="${x + 22}" y="${y + 10}" class="console-text">O₂ %98</text>
<text x="${x + 22}" y="${y + 14}" class="console-text">T +21°</text>
<path d="M${x + 22} ${y + 19}l2 -2l2 1l2 -3l2 2l2 -1" class="console-line"/>
</g>`

// A round ceiling-style LED on the wall.
export const ledLight = (x: number, y: number) => `<g><circle cx="${x}" cy="${y + 2}" r="3" class="ceiling-ring"/><circle cx="${x}" cy="${y + 2}" r="2" class="ceiling-led"/></g>`

// A slim LED panel on a desk; dark when nobody works there.
export const ledPanel = (x: number, y: number, lit: boolean) => `<rect x="${x - 3}" y="${y - 3}" width="6" height="2" rx=".5" class="${lit ? 'led-panel' : 'led-panel-off'}"/>`

// An oxygen tank with a light on top, by the manager's desk.
export const oxygenTank = (x: number, y: number) => `<g>
<rect x="${x - 4}" y="${y - 22}" width="8" height="22" rx="3" class="tank"/>
<rect x="${x - 4}" y="${y - 14}" width="8" height="2.5" class="tank-band"/>
<text x="${x}" y="${y - 6}" text-anchor="middle" class="tank-text">O₂</text>
<rect x="${x - 1}" y="${y - 26}" width="2" height="4" class="tank"/>
<circle cx="${x}" cy="${y - 27}" r="1.6" class="ceiling-led"/>
</g>`

// A round porthole: stars and the Earth turning slowly.
export const porthole = (x: number, y: number) => {
  const cx = x + 8
  const cy = y + 9
  return `<g>
<circle cx="${cx}" cy="${cy}" r="10.5" class="port-rim"/>
<circle cx="${cx}" cy="${cy}" r="8" class="port-space"/>
${[[-5, -4], [3, -6], [6, -1], [-2, 5], [-6, 2], [1, -2]].map(([sx, sy]) => `<rect x="${cx + (sx ?? 0)}" y="${cy + (sy ?? 0)}" width=".7" height=".7" class="star"/>`).join('')}
<g class="earth-spin"><circle cx="${cx + 3}" cy="${cy + 4}" r="4.5" class="earth"/><path d="M${cx + 1} ${cy + 1}h3v2h-2v2h-2zM${cx + 4} ${cy + 5}h2v2h-2z" class="land"/><rect x="${cx}" y="${cy + 6}" width="4" height="1" class="cloud-w"/></g>
${[0, 90, 180, 270].map(a => `<circle cx="${cx + 9.3 * Math.cos((a * Math.PI) / 180)}" cy="${cy + 9.3 * Math.sin((a * Math.PI) / 180)}" r=".7" class="port-bolt"/>`).join('')}
</g>`
}

// A walkway with hazard stripes down the aisle in place of the rug.
export const hazardWalk = (x: number, y: number, w: number, h: number) => `<g>
<rect x="${x}" y="${y}" width="${w}" height="${h}" class="hazard"/>
${Array.from({ length: Math.floor(h / 4) }, (_, k) => `<path d="M${x} ${y + k * 4 + 3}l3 -3h2l-3 3zM${x + w - 5} ${y + k * 4 + 3}l3 -3h2l-3 3z" class="hazard-y"/>`).join('')}
</g>`

// --- western props

// Two wanted posters in place of the fish tank.
export const wantedPosters = (x: number, y: number) => {
  const poster = (px: number, py: number, reward: string) => `<g>
<rect x="${px}" y="${py}" width="16" height="21" class="poster"/>
<text x="${px + 8}" y="${py + 4.5}" text-anchor="middle" class="poster-head">WANTED</text>
<circle cx="${px + 8}" cy="${py + 10}" r="3.2" class="poster-face"/>
<rect x="${px + 4}" y="${py + 6.2}" width="8" height="1.6" class="hat"/><rect x="${px + 5.5}" y="${py + 4.8}" width="5" height="2" class="hat"/>
<text x="${px + 8}" y="${py + 17}" text-anchor="middle" class="poster-text">${reward}</text>
</g>`
  return `${poster(x, y, '$500')}${poster(x + 19, y + 1, '$1000')}`
}

// A hanging oil lantern.
export const lantern = (x: number, y: number) => `<g>
<path d="M${x} ${y - 3}v2" class="lantern-frame"/>
<rect x="${x - 2}" y="${y - 1}" width="4" height="6" rx="1" class="lantern-glass"/>
<rect x="${x - 0.6}" y="${y + 1.5}" width="1.2" height="2" class="lantern-flame"/>
<rect x="${x - 2}" y="${y - 1}" width="4" height="6" rx="1" class="lantern-frame"/>
<rect x="${x - 2.5}" y="${y + 5}" width="5" height="1" class="barrel-band"/>
</g>`

// A small kerosene lamp on a desk; lit while someone works there.
export const oilLamp = (x: number, y: number, lit: boolean) => `<g>
<rect x="${x - 2}" y="${y - 1}" width="4" height="1.5" class="barrel-band"/>
<rect x="${x - 1.5}" y="${y - 5}" width="3" height="4" rx="1.2" class="${lit ? 'lantern-glass' : 'barrel-band'}"/>
${lit ? `<rect x="${x - 0.5}" y="${y - 4}" width="1" height="1.6" class="lantern-flame"/>` : ''}
</g>`

// A lantern on a post, with a cowboy hat hung on it, by the manager's desk.
export const lanternPost = (x: number, y: number) => `<g>
<path d="M${x} ${y}v-24" class="lantern-frame" style="stroke-width:1"/>
<rect x="${x - 3}" y="${y - 0.5}" width="6" height="1.5" class="barrel-band"/>
${lantern(x, y - 24)}
<rect x="${x - 4}" y="${y - 14}" width="8" height="1.4" rx=".6" class="hat"/><rect x="${x - 2.2}" y="${y - 16.5}" width="4.4" height="2.6" rx=".8" class="hat"/><rect x="${x - 2.2}" y="${y - 14.4}" width="4.4" height=".6" class="hat-band"/>
</g>`

// A water barrel in place of the cooler.
export const barrel = (x: number, y: number) => `<g>
<rect x="${x}" y="${y + 12}" width="12" height="19" rx="2" class="barrel"/>
<rect x="${x}" y="${y + 12}" width="12" height="2" class="barrel-top"/>
<rect x="${x}" y="${y + 16}" width="12" height="1.2" class="barrel-band"/>
<rect x="${x}" y="${y + 26}" width="12" height="1.2" class="barrel-band"/>
<rect x="${x + 9}" y="${y + 20}" width="4" height="1.2" class="barrel-band"/>
</g>`

// A striped Navajo-style runner in place of the Persian rug.
export const navajoRug = (x: number, y: number, w: number, h: number) => {
  const bands = Array.from({ length: Math.floor(h / 6) }, (_, k) =>
    `<rect x="${x}" y="${y + k * 6}" width="${w}" height="3" class="${k % 3 === 0 ? 'rug-r' : k % 3 === 1 ? 'rug-c' : 'rug-b'}"/>`,
  ).join('')
  const zig = Array.from({ length: Math.floor(h / 12) }, (_, k) => {
    const cy = y + 6 + k * 12
    return `<path d="M${x + w / 2 - 6} ${cy}l6 -4l6 4l-6 4z" class="rug-r"/><path d="M${x + w / 2 - 3} ${cy}l3 -2l3 2l-3 2z" class="rug-c"/>`
  }).join('')
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" class="rug-c"/>${bands}${zig}</g>`
}

// The window: desert mesas under a sky that follows the hour.
export const desertWindow = (x: number, y: number, dark: number) => {
  const sky = dark < 0.2 ? 'desert-sky' : dark > 0.8 ? 'desert-night' : 'desert-dusk'
  const top = sky === 'desert-sky'
    ? `<circle cx="${x + 12}" cy="${y + 4}" r="2" class="sun"/>`
    : sky === 'desert-night'
      ? `<circle cx="${x + 4}" cy="${y + 4}" r="1.8" class="moon"/>${[[9, 3], [13, 6], [11, 1]].map(([sx, sy]) => `<rect x="${x + (sx ?? 0)}" y="${y + (sy ?? 0)}" width=".8" height=".8" class="star"/>`).join('')}`
      : `<circle cx="${x + 8}" cy="${y + 11}" r="3" class="sun"/>`
  return `<g>
<rect x="${x - 1.5}" y="${y - 1.5}" width="19" height="21" rx=".8" class="win-frame"/>
<rect x="${x}" y="${y}" width="16" height="18" class="${sky}"/>
${top}
<path d="M${x} ${y + 13}h3v-3h4v3h2v-5h5v5h2v5h-16z" class="mesa"/>
<rect x="${x}" y="${y + 15}" width="16" height="3" class="sand"/>
<path d="M${x + 8} ${y}v18M${x} ${y + 9}h16" class="win-bar"/>
<rect x="${x - 2.5}" y="${y + 18}" width="21" height="1.6" class="win-sill"/>
</g>`
}
