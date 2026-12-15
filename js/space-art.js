/* AMSA space journey artwork: original SVG drawings of the rocket and its parts, eight planets, cabin furniture,
 * souvenirs and the AMSA coin. Everything is drawn in code, so there are no image files to load. */
'use strict';
(function (root) {
  const INK = '#2b2160';
  let uid = 0;
  const id = p => p + (++uid);
  const S = (w = 3) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const path = (d, fill, w = 3, extra = '') => `<path d="${d}" fill="${fill}" ${w ? S(w) : ''} ${extra}/>`;
  // deterministic sprinkle of dots (stars, fireflies, snow)
  function dots(n, seed, x0, y0, x1, y1, r0, r1, fill, op) {
    let s = seed, out = '';
    const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < n; i++) out += `<circle cx="${(x0 + rnd() * (x1 - x0)).toFixed(1)}" cy="${(y0 + rnd() * (y1 - y0)).toFixed(1)}" r="${(r0 + rnd() * (r1 - r0)).toFixed(1)}" fill="${fill}" opacity="${(op * (0.5 + rnd() * 0.5)).toFixed(2)}"/>`;
    return out;
  }
  function star(cx, cy, r, fill, w = 2) {
    let d = '';
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(1) + ' ' + (cy + rr * Math.sin(a)).toFixed(1); }
    return path(d + 'Z', fill, w);
  }
  const heart = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 6 C-9 0 -9 -8 -4 -8 C-1.5 -8 0 -6 0 -4.5 C0 -6 1.5 -8 4 -8 C9 -8 9 0 0 6 Z" fill="${fill}" ${S(2 / s)}/>`;

  /* ---------------- coin ---------------- */
  function coin(n = 18) {
    return `<svg class="coin-ico" viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true"><circle cx="12" cy="12" r="10.6" fill="#ffcc3d" stroke="#d99a00" stroke-width="1.6"/><circle cx="12" cy="12" r="7.4" fill="#ffdc6a" stroke="#efb100" stroke-width="1.2"/><path d="M8.7 15.6 L12 7.9 L15.3 15.6 M9.9 13 H14.1" fill="none" stroke="#b07800" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  /* ---------------- rocket ---------------- */
  const PAINTS = {
    'paint-lavender': { body: '#8b6cff', shade: '#6b4fe0', light: '#b9a7ff', trim: '#ff8fbd', trimShade: '#e2659a' },
    'paint-sky': { body: '#4aa8ff', shade: '#2b86e0', light: '#a6d6ff', trim: '#ffd166', trimShade: '#e2ad35' },
    'paint-mint': { body: '#38c9a3', shade: '#1fa283', light: '#97ead4', trim: '#8b6cff', trimShade: '#6b4fe0' },
    'paint-sunny': { body: '#ffc53d', shade: '#e3a10f', light: '#ffe49a', trim: '#ff6f61', trimShade: '#d9483b' },
    'paint-coral': { body: '#ff7a7a', shade: '#de5659', light: '#ffb9b6', trim: '#4aa8ff', trimShade: '#2b86e0' },
    'paint-rose': { body: '#ff6fae', shade: '#df4c8e', light: '#ffb6d6', trim: '#ffd166', trimShade: '#e2ad35' },
    'paint-midnight': { body: '#3d3f99', shade: '#292a72', light: '#7173cc', trim: '#5ef2c4', trimShade: '#2fcf9f' },
    'paint-pearl': { body: '#f6f3ff', shade: '#d3c9f2', light: '#ffffff', trim: '#8b6cff', trimShade: '#6b4fe0' }
  };
  const FINS = {
    'fins-classic': 'M68 168 C50 180 41 202 40 236 C52 230 61 226 70 224 Z',
    'fins-round': 'M68 170 C40 172 29 212 44 240 C54 234 62 229 70 225 Z',
    'fins-swept': 'M67 146 C52 168 34 214 28 252 C46 240 58 232 70 226 Z',
    'fins-wings': 'M66 138 L22 210 C19 218 24 226 32 225 L70 216 Z'
  };
  const FLAMES = {
    'flame-classic': ['#ff9b3d', '#ffd166', '#fff4c2'],
    'flame-plasma': ['#3f8cff', '#7fdcff', '#e6fbff'],
    'flame-rainbow': ['#ff6fae', '#ffd166', '#5ef2c4', '#e6fbff'],
    'flame-stardust': ['#b38cff', '#e3d4ff', '#ffffff']
  };
  function flame(kind) {
    const c = FLAMES[kind] || FLAMES['flame-classic'];
    const shapes = ['M84 246 C80 264 90 282 100 298 C110 282 120 264 116 246 Z', 'M88 246 C86 261 93 276 100 288 C107 276 114 261 112 246 Z', 'M92 246 C91 258 96 268 100 276 C104 268 109 258 108 246 Z', 'M95 246 C95 254 98 260 100 264 C102 260 105 254 105 246 Z'];
    let g = c.map((col, i) => `<path d="${shapes[i]}" fill="${col}"/>`).join('');
    if (kind === 'flame-stardust') g += star(84, 272, 5, '#ffd166', 1.2) + star(117, 280, 4, '#fff', 1.2) + star(100, 296, 5, '#ffd166', 1.2) + star(90, 290, 3, '#fff', 1);
    return `<g class="flame" style="transform-origin:100px 246px">${g}</g>`;
  }
  function nose(kind, p) {
    const ring = `<rect x="60" y="93" width="80" height="11" rx="5.5" fill="${p.trimShade}" ${S()}/>`;
    const shine = `<path d="M88 52 C82 63 78 76 76 89" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>`;
    if (kind === 'nose-dome') return `<path d="M100 50 L100 32" ${S(3)}/><circle cx="100" cy="28" r="6" fill="#ffd166" ${S(2.5)}/>` + path('M62 98 C62 46 138 46 138 98 Z', p.trim) + `<path d="M80 62 C76 70 74 78 74 86" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>` + ring;
    if (kind === 'nose-crystal') return path('M100 20 L124 52 L138 98 L62 98 L76 52 Z', p.trim) + `<path d="M100 20 L76 52 L62 98 L100 98 Z" fill="#fff" opacity=".28"/><path d="M100 20 L100 98 M76 52 L124 52" fill="none" stroke="${p.trimShade}" stroke-width="2.5"/>` + path('M100 20 L124 52 L138 98 L62 98 L76 52 Z', 'none') + ring;
    const cone = path('M100 26 C122 44 134 70 138 98 L62 98 C66 70 78 44 100 26 Z', p.trim) + shine + ring;
    return kind === 'nose-star' ? cone + star(100, 22, 12, '#ffd166', 2.5) : cone;
  }
  function windowPart(kind, gid) {
    const glass = (cx, cy, r1, r2) => `<circle cx="${cx}" cy="${cy}" r="${r1}" fill="#f1edff" ${S()}/><circle cx="${cx}" cy="${cy}" r="${r2}" fill="url(#${gid})" ${S(2.5)}/><path d="M${cx - r2 * 0.62} ${cy - r2 * 0.25} A${r2 * 0.68} ${r2 * 0.68} 0 0 1 ${cx - r2 * 0.05} ${cy - r2 * 0.7}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>`;
    if (kind === 'window-twin') return glass(100, 128, 16, 10.5) + glass(100, 168, 12, 7.5);
    if (kind === 'window-visor') return `<rect x="75" y="118" width="50" height="42" rx="18" fill="#f1edff" ${S()}/><rect x="81" y="124" width="38" height="30" rx="13" fill="url(#${gid})" ${S(2.5)}/><path d="M87 136 C88 131 92 129 97 129" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>`;
    return glass(100, 142, 21, 14);
  }
  function decal(kind, p) {
    switch (kind) {
      case 'decal-stripes': return `<path d="M63 186 L137 186 L137 192 L63 192 Z M62 198 L138 198 L138 204 L62 204 Z" fill="${p.trim}"/>`;
      case 'decal-stars': return star(82, 196, 6, '#ffd166', 1.6) + star(118, 192, 5, '#fff', 1.6) + star(101, 204, 4.5, '#ffd166', 1.4);
      case 'decal-heart': return heart(100, 198, 1.25, '#ff6fae');
      case 'decal-bolt': return path('M104 182 L92 199 L100 199 L95 212 L109 193 L101 193 Z', '#ffd166', 2);
      case 'decal-amsa': return `<circle cx="100" cy="197" r="10" fill="none" stroke="#fff" stroke-width="3.5"/><circle cx="100" cy="197" r="4" fill="#fff"/>`;
      default: return '';
    }
  }
  // cfg: { paint, nose, fins, window, flame, decal } -> <g> in a 200×300 box (nozzle bottom at y=246)
  function rocketGroup(cfg, o = {}) {
    const p = PAINTS[cfg.paint] || PAINTS['paint-lavender'], gid = id('glass');
    const fin = FINS[cfg.fins] || FINS['fins-classic'];
    const centreFin = cfg.fins === 'fins-classic' || cfg.fins === 'fins-swept' ? `<rect x="95" y="206" width="10" height="44" rx="5" fill="${p.trim}" ${S()}/>` : '';
    return `<g class="rocket">
      <defs><radialGradient id="${gid}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#c9f3ff"/><stop offset=".55" stop-color="#6fc4ff"/><stop offset="1" stop-color="#4d63e6"/></radialGradient></defs>
      ${o.flame ? flame(cfg.flame) : ''}
      ${path(fin, p.trim)}<g transform="translate(200 0) scale(-1 1)">${path(fin, p.trim)}</g>
      ${path('M64 96 L136 96 C141 142 140 190 133 226 L67 226 C60 190 59 142 64 96 Z', p.body)}
      <path d="M73 106 C70 146 70 186 75 216 L83 216 C79 186 79 146 81 106 Z" fill="${p.light}" opacity=".75"/>
      <path d="M124 106 C128 146 128 186 124 216 L131 216 C135 186 135 146 132 106 Z" fill="${p.shade}" opacity=".8"/>
      ${decal(cfg.decal, p)}
      <rect x="65" y="210" width="70" height="16" rx="4" fill="${p.shade}" ${S()}/>
      ${path('M78 226 L122 226 L116 246 L84 246 Z', '#5c5878')}
      ${centreFin}
      ${windowPart(cfg.window, gid)}
      ${nose(cfg.nose, p)}
    </g>`;
  }
  function rocket(cfg, o = {}) { return `<svg viewBox="${o.flame ? '0 10 200 292' : '0 10 200 246'}" class="rocket-svg" aria-hidden="true">${rocketGroup(cfg, o)}</svg>`; }

  /* ---------------- planets ---------------- */
  const sky = (g, stops) => `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient></defs><rect width="400" height="300" fill="url(#${g})"/>`;
  const cloud = (x, y, s, op = 0.6, fill = '#fff') => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}" opacity="${op}"><ellipse cx="0" cy="0" rx="34" ry="10"/><ellipse cx="-12" cy="-7" rx="14" ry="10"/><ellipse cx="8" cy="-9" rx="17" ry="12"/></g>`;
  function mushroom(x, y, s, cap) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-26" r="30" fill="${cap}" opacity=".16"/>${path('M-5 0 L-4 -20 L4 -20 L5 0 Z', '#f6ead6', 2.2)}${path('M-20 -18 C-20 -36 20 -36 20 -18 Z', cap, 2.2)}<circle cx="-7" cy="-26" r="2.6" fill="#fff" opacity=".9"/><circle cx="6" cy="-28" r="2" fill="#fff" opacity=".9"/></g>`;
  }
  function palm(x, y, s) {
    return `<g transform="translate(${x} ${y}) scale(${s})">${path('M-3 0 C-1 -20 2 -38 8 -56 L13 -55 C8 -38 6 -20 5 0 Z', '#b07a4a', 2)}
      ${path('M9 -56 C-6 -66 -22 -60 -28 -50 C-14 -56 -2 -56 9 -56 Z', '#2ecc71', 2)}${path('M9 -56 C22 -70 38 -66 44 -56 C30 -60 20 -58 9 -56 Z', '#27b765', 2)}${path('M9 -56 C4 -72 12 -84 22 -86 C16 -76 13 -66 9 -56 Z', '#3ddc84', 2)}</g>`;
  }
  function crystal(x, y, s, c1, c2) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-22" r="26" fill="${c1}" opacity=".18"/>${path('M-14 0 L-18 -22 L-8 -44 L0 -26 Z', c2, 2)}${path('M-4 0 L-6 -30 L4 -56 L12 -30 L10 0 Z', c1, 2)}<path d="M4 -56 L4 0" stroke="#fff" stroke-width="2" opacity=".5"/>${path('M8 0 L14 -20 L22 -10 L20 0 Z', c2, 2)}</g>`;
  }
  const SCENES = {
    launchpad(u) {
      return sky('s' + u, [[0, '#4b3fb3'], [0.55, '#9f78d8'], [1, '#ffb3b8']]) + dots(28, 7, 0, 0, 400, 120, 0.8, 1.8, '#fff', 0.9)
        + `<circle cx="318" cy="62" r="20" fill="#fff6d8"/><circle cx="311" cy="57" r="4" fill="#f1e5bd"/><circle cx="324" cy="70" r="3" fill="#f1e5bd"/>`
        + cloud(96, 118, 1.1) + cloud(250, 98, 0.8, 0.45)
        + `<path d="M0 222 C60 196 110 206 160 220 C220 192 280 200 330 216 C362 206 386 208 400 214 L400 300 L0 300 Z" fill="#7d62c8"/>`
        + `<path d="M0 256 C80 246 160 251 240 249 C310 247 360 253 400 251 L400 300 L0 300 Z" fill="#46378a"/>`
        + `<g stroke="${INK}" stroke-width="3" fill="none"><path d="M46 262 L46 120 M70 262 L70 120 M46 120 L70 140 L46 160 L70 180 L46 200 L70 220 L46 240 L70 262"/><path d="M70 150 L104 150"/></g><circle cx="58" cy="114" r="6" fill="#ff6f61" stroke="${INK}" stroke-width="2.5"/>`
        + `<rect x="120" y="262" width="160" height="10" rx="3" fill="#a9a3c4" stroke="${INK}" stroke-width="2.5"/><rect x="134" y="272" width="10" height="16" fill="#7c7799" stroke="${INK}" stroke-width="2"/><rect x="256" y="272" width="10" height="16" fill="#7c7799" stroke="${INK}" stroke-width="2"/>`;
    },
    mosslight(u) {
      return sky('s' + u, [[0, '#0d2f3f'], [0.6, '#155e57'], [1, '#2a8a6a']]) + dots(30, 3, 0, 0, 400, 130, 0.8, 1.6, '#fff', 0.8)
        + `<path d="M0 205 C70 170 120 188 170 200 C230 168 300 178 400 196 L400 300 L0 300 Z" fill="#1f6f5a"/>`
        + `<path d="M0 240 C60 222 120 232 190 238 C260 226 330 230 400 236 L400 300 L0 300 Z" fill="#2d8f62"/>`
        + `<path d="M0 262 C90 254 160 258 240 257 C310 255 360 259 400 258 L400 300 L0 300 Z" fill="#3fae6a" stroke="#5fd38a" stroke-width="3"/>`
        + mushroom(62, 264, 1.25, '#ff8fbd') + mushroom(100, 268, 0.8, '#ffd166') + mushroom(326, 262, 1.4, '#7fdcff') + mushroom(360, 270, 0.75, '#ff8fbd')
        + dots(18, 11, 20, 140, 380, 250, 1.5, 3, '#fff59d', 0.95);
    },
    tidewell(u) {
      return sky('s' + u, [[0, '#5fc0ff'], [1, '#c8f1ff']]) + `<circle cx="322" cy="64" r="40" fill="#fff6c7" opacity=".45"/><circle cx="322" cy="64" r="24" fill="#fff3b0"/>`
        + cloud(90, 70, 1.2, 0.85) + cloud(220, 110, 0.9, 0.7)
        + `<rect x="0" y="196" width="400" height="104" fill="#2f8de4"/><path d="M0 214 C30 208 50 220 80 214 C110 208 130 220 160 214 M240 230 C270 224 290 236 320 230 C350 224 370 236 400 230 M30 286 C60 280 80 292 110 286" fill="none" stroke="#9fdcff" stroke-width="3" stroke-linecap="round"/>`
        + `<ellipse cx="60" cy="200" rx="34" ry="7" fill="#ffe1a8"/>` + palm(54, 200, 0.45)
        + `<ellipse cx="200" cy="272" rx="128" ry="26" fill="#ffe1a8" stroke="${INK}" stroke-width="2.5"/><path d="M90 270 C130 262 270 262 310 270" fill="none" stroke="#f5cf8a" stroke-width="3"/>`
        + palm(98, 268, 1) + palm(318, 270, 0.8)
        + `<path d="M120 40 l7 6 l7 -6 M150 52 l5 4 l5 -4" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`;
    },
    embervale(u) {
      return sky('s' + u, [[0, '#ff6f91'], [0.5, '#ff9671'], [1, '#ffc75f']]) + `<circle cx="296" cy="96" r="44" fill="#fff1a8" opacity=".35"/><circle cx="296" cy="96" r="28" fill="#fff1a8"/><circle cx="350" cy="58" r="12" fill="#ffe08a"/>`
        + `<path d="M0 214 C60 190 120 200 180 214 C240 196 320 194 400 210 L400 300 L0 300 Z" fill="#f2a65a"/>`
        + `<path d="M30 214 C30 180 70 180 70 214 L60 214 C60 192 40 192 40 214 Z" fill="#c45c3e" stroke="${INK}" stroke-width="2.5"/>`
        + `<path d="M0 244 C80 226 150 236 220 244 C290 232 350 234 400 240 L400 300 L0 300 Z" fill="#e8834e"/>`
        + `<path d="M0 264 C90 256 170 260 250 259 C320 257 370 262 400 261 L400 300 L0 300 Z" fill="#d9653b" stroke="${INK}" stroke-width="2.5"/>`
        + crystal(70, 266, 1.1, '#ff6fae', '#ffb3c6') + crystal(338, 266, 0.9, '#ffd166', '#ff9b62');
    },
    glacia(u) {
      return sky('s' + u, [[0, '#8aa6ff'], [1, '#e2ecff']]) + `<path d="M-10 90 C80 40 160 120 250 70 C320 32 370 60 420 40" fill="none" stroke="#7ef0c5" stroke-width="18" opacity=".35" stroke-linecap="round"/><path d="M-10 120 C90 80 170 140 260 100 C330 70 380 90 420 74" fill="none" stroke="#b38cff" stroke-width="12" opacity=".28" stroke-linecap="round"/>`
        + `<path d="M0 230 L40 170 L70 210 L120 150 L170 220 L220 160 L270 214 L320 140 L370 206 L400 180 L400 300 L0 300 Z" fill="#e8f6ff" stroke="#9ec9ff" stroke-width="3" stroke-linejoin="round"/>`
        + `<path d="M120 150 L106 172 L120 166 L132 176 Z M320 140 L306 164 L320 158 L334 168 Z" fill="#fff"/>`
        + `<path d="M0 262 C90 254 170 258 250 257 C320 255 370 260 400 259 L400 300 L0 300 Z" fill="#f7fbff" stroke="#b6d6ff" stroke-width="3"/>`
        + path('M40 264 L52 204 L64 264 Z', '#dff6ff', 2.5) + path('M60 266 L68 226 L78 266 Z', '#c4e8ff', 2.5) + path('M336 264 L348 214 L360 264 Z', '#dff6ff', 2.5)
        + dots(40, 5, 0, 0, 400, 260, 1, 2.2, '#fff', 0.9);
    },
    nimbus(u) {
      const puff = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff"><circle cx="-30" cy="0" r="22"/><circle cx="0" cy="-12" r="30"/><circle cx="32" cy="-2" r="22"/><rect x="-50" y="0" width="104" height="22" rx="11"/></g>`;
      const island = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${path('M-30 0 L30 0 L10 26 L-10 26 Z', '#b98b6a', 2.2)}${path('M-34 0 C-34 -10 34 -10 34 0 Z', '#7ed6a5', 2.2)}<path d="M-8 -6 L-8 -22" stroke="${INK}" stroke-width="2"/><circle cx="-8" cy="-26" r="7" fill="#ff8fbd" stroke="${INK}" stroke-width="2"/></g>`;
      return sky('s' + u, [[0, '#ffc9e3'], [1, '#e2d3ff']]) + `<g opacity=".7">${puff(70, 90, 0.8)}${puff(330, 60, 0.6)}</g>` + island(300, 150, 0.9) + island(90, 170, 0.6)
        + `<g opacity=".95">${puff(40, 262, 1.1)}${puff(140, 270, 1)}${puff(250, 268, 1.1)}${puff(360, 262, 1)}</g><rect x="0" y="276" width="400" height="24" fill="#fff"/>`;
    },
    lumen(u) {
      return sky('s' + u, [[0, '#160f3a'], [0.6, '#2c1a6b'], [1, '#4b2a8f']]) + dots(40, 9, 0, 0, 400, 200, 0.8, 1.8, '#fff', 0.9)
        + `<path d="M-10 110 C70 50 150 140 230 80 C300 30 360 90 420 50" fill="none" stroke="#5ef2c4" stroke-width="26" opacity=".32" stroke-linecap="round"/><path d="M-10 140 C80 100 160 160 250 120 C320 90 370 120 420 100" fill="none" stroke="#ff79c6" stroke-width="16" opacity=".28" stroke-linecap="round"/>`
        + `<path d="M0 258 C90 248 170 254 250 252 C320 250 370 256 400 254 L400 300 L0 300 Z" fill="#2a1f5c" stroke="#6b4fe0" stroke-width="3"/>`
        + crystal(58, 260, 1.3, '#8be9fd', '#ff79c6') + crystal(110, 262, 0.7, '#ff79c6', '#8be9fd') + crystal(334, 258, 1.2, '#b38cff', '#8be9fd');
    },
    halcyon(u) {
      const g = 'h' + u;
      return sky('s' + u, [[0, '#ffad6b'], [0.6, '#ffd38a'], [1, '#fff0c2']])
        + `<defs><radialGradient id="${g}" cx=".35" cy=".35" r=".8"><stop offset="0" stop-color="#ffe0f4"/><stop offset="1" stop-color="#c58cff"/></radialGradient></defs>`
        + `<ellipse cx="296" cy="96" rx="86" ry="20" transform="rotate(-14 296 96)" fill="none" stroke="#fff2c9" stroke-width="7" opacity=".9"/><circle cx="296" cy="96" r="46" fill="url(#${g})" stroke="${INK}" stroke-width="3"/><path d="M212 116 A86 20 -14 0 0 382 74" transform="rotate(0)" fill="none" stroke="#fff2c9" stroke-width="7"/>`
        + `<circle cx="90" cy="60" r="9" fill="#fff6d8"/><circle cx="140" cy="36" r="5" fill="#fff6d8"/>`
        + `<path d="M0 236 C80 222 160 232 230 238 C300 228 360 230 400 234 L400 300 L0 300 Z" fill="#e3a857"/>`
        + `<path d="M0 262 C90 254 170 258 250 257 C320 255 370 260 400 259 L400 300 L0 300 Z" fill="#c98a3e" stroke="${INK}" stroke-width="2.5"/>`
        + `<g stroke="#ffd36b" stroke-width="3" stroke-linecap="round">${[30, 52, 76, 310, 334, 362, 380].map((x, i) => `<path d="M${x} 262 l${i % 2 ? 4 : -4} -${12 + (i % 3) * 5}"/>`).join('')}</g>`;
    }
  };
  function scene(pid) { const f = SCENES[pid] || SCENES.launchpad; return f(++uid); }
  function sceneSvg(pid, cfg, o = {}) {
    const r = cfg ? `<g transform="translate(122 70) scale(.78)">${rocketGroup(cfg, o)}</g>` : '';
    return `<svg viewBox="0 0 400 300" class="scene-svg" preserveAspectRatio="${o.fit || 'xMidYMid slice'}" aria-hidden="true">${scene(pid)}${r}</svg>`;
  }
  const ICONS = {
    launchpad: ['#9fd8ff', '#4facfe', '#2b6fd6', g => `<path d="M24 40 C34 30 46 36 44 46 C42 56 30 54 24 40 Z M58 58 C66 50 78 56 74 66 C70 74 58 70 58 58 Z M56 22 C62 18 70 22 66 28 Z" fill="#4cd38a"/>`],
    mosslight: ['#9be8c0', '#2e8b57', '#1d5e3d', g => dots(9, 4, 20, 20, 80, 80, 2, 4.5, '#fff59d', 0.9) + `<path d="M15 55 C35 48 60 62 88 52" fill="none" stroke="#1d5e3d" stroke-width="5" opacity=".5"/>`],
    tidewell: ['#bfe7ff', '#2e86de', '#1d5aa8', g => `<path d="M14 40 C30 34 46 46 62 40 C74 36 82 40 90 38 M12 60 C30 54 48 66 66 60 C76 56 84 60 90 58" fill="none" stroke="#e6f6ff" stroke-width="4" stroke-linecap="round" opacity=".85"/>`],
    embervale: ['#ffd0a8', '#f08a5d', '#c4562d', g => `<path d="M10 36 H90 M10 52 H90 M10 68 H90" stroke="#ffb27a" stroke-width="6" opacity=".7"/>`],
    glacia: ['#ffffff', '#cfefff', '#8fbfff', g => `<path d="M30 30 L42 46 L36 60 M62 26 L56 44 L70 56 M44 70 L60 66" fill="none" stroke="#7fb2ff" stroke-width="3" stroke-linecap="round"/>`],
    nimbus: ['#ffe3f1', '#f8b5d4', '#d77fab', g => `<g fill="#fff" opacity=".85"><circle cx="34" cy="40" r="9"/><circle cx="46" cy="36" r="11"/><circle cx="58" cy="41" r="8"/><circle cx="56" cy="64" r="8"/><circle cx="68" cy="60" r="10"/></g>`],
    lumen: ['#b9a7ff', '#6c3fd1', '#3a1f86', g => `<path d="M30 60 L36 40 L42 60 Z M56 48 L62 26 L68 48 Z M60 74 L64 62 L68 74 Z" fill="#8be9fd" opacity=".9"/>`],
    halcyon: ['#fff0c2', '#ffcf71', '#d99a2b', g => `<path d="M12 48 H88 M14 60 H86" stroke="#ffe7a8" stroke-width="5" opacity=".7"/>`]
  };
  function planetIcon(pid, size = 64, locked) {
    const [l, b, d, feat] = ICONS[pid] || ICONS.launchpad, g = id('pg'), c = id('pc');
    const ring = pid === 'halcyon';
    return `<svg viewBox="-6 -6 112 112" width="${size}" height="${size}" class="planet-ico${locked ? ' locked' : ''}" aria-hidden="true"><defs><radialGradient id="${g}" cx=".35" cy=".32" r=".8"><stop offset="0" stop-color="${l}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${d}"/></radialGradient><clipPath id="${c}"><circle cx="50" cy="50" r="40"/></clipPath></defs>
      ${ring ? `<path d="M4 58 A50 13 -12 0 1 96 38" fill="none" stroke="#ffe7a8" stroke-width="6" stroke-linecap="round"/>` : ''}
      <circle cx="50" cy="50" r="40" fill="url(#${g})"/><g clip-path="url(#${c})">${feat()}</g><circle cx="50" cy="50" r="40" fill="none" ${S(3)}/>
      ${ring ? `<path d="M96 38 A50 13 -12 0 1 4 58" fill="none" stroke="#ffe7a8" stroke-width="6" stroke-linecap="round" transform="translate(0 0)" opacity="0"/><path d="M8 66 C30 72 70 64 94 46" fill="none" stroke="#ffe7a8" stroke-width="6" stroke-linecap="round"/>` : ''}
      ${locked ? `<circle cx="50" cy="50" r="40" fill="#fff" opacity=".55"/><rect x="38" y="48" width="24" height="18" rx="4" fill="${INK}"/><path d="M42 48 V42 A8 8 0 0 1 58 42 V48" fill="none" stroke="${INK}" stroke-width="4"/>` : ''}</svg>`;
  }

  /* ---------------- cabin furniture (floor items: bottom-centre at 0,0; wall items centred; rugs centred) ---------------- */
  const WOOD = '#c98b5e', WOOD2 = '#a86b42', METAL = '#5c5878';
  const ITEMS = {
    table: () => `<rect x="-34" y="-50" width="68" height="9" rx="4" fill="${WOOD}" ${S(2.5)}/><rect x="-28" y="-42" width="6" height="42" rx="2" fill="${WOOD2}" ${S(2)}/><rect x="22" y="-42" width="6" height="42" rx="2" fill="${WOOD2}" ${S(2)}/>
      ${path('M-10 -50 L-8 -61 L6 -61 L8 -50 Z', '#fff', 2)}<path d="M7 -58 C13 -58 13 -53 7 -53" fill="none" ${S(2)}/><path d="M-2 -65 C-5 -69 1 -72 -2 -76" fill="none" stroke="#b9a7ff" stroke-width="2.2" stroke-linecap="round"/><rect x="14" y="-56" width="14" height="6" rx="1.5" fill="#8b6cff" ${S(1.6)}/>`,
    plant: () => `${path('M0 -30 C-20 -40 -24 -62 -10 -74 C-6 -58 -4 -44 0 -30 Z', '#3fbf7f', 2.2)}${path('M0 -30 C18 -42 26 -60 14 -76 C8 -60 6 -44 0 -30 Z', '#2e9e66', 2.2)}${path('M0 -30 C-4 -50 2 -66 2 -82 C8 -64 6 -46 0 -30 Z', '#56d394', 2.2)}
      ${path('M-16 -26 L16 -26 L12 0 L-12 0 Z', '#e07a5f', 2.5)}<rect x="-18" y="-31" width="36" height="7" rx="3" fill="#f08f74" ${S(2.5)}/>`,
    lamp: () => `<circle cx="0" cy="-92" r="34" fill="#ffd166" opacity=".2"/><ellipse cx="0" cy="-3" rx="14" ry="4" fill="${METAL}" ${S(2)}/><rect x="-2" y="-86" width="4" height="83" fill="${METAL}"/>${path('M-16 -84 L16 -84 L10 -106 L-10 -106 Z', '#ffd166', 2.5)}`,
    beanbag: () => `${path('M-34 0 C-38 -18 -24 -40 -2 -40 C22 -40 38 -22 34 0 Z', '#ff8fbd', 2.5)}<path d="M-18 -30 C-10 -36 4 -36 10 -32" fill="none" stroke="#ffc4dc" stroke-width="4" stroke-linecap="round"/><path d="M-6 -38 C-2 -26 -2 -12 -4 0" fill="none" stroke="#e2659a" stroke-width="2"/>`,
    bookshelf: () => {
      const books = (y, xs) => xs.map(([x, w, h, c]) => `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" rx="1" fill="${c}" ${S(1.5)}/>`).join('');
      return `<rect x="-30" y="-112" width="60" height="112" rx="4" fill="${WOOD}" ${S(2.5)}/><rect x="-25" y="-106" width="50" height="100" fill="${WOOD2}"/><rect x="-25" y="-74" width="50" height="4" fill="${WOOD}"/><rect x="-25" y="-40" width="50" height="4" fill="${WOOD}"/>
        ${books(-74, [[-23, 8, 26, '#8b6cff'], [-15, 7, 22, '#ff8fbd'], [-8, 9, 28, '#4aa8ff'], [1, 7, 24, '#ffd166']])}${path('M10 -74 L20 -96 L24 -94 L14 -74 Z', '#38c9a3', 1.5)}
        ${books(-40, [[-23, 9, 26, '#ffd166'], [-14, 7, 22, '#38c9a3'], [6, 8, 28, '#ff6f61'], [14, 8, 24, '#8b6cff']])}
        ${books(-6, [[-23, 7, 24, '#4aa8ff'], [-16, 8, 28, '#ff8fbd']])}<path d="M10 -6 L8 -18 L20 -18 L18 -6 Z" fill="#e07a5f" ${S(1.5)}/><path d="M14 -18 C10 -26 12 -30 14 -32 C16 -28 18 -24 14 -18" fill="#3fbf7f" ${S(1.5)}/>`;
    },
    cactus: () => `<rect x="-8" y="-62" width="16" height="46" rx="8" fill="#56c271" ${S(2.5)}/>${path('M-8 -34 L-15 -34 C-19 -34 -20 -38 -20 -42 L-20 -48 C-20 -53 -14 -53 -14 -48 L-14 -40 L-8 -40', '#56c271', 2.5)}${path('M8 -42 L15 -42 C19 -42 20 -46 20 -50 L20 -54 C20 -59 14 -59 14 -54 L14 -48 L8 -48', '#56c271', 2.5)}
      <path d="M-3 -56 V-24 M3 -58 V-24" stroke="#86e09d" stroke-width="2"/><circle cx="0" cy="-64" r="4.5" fill="#ff6fae" ${S(1.5)}/>${path('M-14 -20 L14 -20 L11 0 L-11 0 Z', '#f4d35e', 2.5)}`,
    fishtank: () => `<rect x="-30" y="-24" width="60" height="24" rx="3" fill="${WOOD2}" ${S(2.5)}/><rect x="-34" y="-80" width="68" height="56" rx="6" fill="#d7f1ff" ${S(2.5)}/><rect x="-31" y="-70" width="62" height="43" rx="4" fill="#7fcfff" opacity=".85"/>
      <path d="M-20 -27 C-25 -38 -15 -44 -20 -58 M-12 -27 C-15 -34 -9 -38 -12 -46" fill="none" stroke="#2ecc71" stroke-width="3" stroke-linecap="round"/>
      <g transform="translate(8 -50)"><ellipse rx="7" ry="4.5" fill="#ff9b3d" ${S(1.5)}/><path d="M6 0 L12 -4 L12 4 Z" fill="#ff9b3d" ${S(1.5)}/><circle cx="-3" cy="-1" r="1.1" fill="${INK}"/></g>
      <g transform="translate(-4 -36) scale(-.7 .7)"><ellipse rx="7" ry="4.5" fill="#ffd166" ${S(2)}/><path d="M6 0 L12 -4 L12 4 Z" fill="#ffd166" ${S(2)}/></g><circle cx="20" cy="-62" r="2" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="24" cy="-68" r="1.5" fill="none" stroke="#fff" stroke-width="1.5"/>`,
    guitar: () => `<path d="M-12 0 L0 -20 L12 0" fill="none" stroke="${METAL}" stroke-width="3"/><rect x="-3" y="-92" width="6" height="52" fill="#8a5a36" ${S(2)}/><rect x="-5" y="-100" width="10" height="11" rx="2" fill="#5c3b22" ${S(2)}/>
      ${path('M0 -48 C-14 -48 -16 -36 -11 -30 C-20 -24 -18 -4 0 -4 C18 -4 20 -24 11 -30 C16 -36 14 -48 0 -48 Z', '#ff9b62', 2.5)}<circle cx="0" cy="-28" r="5" fill="#5c3b22"/><rect x="-6" y="-15" width="12" height="3" fill="#5c3b22"/><path d="M-1 -92 V-14 M1 -92 V-14" stroke="#fff4dc" stroke-width=".8"/>`,
    telescope: () => `<g stroke="${METAL}" stroke-width="3.5" stroke-linecap="round"><path d="M0 -50 L-24 0 M0 -50 L24 0 M0 -50 L0 0"/></g><circle cx="0" cy="-52" r="5" fill="${METAL}" ${S(2)}/>
      <g transform="translate(0 -60) rotate(-35)"><rect x="-34" y="-9" width="68" height="18" rx="8" fill="#4aa8ff" ${S(2.5)}/><rect x="26" y="-12" width="12" height="24" rx="4" fill="#2b86e0" ${S(2.5)}/><rect x="-42" y="-6" width="9" height="12" rx="2" fill="${METAL}" ${S(2)}/><path d="M-20 -3 H14" stroke="#a6d6ff" stroke-width="3" stroke-linecap="round"/></g>`,
    sofa: () => `<g ${S(2.5)} fill="#ffffff"><circle cx="-22" cy="-36" r="13"/><circle cx="0" cy="-42" r="15"/><circle cx="22" cy="-36" r="13"/></g><rect x="-36" y="-28" width="72" height="24" rx="12" fill="#f4f0ff" ${S(2.5)}/><g fill="#fff" ${S(2.5)}><circle cx="-34" cy="-22" r="10"/><circle cx="34" cy="-22" r="10"/></g>
      <ellipse cx="-12" cy="-28" rx="9" ry="5" fill="#ffc4dc" ${S(1.5)}/><rect x="-28" y="-5" width="6" height="5" fill="#b9a7ff" ${S(1.5)}/><rect x="22" y="-5" width="6" height="5" fill="#b9a7ff" ${S(1.5)}/>`,
    robot: () => `<path d="M0 -70 V-80" ${S(2.5)}/><circle cx="0" cy="-83" r="4.5" fill="#ff8fbd" ${S(2)}/><rect x="-20" y="-70" width="40" height="30" rx="12" fill="#e9e6ff" ${S(2.5)}/><rect x="-14" y="-64" width="28" height="18" rx="8" fill="${INK}"/>
      <circle cx="-6" cy="-56" r="3.5" fill="#7fdcff"/><circle cx="6" cy="-56" r="3.5" fill="#7fdcff"/><path d="M-4 -50 C-1 -48 1 -48 4 -50" fill="none" stroke="#7fdcff" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M-16 -32 C-26 -30 -28 -20 -24 -14 M16 -32 C26 -30 28 -20 24 -14" fill="none" ${S(3)}/><rect x="-16" y="-38" width="32" height="28" rx="10" fill="#b9a7ff" ${S(2.5)}/>${heart(0, -26, 0.8, '#ff6fae')}
      <rect x="-14" y="-10" width="10" height="10" rx="3" fill="${METAL}" ${S(2)}/><rect x="4" y="-10" width="10" height="10" rx="3" fill="${METAL}" ${S(2)}/>`,
    poster: () => `<rect x="-28" y="-36" width="56" height="72" rx="4" fill="#2c1a6b" ${S(2.5)}/>${dots(10, 13, -24, -32, 24, 20, 0.6, 1.4, '#fff', 0.9)}<ellipse cx="0" cy="-4" rx="22" ry="5.5" transform="rotate(-15)" fill="none" stroke="#ff8fbd" stroke-width="3"/><circle cx="0" cy="-4" r="12" fill="#ffcf71" ${S(2)}/><path d="M-22 1 A22 5.5 -15 0 0 21 -10" transform="rotate(0)" fill="none" stroke="#ff8fbd" stroke-width="3"/>
      <rect x="-16" y="22" width="32" height="4" rx="2" fill="#b9a7ff"/><rect x="-10" y="29" width="20" height="3" rx="1.5" fill="#7c5cff"/><rect x="-32" y="-40" width="12" height="6" rx="1" transform="rotate(-30 -26 -37)" fill="#fff4dc" opacity=".9"/><rect x="20" y="-40" width="12" height="6" rx="1" transform="rotate(30 26 -37)" fill="#fff4dc" opacity=".9"/>`,
    clock: () => `<circle r="22" fill="#fff" ${S(3)}/><circle r="17" fill="none" stroke="#e9e6ff" stroke-width="2"/>${[0, 90, 180, 270].map(a => `<rect x="-1.5" y="-19" width="3" height="5" rx="1" fill="${INK}" transform="rotate(${a})"/>`).join('')}<path d="M0 0 L0 -12 M0 0 L9 3" fill="none" ${S(3)}/><circle r="2.5" fill="#ff8fbd"/>`,
    shelf: () => `<rect x="-46" y="10" width="92" height="7" rx="2" fill="${WOOD}" ${S(2.5)}/><path d="M-36 17 L-36 27 L-26 17 M36 17 L36 27 L26 17" fill="none" ${S(2.5)}/>
      <rect x="-42" y="-14" width="7" height="24" rx="1" fill="#ff6f61" ${S(1.6)}/><rect x="-35" y="-10" width="7" height="20" rx="1" fill="#4aa8ff" ${S(1.6)}/><path d="M-28 10 L-24 -10 L-17 -9 L-21 10 Z" fill="#ffd166" ${S(1.6)}/>
      <path d="M-6 10 L-6 -6 L8 -6 L8 10 Z" fill="#fff" ${S(2)}/><path d="M8 -2 C14 -2 14 6 8 6" fill="none" ${S(2)}/>${heart(1, 2, 0.5, '#ff8fbd')}
      ${path('M22 10 L20 -2 L36 -2 L34 10 Z', '#e07a5f', 2)}<path d="M28 -2 C22 -12 24 -18 27 -20 C29 -14 32 -10 28 -2 M28 -2 C34 -10 38 -10 40 -12 C38 -6 34 -3 28 -2" fill="#3fbf7f" ${S(1.6)}/>`,
    painting: () => `<rect x="-41" y="-31" width="82" height="62" rx="3" fill="${WOOD}" ${S(2.5)}/><rect x="-34" y="-24" width="68" height="48" fill="#bfe3ff"/><circle cx="18" cy="-10" r="6" fill="#ffd166"/>
      <path d="M-34 24 L-12 -8 L2 10 L14 -2 L34 24 Z" fill="#7d62c8"/><path d="M-12 -8 L-18 1 L-12 -1 L-6 2 Z" fill="#fff"/><rect x="-34" y="16" width="68" height="8" fill="#56c271"/>`,
    planter: () => `<path d="M-30 -2 L-30 -22 M-14 -2 L-14 -30 M2 -2 L2 -24 M18 -2 L18 -32 M30 -2 L30 -20" stroke="#2e9e66" stroke-width="2.5"/>
      ${[[-30, -24, '#ff8fbd'], [-14, -32, '#ffd166'], [2, -26, '#b38cff'], [18, -34, '#ff6f61'], [30, -22, '#7fdcff']].map(([x, y, c]) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-5" rx="3.2" ry="5" fill="${c}" ${S(1.2)} transform="rotate(${a})"/>`).join('')}<circle r="2.6" fill="#ffd166" ${S(1.2)}/></g>`).join('')}
      <rect x="-38" y="-4" width="76" height="22" rx="4" fill="${WOOD2}" ${S(2.5)}/><path d="M-30 18 L-30 26 M30 18 L30 26" ${S(2.5)}/>`,
    'rug-round': () => `<ellipse rx="72" ry="15" fill="#8b6cff" ${S(2.5)}/><ellipse rx="56" ry="10" fill="none" stroke="#b9a7ff" stroke-width="3"/><ellipse rx="34" ry="5.5" fill="#b9a7ff" opacity=".7"/>`,
    'rug-star': () => `<ellipse rx="74" ry="15" fill="#4aa8ff" ${S(2.5)}/><ellipse rx="64" ry="11" fill="none" stroke="#a6d6ff" stroke-width="2" stroke-dasharray="6 6"/><g transform="scale(1 .35)">${star(-34, 0, 9, '#ffd166', 2)}${star(0, -6, 12, '#ffd166', 2)}${star(34, 2, 9, '#fff', 2)}</g>`,
    'rug-rainbow': () => ['#ff6fae', '#ff9b62', '#ffd166', '#5ef2c4', '#7fdcff', '#b9a7ff'].map((c, i) => `<ellipse rx="${76 - i * 12}" ry="${16 - i * 2.5}" fill="${c}" ${i ? '' : S(2.5)}/>`).join('')
  };
  const ITEM_BOX = { table: [80, 82], plant: [56, 90], lamp: [70, 120], beanbag: [80, 50], bookshelf: [70, 120], cactus: [50, 74], fishtank: [80, 90], guitar: [44, 106], telescope: [90, 100], sofa: [96, 62], robot: [64, 94],
    poster: [64, 84], clock: [52, 52], shelf: [100, 52], painting: [90, 70], planter: [84, 64], 'rug-round': [150, 36], 'rug-star': [154, 36], 'rug-rainbow': [158, 38], lights: [200, 50], mobile: [80, 74] };
  const WALL = ['poster', 'clock', 'shelf', 'painting', 'planter'], RUG = ['rug-round', 'rug-star', 'rug-rainbow'];
  function lights(x0 = 24, x1 = 376, y = 18, sag = 34) {
    let g = `<path d="M${x0} ${y} C${x0 + (x1 - x0) * 0.27} ${y + sag} ${x1 - (x1 - x0) * 0.27} ${y + sag} ${x1} ${y}" fill="none" stroke="${METAL}" stroke-width="2"/>`;
    const cols = ['#ff8fbd', '#ffd166', '#7fdcff', '#b38cff', '#5ef2c4'];
    for (let i = 1; i < 12; i++) {
      const t = i / 12, mt = 1 - t, X = mt ** 3 * x0 + 3 * mt * mt * t * (x0 + (x1 - x0) * 0.27) + 3 * mt * t * t * (x1 - (x1 - x0) * 0.27) + t ** 3 * x1, Y = mt ** 3 * y + 3 * mt * mt * t * (y + sag) + 3 * mt * t * t * (y + sag) + t ** 3 * y;
      g += `<circle cx="${X.toFixed(1)}" cy="${(Y + 9).toFixed(1)}" r="9" fill="${cols[i % 5]}" opacity=".25"/><rect x="${(X - 2.5).toFixed(1)}" y="${Y.toFixed(1)}" width="5" height="4" fill="${METAL}"/><ellipse cx="${X.toFixed(1)}" cy="${(Y + 9).toFixed(1)}" rx="4" ry="5.5" fill="${cols[i % 5]}" ${S(1.4)}/>`;
    }
    return g;
  }
  function mobile(x = 108) {
    return `<path d="M${x} 0 V30" ${S(2)}/><rect x="${x - 32}" y="28" width="64" height="5" rx="2.5" fill="${WOOD}" ${S(2)}/><path d="M${x - 26} 33 V46 M${x} 33 V52 M${x + 26} 33 V42" stroke="${INK}" stroke-width="1.5"/>
      <ellipse cx="${x - 26}" cy="54" rx="13" ry="3.5" fill="none" stroke="#ffd166" stroke-width="2.5"/><circle cx="${x - 26}" cy="54" r="7" fill="#ff8fbd" ${S(2)}/><circle cx="${x}" cy="62" r="9" fill="#ffd166" ${S(2)}/><circle cx="${x + 26}" cy="49" r="6" fill="#7fdcff" ${S(2)}/>`;
  }
  // standalone preview of one item (for the shop)
  function itemSvg(iid, size = 72) {
    if (iid === 'lights') return `<svg viewBox="0 0 200 60" width="${size * 1.6}" height="${size * 0.5}" aria-hidden="true">${lights(10, 190, 6, 22)}</svg>`;
    if (iid === 'mobile') return `<svg viewBox="40 -4 136 82" width="${size}" height="${size * 0.62}" aria-hidden="true">${mobile(108)}</svg>`;
    const [w, h] = ITEM_BOX[iid] || [80, 80], f = ITEMS[iid]; if (!f) return '';
    const centred = WALL.includes(iid) || RUG.includes(iid);
    const vb = centred ? `${-w / 2} ${-h / 2} ${w} ${h}` : `${-w / 2} ${-h + 4} ${w} ${h}`;
    return `<svg viewBox="${vb}" width="${size}" height="${size * Math.min(1.4, h / w)}" aria-hidden="true">${f()}</svg>`;
  }
  /* ---------------- souvenirs (bottom-centre at 0,0, ~24 tall) ---------------- */
  const SOUVENIRS = {
    mosslight: () => `<circle cx="0" cy="-14" r="14" fill="#ff8fbd" opacity=".22"/>${path('M-3 0 L-2 -10 L2 -10 L3 0 Z', '#f6ead6', 1.6)}${path('M-11 -9 C-11 -22 11 -22 11 -9 Z', '#ff8fbd', 1.6)}<circle cx="-4" cy="-14" r="1.6" fill="#fff"/>`,
    tidewell: () => `${path('M0 0 L-12 -14 C-10 -22 10 -22 12 -14 Z', '#ffd1dc', 1.6)}<path d="M0 0 L-6 -19 M0 0 L0 -21 M0 0 L6 -19" stroke="#e2659a" stroke-width="1.2"/>`,
    embervale: () => `<circle cx="0" cy="-12" r="13" fill="#ff9b62" opacity=".22"/>${path('M-7 0 L-9 -12 L0 -24 L9 -12 L7 0 Z', '#ff9b62', 1.6)}<path d="M0 -24 L-3 0" stroke="#ffd166" stroke-width="1.5"/>`,
    glacia: () => `<rect x="-9" y="-4" width="18" height="5" rx="1.5" fill="${WOOD2}" ${S(1.4)}/><circle cx="0" cy="-13" r="10" fill="#e6f7ff" ${S(1.6)}/><path d="M0 -20 L-5 -9 L5 -9 Z" fill="#3fbf7f"/><circle cx="-4" cy="-17" r="1" fill="#fff"/><circle cx="4" cy="-14" r="1" fill="#9ec9ff"/>`,
    nimbus: () => `<rect x="-9" y="-22" width="18" height="22" rx="4" fill="#eaf6ff" ${S(1.6)}/><rect x="-10" y="-25" width="20" height="4" rx="1.5" fill="${WOOD}" ${S(1.4)}/><g fill="#fff"><circle cx="-3" cy="-10" r="4"/><circle cx="2" cy="-12" r="5"/><circle cx="5" cy="-8" r="3.5"/></g><circle cx="-6" cy="-6" r="1.6" fill="#ffc4dc"/>`,
    lumen: () => `<circle cx="0" cy="-12" r="13" fill="#8be9fd" opacity=".22"/>${path('M-6 0 L-8 -14 L0 -26 L8 -14 L6 0 Z', '#8be9fd', 1.6)}${path('M0 -26 L8 -14 L6 0 L0 0 Z', '#ff79c6', 0)}<path d="M-6 0 L-8 -14 L0 -26 L8 -14 L6 0 Z" fill="none" ${S(1.6)}/>`,
    halcyon: () => `<rect x="-8" y="-3" width="16" height="4" rx="1.5" fill="${WOOD2}" ${S(1.4)}/><path d="M0 -3 V-10" ${S(1.6)}/><ellipse cx="0" cy="-15" rx="12" ry="3.2" fill="none" stroke="#ffd166" stroke-width="2"/><circle cx="0" cy="-15" r="6" fill="#ffcf71" ${S(1.6)}/>`
  };
  function souvenirSvg(pid, size = 40) { const f = SOUVENIRS[pid]; return f ? `<svg viewBox="-15 -30 30 32" width="${size}" height="${size}" aria-hidden="true">${f()}</svg>` : ''; }

  /* ---------------- cabin ---------------- */
  const FLOOR_X = { floor1: 46, floor2: 118, floor3: 200, floor4: 282, floor5: 354 };
  // cabin: { slot: itemId }, visited: [planet indexes], here: planet id for the porthole, edit: show empty slots
  function cabin(state, o = {}) {
    const c = state.cabin || {}, clip = id('port'), pid = o.here || 'launchpad';
    // tap area (invisible) + a small "+" marker where an empty spot's furniture would stand
    const slotBox = (slot, x, y, w, h, label, ax, ay) => o.edit ? `<g class="slot${c[slot] ? ' filled' : ''}" data-slot="${slot}" tabindex="0" role="button" aria-label="${label}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="transparent"/>${c[slot] ? '' : `<circle cx="${ax}" cy="${ay}" r="12" fill="rgba(124,92,255,.14)" stroke="#9b87ff" stroke-width="2" stroke-dasharray="4 3"/><path d="M${ax - 5} ${ay} H${ax + 5} M${ax} ${ay - 5} V${ay + 5}" stroke="#7c5cff" stroke-width="2.5" stroke-linecap="round"/>`}</g>` : '';
    const floorItem = slot => { const it = c[slot]; if (!it || !ITEMS[it]) return ''; const x = FLOOR_X[slot], y = slot === 'floor3' ? 226 : 216; return `<g transform="translate(${x} ${y}) scale(.82)">${ITEMS[it]()}</g>`; };
    const wallItem = (slot, x) => { const it = c[slot]; return it && ITEMS[it] ? `<g transform="translate(${x} 96) scale(.86)">${ITEMS[it]()}</g>` : ''; };
    const souv = (state.visited || []).filter(i => i > 0).sort((a, b) => a - b).slice(0, 7);
    const PL = ['launchpad', 'mosslight', 'tidewell', 'embervale', 'glacia', 'nimbus', 'lumen', 'halcyon'];
    const ceiling = c.ceiling === 'lights' ? lights() : c.ceiling === 'mobile' ? mobile(108) : '';
    return `<svg viewBox="0 0 400 262" class="cabin-svg" role="img" aria-label="Rocket cabin">
      <defs><clipPath id="${clip}"><circle cx="200" cy="74" r="40"/></clipPath><radialGradient id="${clip}w" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="#f6f2ff"/><stop offset="1" stop-color="#ddd3fb"/></radialGradient></defs>
      <rect x="2" y="2" width="396" height="258" rx="28" fill="url(#${clip}w)" ${S(3)}/>
      <path d="M110 4 V205 M290 4 V205" stroke="#d9cff9" stroke-width="2"/>${[[110, 24], [110, 180], [290, 24], [290, 180]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#c7b9ef"/>`).join('')}
      <path d="M3 205 L397 205 L397 232 Q397 259 370 259 L30 259 Q3 259 3 232 Z" fill="#d6cbf5"/><path d="M3 205 H397" stroke="${INK}" stroke-width="2.5"/><path d="M70 205 L56 259 M150 205 L144 259 M250 205 L256 259 M330 205 L344 259" stroke="#c4b5ee" stroke-width="2"/>
      <circle cx="200" cy="74" r="50" fill="#cfc4f2" ${S()}/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<circle cx="${(200 + 45 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(74 + 45 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="2.2" fill="#9f92cf"/>`).join('')}
      <g clip-path="url(#${clip})"><g transform="translate(146.7 34) scale(.2667)">${scene(pid)}</g></g><circle cx="200" cy="74" r="40" fill="none" ${S()}/><path d="M176 58 A30 30 0 0 1 196 46" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
      <rect x="128" y="146" width="144" height="7" rx="2" fill="${WOOD}" ${S(2.5)}/><path d="M140 153 L140 161 L148 153 M260 153 L260 161 L252 153" fill="none" ${S(2)}/>
      ${souv.map((pi, k) => `<g transform="translate(${142 + k * 19.5} 146) scale(.72)">${SOUVENIRS[PL[pi]]()}</g>`).join('')}
      ${souv.length ? '' : `<text x="200" y="141" text-anchor="middle" font-size="8.5" fill="#9f92cf">${o.shelfText || 'souvenirs from your journey go here'}</text>`}
      ${ceiling}
      ${wallItem('wallL', 62)}${wallItem('wallR', 338)}
      ${c.rug && ITEMS[c.rug] ? `<g transform="translate(200 232)">${ITEMS[c.rug]()}</g>` : ''}
      ${['floor1', 'floor2', 'floor4', 'floor5', 'floor3'].map(floorItem).join('')}
      ${slotBox('ceiling', 14, 6, 126, 44, 'Ceiling', 74, 24)}${slotBox('wallL', 18, 54, 88, 84, 'Left wall', 62, 96)}${slotBox('wallR', 294, 54, 88, 84, 'Right wall', 338, 96)}
      ${Object.entries(FLOOR_X).map(([s, x]) => slotBox(s, x - 34, s === 'floor3' ? 160 : 134, 68, s === 'floor3' ? 68 : 82, 'Floor', x, s === 'floor3' ? 206 : 192)).join('')}
      ${slotBox('rug', 128, 230, 144, 28, 'Rug', 200, 244)}
    </svg>`;
  }

  root.SpaceArt = { coin, rocket, rocketGroup, sceneSvg, scene, planetIcon, itemSvg, souvenirSvg, cabin, PAINTS, star };
})(window);
