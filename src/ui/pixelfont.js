const LINE = 9, CAP = 7, GAP = 1, CACHE_MAX = 500;

const SRC = {
  '!': '#/#/#/#/#/./#',
  '"': '#.#/#.#',
  '#': '.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.',
  '$': '..#../.####/#.#../.###./..#.#/####./..#..',
  '%': '##.../##..#/...#./..#../.#.../#..##/...##',
  '&': '.##../#..#./#.#../.#.../#.#.#/#..#./.##.#',
  "'": '#/#',
  '(': '.#/#./#./#./#./#./.#',
  ')': '#./.#/.#/.#/.#/.#/#.',
  '*': '1:#.#/.#./#.#',
  '+': '2:.#./###/.#.',
  ',': '5:.#/.#/#.',
  '-': '3:###',
  '.': '6:#',
  '/': '..#/..#/.#./.#./.#./#../#..',
  '0': '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  '1': '..#../.##../..#../..#../..#../..#../.###.',
  '2': '.###./#...#/....#/...#./..#../.#.../#####',
  '3': '.###./#...#/....#/..##./....#/#...#/.###.',
  '4': '...#./..##./.#.#./#..#./#####/...#./...#.',
  '5': '#####/#..../####./....#/....#/#...#/.###.',
  '6': '..##./.#.../#..../####./#...#/#...#/.###.',
  '7': '#####/....#/...#./..#../..#../..#../..#..',
  '8': '.###./#...#/#...#/.###./#...#/#...#/.###.',
  '9': '.###./#...#/#...#/.####/....#/...#./.##..',
  ':': '2:#/././#',
  ';': '2:.#/../../.#/.#/#.',
  '<': '1:..#/.#./#../.#./..#',
  '=': '2:###/.../###',
  '>': '1:#../.#./..#/.#./#..',
  '?': '.###./#...#/....#/...#./..#../...../..#..',
  '@': '.###./#...#/#.###/#.#.#/#.###/#..../.###.',
  'A': '.###./#...#/#...#/#####/#...#/#...#/#...#',
  'B': '####./#...#/#...#/####./#...#/#...#/####.',
  'C': '.###./#...#/#..../#..../#..../#...#/.###.',
  'D': '####./#...#/#...#/#...#/#...#/#...#/####.',
  'E': '#####/#..../#..../####./#..../#..../#####',
  'F': '#####/#..../#..../####./#..../#..../#....',
  'G': '.###./#...#/#..../#.###/#...#/#...#/.###.',
  'H': '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  'I': '###/.#./.#./.#./.#./.#./###',
  'J': '...#/...#/...#/...#/...#/#..#/.##.',
  'K': '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  'L': '#.../#.../#.../#.../#.../#.../####',
  'M': '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  'N': '#...#/#...#/##..#/#.#.#/#..##/#...#/#...#',
  'O': '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  'P': '####./#...#/#...#/####./#..../#..../#....',
  'Q': '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  'R': '####./#...#/#...#/####./#.#../#..#./#...#',
  'S': '.###./#...#/#..../.###./....#/#...#/.###.',
  'T': '#####/..#../..#../..#../..#../..#../..#..',
  'U': '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  'V': '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  'W': '#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.',
  'X': '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  'Y': '#...#/#...#/.#.#./..#../..#../..#../..#..',
  'Z': '#####/....#/...#./..#../.#.../#..../#####',
  '[': '##/#./#./#./#./#./##',
  '\\': '#../#../.#./.#./.#./..#/..#',
  ']': '##/.#/.#/.#/.#/.#/##',
  '^': '.#./#.#',
  '_': '7:####',
  '`': '#./.#',
  'a': '2:.###./....#/.####/#...#/.####',
  'b': '#..../#..../####./#...#/#...#/#...#/####.',
  'c': '2:.###/#.../#.../#.../.###',
  'd': '....#/....#/.####/#...#/#...#/#...#/.####',
  'e': '2:.###./#...#/#####/#..../.###.',
  'f': '..##/.#../####/.#../.#../.#../.#..',
  'g': '2:.####/#...#/#...#/#...#/.####/....#/.###.',
  'h': '#..../#..../####./#...#/#...#/#...#/#...#',
  'i': '#/./#/#/#/#/#',
  'j': '..#/.../..#/..#/..#/..#/..#/..#/##.',
  'k': '#.../#.../#..#/#.#./##../#.#./#..#',
  'l': '#./#./#./#./#./#./.#',
  'm': '2:####./#.#.#/#.#.#/#.#.#/#.#.#',
  'n': '2:####./#...#/#...#/#...#/#...#',
  'o': '2:.###./#...#/#...#/#...#/.###.',
  'p': '2:####./#...#/#...#/#...#/####./#..../#....',
  'q': '2:.####/#...#/#...#/#...#/.####/....#/....#',
  'r': '2:#.##/##../#.../#.../#...',
  's': '2:.####/#..../.###./....#/####.',
  't': '1:.#../####/.#../.#../.#../..##',
  'u': '2:#...#/#...#/#...#/#...#/.####',
  'v': '2:#...#/#...#/#...#/.#.#./..#..',
  'w': '2:#...#/#...#/#.#.#/#.#.#/.#.#.',
  'x': '2:#...#/.#.#./..#../.#.#./#...#',
  'y': '2:#...#/#...#/#...#/#...#/.####/....#/.###.',
  'z': '2:#####/...#./..#../.#.../#####',
  '{': '..#/.#./.#./#../.#./.#./..#',
  '|': '#/#/#/#/#/#/#',
  '}': '#../.#./.#./..#/.#./.#./#..',
  '~': '2:.#.../#.#.#/...#.',
  '·': '3:#',
  '×': '3:#.#/.#./#.#',
  '←': '1:..#../.#.../#####/.#.../..#..',
  '→': '1:..#../...#./#####/...#./..#..',
  '↑': '..#../.###./#.#.#/..#../..#../..#../..#..',
  '↓': '..#../..#../..#../..#../#.#.#/.###./..#..',
  '–': '3:####',
  '…': '6:#.#.#',
};
const UNKNOWN_SRC = '1:####/#..#/#..#/#..#/#..#/####';

function parse(def) {
  let off = 0, s = def;
  if (s.length > 1 && s[1] === ':' && s[0] >= '0' && s[0] <= '9') { off = +s[0]; s = s.slice(2); }
  const rows = s.split('/');
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  const bits = new Uint8Array(LINE);
  for (let i = 0; i < rows.length && off + i < LINE; i++) {
    const r = rows[i]; let b = 0;
    for (let x = 0; x < r.length; x++) if (r[x] === '#') b |= 1 << x;
    bits[off + i] = b;
  }
  return { w, bits };
}

const glyphs = new Map();
glyphs.set(' ', { w: 3, bits: new Uint8Array(LINE) });
for (const ch in SRC) glyphs.set(ch, parse(SRC[ch]));
const UNKNOWN = parse(UNKNOWN_SRC);

function measure(str) {
  str = String(str);
  let w = 0, n = 0;
  for (const ch of str) { w += (glyphs.get(ch) || UNKNOWN).w + GAP; n++; }
  return n ? w - GAP : 0;
}

const cache = new Map();
const DIRS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

function remember(key, entry) {
  cache.set(key, entry);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return entry;
}

function run(str, color, shadow, outline) {
  const key = 't\u0001' + str + '\u0001' + color + '\u0001' + shadow + '\u0001' + outline;
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const gl = [];
  let w = 0;
  for (const ch of str) { const g = glyphs.get(ch) || UNKNOWN; gl.push(g); w += g.w + GAP; }
  if (gl.length) w -= GAP;
  const o = outline ? 1 : 0, sh = shadow ? 1 : 0;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, w + 2 * o + sh);
  cv.height = LINE + 2 * o + sh;
  const c = cv.getContext('2d');
  const paint = (dx, dy) => {
    let x = o + dx;
    for (const g of gl) {
      for (let r = 0; r < LINE; r++) {
        let b = g.bits[r], cx = 0;
        while (b) { if (b & 1) c.fillRect(x + cx, o + r + dy, 1, 1); b >>= 1; cx++; }
      }
      x += g.w + GAP;
    }
  };
  if (shadow) {
    c.fillStyle = shadow;
    paint(1, 1);
    if (outline) for (const d of DIRS) paint(d[0] + 1, d[1] + 1);
  }
  if (outline) { c.fillStyle = outline; for (const d of DIRS) paint(d[0], d[1]); }
  c.fillStyle = color;
  paint(0, 0);
  return remember(key, { cv, w, o });
}

const NOOPT = {};

function text(ctx, str, x, y, s, color, opts) {
  str = String(str);
  if (!str.length) return 0;
  s = Math.max(1, Math.round(s || 1));
  const op = opts || NOOPT;
  const e = run(str, color || '#ffffff', op.shadow || '', op.outline || '');
  const wpx = e.w * s;
  let dx = x;
  if (op.align === 'c' || op.align === 'center') dx = x - wpx / 2;
  else if (op.align === 'r' || op.align === 'right') dx = x - wpx;
  dx = Math.round(dx);
  const dy = Math.round(y);
  const a = op.alpha === undefined ? 1 : op.alpha;
  if (a <= 0) return wpx;
  if (ctx.imageSmoothingEnabled) ctx.imageSmoothingEnabled = false;
  const ga = ctx.globalAlpha;
  if (a < 1) ctx.globalAlpha = ga * a;
  ctx.drawImage(e.cv, dx - e.o * s, dy - e.o * s, e.cv.width * s, e.cv.height * s);
  if (a < 1) ctx.globalAlpha = ga;
  return wpx;
}

const PAL = {
  G: '#e8b04a', g: '#a8742a', Y: '#ffe2a0',
  B: '#e9dfc8', b: '#b9ad93',
  E: '#ff8a3c', e: '#c9481e', d: '#7a2a14',
  C: '#8fc7ff', c: '#4f86c6',
  S: '#9aa3b0', s: '#5b6472', k: '#353b49',
  W: '#8a6a48', w: '#5a4330',
  P: '#b078ff', R: '#d8382c', r: '#821c18', L: '#4a88ee', K: '#1a1820',
  o: '#0b0d14',
};

const ICONS = {
  coin: [
    '..oooo..',
    '.oYYGGo.',
    'oYGGGGgo',
    'oYGgGGgo',
    'oGGgGGgo',
    'oGGGGggo',
    '.oGgggo.',
    '..oooo..',
  ],
  flame: [
    '....o...',
    '...oEo..',
    '...oEEo.',
    '..oEEEo.',
    '.oEEYEEo',
    'oEEYYEEo',
    'oEYYYYEo',
    'oeEYYEeo',
    '.oeEEeo.',
    '..oooo..',
  ],
  // 交叉双剑：击杀数图标（左右对称，9×9）
  swords: [
    'B.......B',
    '.B.....B.',
    '..S...S..',
    '...S.S...',
    '....S....',
    '.G.S.S.G.',
    '..G...G..',
    '.W.G.G.W.',
    'G.......G',
  ],
  // 灰色小布袋：杂物材料图标
  pouch: [
    '...ooo...',
    '..oSSSo..',
    '...ooo...',
    '..oSSSo..',
    '.oSSSSSo.',
    'oSSSSSSSo',
    'oSSSSSSso',
    'oSSsSSsso',
    '.ooooooo.',
  ],
  banner: [
    'S.......',
    'Wddddddd',
    'WeEEEEEe',
    'WeEEYEEe',
    'WeEYEYEe',
    'WeEEYEEe',
    'WeEEEEEe',
    'WeEe.eEe',
    'Wed...de',
    'W.......',
  ],
  hourglass: [
    'WWWWWWW',
    '.S...S.',
    '.SGGGS.',
    '..SGS..',
    '...S...',
    '..SGS..',
    '.S.G.S.',
    '.SGGGS.',
    'WWWWWWW',
  ],
  sound: [
    '...B......',
    '..BB...G..',
    'BBBB....G.',
    'BBBB.G..G.',
    'BBBB.G..G.',
    'BBBB....G.',
    '..bb...G..',
    '...b......',
  ],
  mute: [
    '...B......',
    '..BB......',
    'BBBB.e..e.',
    'BBBB..ee..',
    'BBBB..ee..',
    'BBBB.e..e.',
    '..bb......',
    '...b......',
  ],
  helm: [
    '....E....',
    '..SSSSS..',
    '.SBSSSSs.',
    '.SSSSSSs.',
    '.SooSoos.',
    '.SS.S.ss.',
    '.SS.S.ss.',
    '..S...s..',
  ],
  hand: [
    '...oo....',
    '..oBBo...',
    '..oBBo...',
    '..oBBooo.',
    '..oBBbBbo',
    'ooBBBbBbo',
    'oBBBBBBBo',
    '.oBBBBbo.',
    '..ooooo..',
  ],
  star: [
    '..Y..',
    'YGGGG',
    '.GGG.',
    'GG.Gg',
    'G...g',
  ],
  starEmpty: [
    '..s..',
    'sssss',
    '.sss.',
    'ss.ss',
    's...s',
  ],
  skSword: [
    '..........oBo',
    '.........oBBo',
    '........oBBso',
    '.......oBBso.',
    '......oBBso..',
    '..oo.oBBso...',
    '..oGoBso.....',
    '...oGo.......',
    '..oWoGo......',
    '.oWo..oo.....',
    'oGo..........',
    '.o...........',
  ],
  skWhirl: [
    '....oooooo...',
    '..ooGGGGYYo..',
    '.oGGYoooYYGo.',
    'oGYoo...ooGGo',
    'oGo.......oYo',
    '.o..oBBo...oo',
    'oo..oBBo...o.',
    'oYo.......oGo',
    'oGGoo...ooGYo',
    '.oGYYoooYGGo.',
    '..oYYGGGGoo..',
    '...oooooo....',
  ],
  skBolt: [
    '......ooooo..',
    '.....oCCCCo..',
    '....oCCCoo...',
    '...oCCCo.....',
    '..oCCCCooooo.',
    '.oCCBBBBCCCo.',
    '.ooooCCCooo..',
    '....oCCCo....',
    '...oCCCo.....',
    '..oCCco......',
    '.oCCo........',
    '.ooo.........',
  ],
  skFire: [
    '.......oo....',
    '.....ooEEo...',
    '....oEEYYEo..',
    '...oEEYYYYEo.',
    '..oEEYBBBBYo.',
    '.oEEYYBBBBYo.',
    '.oEEYYYYYYEo.',
    '..oEEYYYYEo..',
    '..oeEEEEeo...',
    '...oeeEEo....',
    '....oooo.....',
  ],
  skFrost: [
    '......o......',
    '...o.oCo.o...',
    '..oCoCCCoCo..',
    '...ooCCCo....',
    '.oCoCBBCOCo..',
    'oCCCBBBBCCCo.',
    '.oCoCBBCoCo..',
    '...ooCCCo....',
    '..oCoCCCoCo..',
    '...o.oCo.o...',
    '......o......',
  ],
  skCharge: [
    '......ooo....',
    '.......oYYo..',
    '........oYYo.',
    '.ooooooooYYYo',
    'oEEEEEEEEBBBo',
    '.ooooooooYYYo',
    '........oYYo.',
    '.......oYYo..',
    '......ooo....',
  ],
  skCry: [
    '.........o..o',
    '........oYo..',
    '..ooo..oYo.o.',
    '.oGGGo.......',
    'oGGGGoo.ooo..',
    'oGGGYGo..oYo.',
    '.oGGGGo......',
    '..oGGo..oYo..',
    '.owwwo....o..',
    'oWWoo........',
  ],
  skFan: [
    '....oo....oo.',
    '...oBBo..oBBo',
    '...oBso..oBso',
    '.oo.oBo.oBso.',
    'oBBo.oBoBso..',
    '.oBso.oBso...',
    '..oBo.oGo....',
    '...oGoGo.....',
    '....oWo......',
  ],
  skMeteor: [
    '........oo...',
    '.......oEEo..',
    '......oEYYo..',
    '....ooEEYYo..',
    '...oEEYYYo...',
    '..oEEYYYYo...',
    '.oSSSEEYo....',
    'oSSskSEo.....',
    'oSsskoo......',
    '.oooo........',
  ],
  skDash: [
    '.....oooo....',
    '....oCCCCo...',
    '...oCCo......',
    '..oWWWoooo...',
    '.oWWWWWWBo...',
    'oWWWWWWWWBBo.',
    'oGGGGGGGGGGoo',
    '.ooooooooooo.',
  ],
  skPotion: [
    '....oooo.....',
    '....oWWo.....',
    '....oBBo.....',
    '...ooBSoo....',
    '..oRRRRRRo...',
    '.oRBBBRRRRo..',
    '.oRBRRRRRro..',
    '.oRRRRRRRro..',
    '..oRRRRrro...',
    '...oooooo....',
  ],
  skHammer: [
    '..oooooooo...',
    '.oGGGGGGGGoo.',
    '.oGGSSSSGGGo.',
    '.oGGGGGGGGGo.',
    '..oooWWoooo..',
    '....oWWo.....',
    '....oWWo.....',
    '....oWWo.....',
    '....oWwo.....',
    '....oooo.....',
  ],
  skShield: [
    '..oooooooo...',
    '.oCCCCCCCCo..',
    '.oCWWCCWWCo..',
    '.oCWWWWWWCo..',
    '.oCWWCCWWCo..',
    '..oCCCCCCo...',
    '...oCCCCo....',
    '....oCCo.....',
    '.....oo......',
  ],
  bag: [
    '....oooo.....',
    '...oWGGWo....',
    '..oWWWWWWo...',
    '.oWWGGGGWWo..',
    '.oWWWWWWWWo..',
    '.oWWwGGwWWo..',
    '.oWWwwwwWWo..',
    '..oooooooo...',
  ],
  forge: [
    '.........oGo.',
    '.....oEo.....',
    '.ooooooooooo.',
    'oSSSSSSSSSSSo',
    '.ooSSSSSSSoo.',
    '...oSSSSSo...',
    '..oSSssSSSo..',
    '.ooooooooooo.',
  ],
  shrine: [
    '.....oo......',
    '....oPPo.....',
    '...oPBBPo....',
    '...oPPPPo....',
    '...oSSSSo....',
    '...oSSsso....',
    '..oSSSSSSo...',
    '.oooooooooo..',
  ],
  rotate: [
    '..oooooo.',
    '.oGGGGYYo',
    'oGoo..oo.',
    'oGo....oo',
    'oGo..oGYo',
    '.oo..oGGo',
    '.oYYGGGGo',
    '..ooooo..',
    '.........',
  ],
  full: [
    'ooo...ooo',
    'oGYo.oYGo',
    'oGo...oGo',
    '.oo...oo.',
    '.........',
    '.oo...oo.',
    'oGo...oGo',
    'oGYo.oYGo',
    'ooo...ooo',
  ],
  gloves: [
    '..ooo..ooo...',
    '.oSSSooSSSo..',
    '.oSWWoSWWWo..',
    '.oSSSoSSSSo..',
    '..oSSSSSSo...',
    '..oSSGGSSo...',
    '..oWWssWWo...',
    '..osssssso...',
    '...oooooo....',
    '.............',
  ],
  boots: [
    '....ooooo....',
    '....oGddo....',
    '....odddo....',
    '....odddoo...',
    '...oodddedo..',
    '..odddddedo..',
    '..oGGGGGGGo..',
    '..ooooooooo..',
    '.............',
    '.............',
  ],
  belt: [
    '.............',
    '.............',
    '..ooooooooo..',
    '.oddoGGGoddo.',
    '.odeoGYGodeo.',
    '.oddoGGGoddo.',
    '..ooooooooo..',
    '.............',
    '.............',
    '.............',
  ],
  amulet: [
    '...oGGGGGo...',
    '..oGo...oGo..',
    '.oGo.....oGo.',
    '..oGo...oGo..',
    '...ooGYGoo...',
    '....oBBBo....',
    '...oBWWBbo...',
    '....oBBbo....',
    '.....ooo.....',
    '.............',
  ],
  ring: [
    '.....ooo.....',
    '....oCCWo....',
    '...ooGYGoo...',
    '..oGo...oGo..',
    '.oGo.....oGo.',
    '.oGo.....oGo.',
    '..oGo...oGo..',
    '...ooGGGoo...',
    '.....ooo.....',
    '.............',
  ],
  armor: [
    '..ooo...ooo..',
    '.oSSSoooSSSo.',
    '.oSWSSSSSWSo.',
    '.ooSSSSSSSoo.',
    '..oSSGGGSSo..',
    '..oSSGYGSSo..',
    '..oSSSSSSSo..',
    '..oSSsssSSo..',
    '..ooooooooo..',
    '.............',
  ],
  gem: [
    '....ooooo....',
    '...oCWWCCo...',
    '..oCWWCCCCo..',
    '.oCBBCCBBCCo.',
    '.oBBBBBBbbCo.',
    '..oBBBBbbbo..',
    '...oBBBbo....',
    '....oBbo.....',
    '.....oo......',
    '.............',
  ],
  book: [
    '..ooooooooo..',
    '.oGWWWWWWWRo.',
    '.oGWRRRWRRRo.',
    '.oGWWRRWRRRo.',
    '.oGWRRRRWRRo.',
    '.oGWWWWWWWRo.',
    '.oGYYYYYYRro.',
    '.oddddddddro.',
    '..ooooooooo..',
    '.............',
  ],
  swap: [
    '....ooooo....',
    '..ooGGGGYoo..',
    '.oGWo....oWo.',
    '.oGo.........',
    '...oooooooo..',
    '........oGo..',
    '.oYo....oGYo.',
    '..ooGGGGYoo..',
    '....ooooo....',
    '.............',
  ],
};

const iconMeta = {};
for (const name in ICONS) {
  const rows = ICONS[name];
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  iconMeta[name] = [w, rows.length];
}

function iconCanvas(name) {
  const key = 'i\u0001' + name;
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const rows = ICONS[name], m = iconMeta[name];
  const cv = document.createElement('canvas');
  cv.width = m[0]; cv.height = m[1];
  const c = cv.getContext('2d');
  for (let y = 0; y < rows.length; y++) {
    const r = rows[y];
    for (let x = 0; x < r.length; x++) {
      const col = PAL[r[x]];
      if (col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); }
    }
  }
  return remember(key, { cv });
}

function icon(ctx, name, x, y, s, alpha) {
  if (!ICONS[name]) return;
  const a = alpha === undefined ? 1 : alpha;
  if (a <= 0) return;
  s = Math.max(1, Math.round(s || 1));
  const e = iconCanvas(name);
  if (ctx.imageSmoothingEnabled) ctx.imageSmoothingEnabled = false;
  const ga = ctx.globalAlpha;
  if (a < 1) ctx.globalAlpha = ga * a;
  ctx.drawImage(e.cv, Math.round(x), Math.round(y), e.cv.width * s, e.cv.height * s);
  if (a < 1) ctx.globalAlpha = ga;
}

function iconSize(name) {
  const m = iconMeta[name];
  return m ? [m[0], m[1]] : [0, 0];
}

export const PX = {
  LINE, CAP, measure, text, icon, iconSize,
  icons: Object.keys(ICONS), palette: PAL,
};
