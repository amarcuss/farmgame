'use strict';
// =====================================================================
//  Little Acres — a tiny pixel-art farm builder. All art is drawn in code.
// =====================================================================

const MW = 46, MH = 36;                       // map size in tiles (16px each)
const GRASS = 0, SOIL = 1, PATH = 2, WATER = 3;
const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]]; // down, left, right, up
const DAY_START = 360, DAY_END = 1440, MIN_PER_SEC = 2.5;
const CAN_MAX = 24;
const SAVE_KEY = 'little-acres-save-v1';

const CROPS = [
  { name: 'Turnip',  seed: 20,  sell: 45,  days: 3, regrow: 0, col: '#b565c9' },
  { name: 'Carrot',  seed: 30,  sell: 75,  days: 4, regrow: 0, col: '#f08a2c' },
  { name: 'Potato',  seed: 45,  sell: 115, days: 5, regrow: 0, col: '#c9a15a' },
  { name: 'Tomato',  seed: 60,  sell: 50,  days: 6, regrow: 2, col: '#e23b2e' },
  { name: 'Corn',    seed: 80,  sell: 80,  days: 7, regrow: 3, col: '#f6d743' },
  { name: 'Pumpkin', seed: 120, sell: 340, days: 9, regrow: 0, col: '#e0701c' },
];
// Sellable goods: crops 0-5, then egg (6) and milk (7)
const GOODS = CROPS.map(c => ({ name: c.name, sell: c.sell })).concat([{ name: 'Egg', sell: 40 }, { name: 'Milk', sell: 130 }]);
const EGG = 6, MILK = 7;

const BLD = {
  house: { w: 5, h: 3 },
  bin:   { w: 1, h: 1 },
  coop:  { w: 3, h: 2, cap: 4 },
  barn:  { w: 4, h: 3, cap: 3 },
};
const BUILD = [
  { id: 'fence',     name: 'Fence',        desc: 'Keeps animals where you want them.', wood: 1 },
  { id: 'path',      name: 'Stone Path',   desc: 'A tidy walkway.', stone: 1 },
  { id: 'sprinkler', name: 'Sprinkler',    desc: 'Waters the 8 tiles around it every morning.', stone: 6, gold: 120 },
  { id: 'lamp',      name: 'Lamp Post',    desc: 'Lights up the night.', wood: 2, stone: 2, gold: 40 },
  { id: 'flower',    name: 'Flowers',      desc: 'Purely for looks.', gold: 10 },
  { id: 'sapling',   name: 'Tree Sapling', desc: 'Grows into a tree in 4 days.', gold: 15 },
  { id: 'coop',      name: 'Chicken Coop', desc: 'Houses 4 chickens. Takes 3x2 tiles.', wood: 40, stone: 15, gold: 300, w: 3, h: 2 },
  { id: 'barn',      name: 'Barn',         desc: 'Houses 3 cows. Takes 4x3 tiles.', wood: 80, stone: 40, gold: 900, w: 4, h: 3 },
];
const ANIMALS = [
  { name: 'Chicken', price: 150, home: 'coop', speed: 16, desc: 'Lays an egg every day.' },
  { name: 'Cow',     price: 500, home: 'barn', speed: 9,  desc: 'Gives milk every day.' },
];
const SOLID = { tree: 1, rock: 1, fence: 1, sprinkler: 1, lamp: 1, bld: 1 };
const REFUND = { fence: { wood: 1 }, sprinkler: { stone: 6 }, lamp: { wood: 2, stone: 2 }, flower: {}, sapling: {} };

const $ = id => document.getElementById(id);
const rand = n => Math.floor(Math.random() * n);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------------------------------------------------------------------
//  Sprite toolkit
// ---------------------------------------------------------------------
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
// Draws onto a fresh canvas with simple pixel helpers, then traces a 1px outline.
function sprite(w, h, draw, outline, pad) {
  if (pad === undefined) pad = outline ? 1 : 0;
  const c = mkCanvas(w + pad * 2, h + pad * 2), g = c.getContext('2d');
  const p = {
    r(x, y, rw, rh, col) { g.fillStyle = col; g.fillRect(x + pad, y + pad, rw, rh); },
    p(x, y, col) { g.fillStyle = col; g.fillRect(x + pad, y + pad, 1, 1); },
    e(cx, cy, rx, ry, col) {
      g.fillStyle = col;
      for (let y = -ry; y <= ry; y++) {
        const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.5) * (ry + 0.5)))));
        g.fillRect(cx - hw + pad, cy + y + pad, hw * 2 + 1, 1);
      }
    },
    line(x0, y0, x1, y1, col) {
      g.fillStyle = col;
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
      for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n) + pad, Math.round(y0 + (y1 - y0) * i / n) + pad, 1, 1);
    },
  };
  draw(p);
  if (outline) {
    const cw = c.width, ch = c.height, d = g.getImageData(0, 0, cw, ch).data;
    const a = (x, y) => x >= 0 && y >= 0 && x < cw && y < ch && d[(y * cw + x) * 4 + 3] > 0;
    const pts = [];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++)
      if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) pts.push(x, y);
    g.fillStyle = outline;
    for (let i = 0; i < pts.length; i += 2) g.fillRect(pts[i], pts[i + 1], 1, 1);
  }
  return c;
}

const SP = {};
const G1 = '#2f7a36', G2 = '#3f9a42', G3 = '#63bd55';
const OUT = '#2b1b12', LEAF_OUT = '#1f3d1c';

function drawPlayer(p, dir, f) {
  const side = dir === 1 || dir === 2, flip = dir === 2;
  const R = (x, y, w, h, c) => p.r(flip ? 16 - x - w : x, y, w, h, c);
  const SK = '#f2c79a', HAT = '#ecc95f', HATD = '#b8923a', HAIR = '#6b3f22', SH = '#d9534f', SHD = '#b03d3a',
        OV = '#3f6fb5', BOOT = '#4a3222', EYE = '#2b1b12';
  const l1 = f === 1 ? -1 : 0, l2 = f === 2 ? -1 : 0;
  // legs
  if (!side) {
    R(4, 16, 3, 3 + l1, OV); R(4, 19 + l1, 3, 2, BOOT);
    R(9, 16, 3, 3 + l2, OV); R(9, 19 + l2, 3, 2, BOOT);
  } else if (f === 0) { R(6, 16, 4, 3, OV); R(5, 19, 5, 2, BOOT); }
  else if (f === 1) { R(4, 16, 3, 3, OV); R(3, 19, 4, 2, BOOT); R(9, 16, 3, 2, OV); R(8, 18, 4, 2, BOOT); }
  else { R(5, 16, 3, 2, OV); R(4, 18, 4, 2, BOOT); R(9, 16, 3, 3, OV); R(8, 19, 4, 2, BOOT); }
  // body + overalls
  R(4, 10, 8, 6, SH);
  R(5, 12, 6, 4, OV);
  if (!side) { R(5, 10, 1, 2, OV); R(10, 10, 1, 2, OV); }
  // arms
  if (!side) {
    R(2, 10, 2, 5 + l2, SH); R(2, 15 + l2, 2, 1, SK);
    R(12, 10, 2, 5 + l1, SH); R(12, 15 + l1, 2, 1, SK);
  } else { R(7, 10, 2, 5, SHD); R(7, 15, 2, 1, SK); }
  // head
  R(4, 4, 8, 6, SK);
  if (dir === 0) { R(4, 4, 8, 1, HAIR); R(4, 5, 1, 2, HAIR); R(11, 5, 1, 2, HAIR); R(6, 6, 1, 2, EYE); R(9, 6, 1, 2, EYE); R(5, 8, 1, 1, '#f0a58c'); R(10, 8, 1, 1, '#f0a58c'); }
  else if (dir === 3) { R(4, 4, 8, 5, HAIR); }
  else { R(4, 4, 8, 1, HAIR); R(8, 5, 4, 4, HAIR); R(5, 6, 1, 2, EYE); }
  // straw hat
  R(5, 0, 6, 3, HAT); R(5, 2, 6, 1, '#c0392b'); R(2, 3, 12, 1, HAT); R(3, 4, 10, 1, HATD);
}

function building(w, h, o) {
  return sprite(w, h, p => {
    const rh = o.rh, top = Math.max(0, Math.round(rh * 0.45) - 2);
    p.r(2, rh, w - 4, h - rh, o.wall);
    for (let y = rh + 5; y < h - 3; y += 4) p.r(2, y, w - 4, 1, o.wallD);
    p.r(2, rh, 2, h - rh, o.trim); p.r(w - 4, rh, 2, h - rh, o.trim);
    p.r(2, h - 3, w - 4, 3, '#77727c'); p.r(2, h - 3, w - 4, 1, '#96919c');
    for (let i = 0; i < rh + 3; i++) {
      const inset = Math.max(0, Math.round((rh - i) * 0.45) - 2);
      p.r(inset, i, w - inset * 2, 1, i % 4 === 3 ? o.roofD : o.roof);
    }
    p.r(top, 0, w - top * 2, 1, o.roofL);
    p.r(0, rh + 2, w, 1, o.roofD);
    p.r(2, rh + 3, w - 4, 1, o.wallD);
    o.detail(p);
  }, '#33231a');
}
function win(p, x, y) {
  p.r(x, y, 12, 11, '#5a3c1c'); p.r(x + 1, y + 1, 10, 9, '#a6dcf0'); p.r(x + 1, y + 1, 10, 3, '#c9ecf8');
  p.r(x + 5, y + 1, 2, 9, '#5a3c1c'); p.r(x + 1, y + 5, 10, 1, '#5a3c1c'); p.r(x - 1, y + 11, 14, 1, '#c79a5b');
}
const HOUSE_WINDOWS = [[12, 42], [56, 42]];

function cropSprite(k, st) {
  return sprite(16, 16, p => {
    if (st === 0) { p.p(5, 12, '#e8d9a0'); p.p(10, 11, '#e8d9a0'); p.p(8, 13, '#e8d9a0'); p.p(7, 10, '#d4c27f'); return; }
    if (st === 1) { p.r(8, 10, 1, 4, G2); p.r(6, 9, 2, 1, G3); p.r(9, 8, 2, 1, G3); p.p(7, 10, G2); return; }
    if (st === 2) { p.e(8, 10, 3, 3, G1); p.e(8, 9, 2, 2, G2); p.p(7, 8, G3); p.p(9, 9, G3); return; }
    if (st === 3) {
      if (k === 4) { p.r(7, 3, 2, 12, G2); p.r(4, 8, 3, 1, G3); p.r(9, 10, 3, 1, G3); p.r(4, 12, 3, 1, G1); p.r(9, 6, 2, 1, G1); return; }
      p.e(8, 9, 5, 5, G1); p.e(7, 8, 4, 3, G2); p.e(6, 7, 2, 1, G3); return;
    }
    const RED = '#e23b2e';
    switch (k) {
      case 0: p.r(7, 2, 2, 4, G2); p.e(8, 6, 4, 3, G2); p.e(7, 5, 2, 1, G3); p.e(8, 12, 3, 2, '#f4eef7'); p.r(5, 10, 7, 1, '#b565c9'); p.r(6, 11, 5, 1, '#d79ae3'); break;
      case 1: p.r(8, 3, 1, 7, G2); p.r(5, 5, 1, 5, G2); p.r(11, 5, 1, 5, G2); p.r(6, 4, 1, 3, G3); p.r(10, 4, 1, 3, G3); p.r(7, 2, 1, 3, G3);
              p.r(6, 10, 5, 2, '#f08a2c'); p.r(7, 12, 3, 2, '#d9701c'); p.r(7, 10, 2, 1, '#ffb057'); break;
      case 2: p.e(8, 8, 5, 4, G1); p.e(7, 7, 3, 2, G2); p.e(6, 6, 1, 1, G3); p.e(5, 13, 2, 1, '#c9a15a'); p.e(11, 13, 2, 1, '#c9a15a'); p.p(8, 14, '#b08a48'); p.p(5, 12, '#e0bd7a'); break;
      case 3: p.e(8, 8, 5, 6, G1); p.e(7, 7, 3, 3, G2); p.r(4, 6, 2, 2, RED); p.r(10, 4, 2, 2, RED); p.r(9, 10, 2, 2, RED); p.r(5, 11, 2, 2, RED);
              p.p(4, 6, '#ff8a7a'); p.p(10, 4, '#ff8a7a'); p.p(9, 10, '#ff8a7a'); p.p(5, 11, '#ff8a7a'); break;
      case 4: p.r(7, 1, 2, 14, G2); p.r(4, 6, 3, 1, G3); p.r(3, 7, 2, 1, G3); p.r(9, 10, 3, 1, G3); p.r(11, 11, 2, 1, G3); p.r(4, 12, 3, 1, G1);
              p.r(9, 3, 3, 5, '#f6d743'); p.r(9, 3, 1, 5, '#fff0a0'); p.p(10, 2, '#c9a15a'); break;
      case 5: p.e(3, 7, 2, 1, G2); p.r(8, 5, 1, 2, G1); p.r(9, 4, 3, 1, G2); p.e(8, 11, 6, 4, '#f08a2c');
              p.r(5, 8, 1, 7, '#d9701c'); p.r(8, 7, 1, 9, '#d9701c'); p.r(11, 8, 1, 7, '#d9701c'); p.e(6, 9, 1, 1, '#ffb057'); break;
    }
  }, st === 0 ? null : LEAF_OUT, 1);
}

function goodIcon(k) {
  return sprite(16, 16, p => {
    switch (k) {
      case 0: p.r(7, 1, 2, 4, G2); p.r(5, 2, 2, 2, G3); p.r(9, 2, 2, 2, G3); p.e(8, 10, 4, 4, '#f4eef7'); p.r(4, 6, 9, 2, '#b565c9'); p.r(5, 8, 7, 1, '#d79ae3'); p.p(8, 15, '#f4eef7'); break;
      case 1: p.r(7, 1, 2, 3, G2); p.r(5, 2, 2, 2, G3); p.r(9, 2, 2, 2, G3); for (let i = 0; i < 11; i++) { const hw = Math.round(3 - i * 0.28); p.r(8 - hw, 4 + i, hw * 2, 1, i % 4 === 2 ? '#d9701c' : '#f08a2c'); } p.r(7, 5, 1, 4, '#ffb057'); break;
      case 2: p.e(8, 9, 5, 4, '#c9a15a'); p.e(7, 8, 3, 2, '#dcb872'); p.p(5, 10, '#a07c3e'); p.p(10, 8, '#a07c3e'); p.p(9, 11, '#a07c3e'); break;
      case 3: p.e(8, 9, 5, 5, '#e23b2e'); p.e(6, 7, 1, 1, '#ff8a7a'); p.r(6, 3, 5, 1, G2); p.r(8, 2, 1, 3, G1); p.p(5, 4, G2); p.p(11, 4, G2); break;
      case 4: p.e(8, 8, 3, 6, '#f6d743'); p.r(7, 3, 1, 10, '#fff0a0'); p.r(9, 4, 1, 9, '#d9b52a'); p.r(4, 8, 2, 6, G2); p.r(11, 8, 2, 6, G2); p.r(5, 12, 7, 3, G1); break;
      case 5: p.e(8, 10, 6, 5, '#f08a2c'); p.r(5, 6, 1, 9, '#d9701c'); p.r(8, 5, 1, 11, '#d9701c'); p.r(11, 6, 1, 9, '#d9701c'); p.e(5, 8, 1, 1, '#ffb057'); p.r(8, 2, 2, 3, G1); break;
      case 6: p.e(8, 8, 4, 5, '#fff6e0'); p.e(7, 6, 1, 2, '#ffffff'); p.r(6, 12, 5, 1, '#e3d3b0'); break;
      case 7: p.r(5, 5, 6, 10, '#ffffff'); p.r(6, 1, 4, 4, '#e6eef5'); p.r(6, 1, 4, 2, '#4aa0d9'); p.r(5, 8, 6, 3, '#9fd0ee'); p.r(9, 5, 2, 10, '#dfe7ee'); break;
    }
  }, OUT);
}

function buildSprites() {
  const R = rng(1234);
  // --- ground tiles ---
  SP.grass = [0, 1, 2, 3].map(v => sprite(16, 16, p => {
    p.r(0, 0, 16, 16, '#62b243');
    for (let i = 0; i < 16; i++) p.p(R() * 16 | 0, R() * 16 | 0, '#58a43c');
    for (let i = 0; i < 9; i++) p.p(R() * 16 | 0, R() * 16 | 0, '#74c250');
    for (let i = 0; i < 3; i++) { const x = R() * 14 | 0, y = 1 + (R() * 13 | 0); p.r(x, y, 1, 2, '#4d9436'); p.p(x + 1, y, '#74c250'); }
    if (v === 2) { p.p(4, 10, '#f6d743'); p.p(11, 4, '#f29ac0'); }
    if (v === 3) { const x = 3 + (R() * 9 | 0), y = 3 + (R() * 8 | 0); p.p(x, y, '#fff'); p.p(x + 1, y + 1, '#fff'); p.p(x - 1, y + 1, '#fff'); p.p(x, y + 2, '#fff'); p.p(x, y + 1, '#f6d743'); }
  }));
  const soil = (base, dark, light) => sprite(16, 16, p => {
    p.r(0, 0, 16, 16, base);
    for (let y = 2; y < 16; y += 4) { p.r(0, y, 16, 1, dark); for (let i = 0; i < 3; i++) p.p(R() * 16 | 0, y + 1, light); }
    for (let i = 0; i < 6; i++) p.p(R() * 16 | 0, R() * 16 | 0, dark);
  });
  SP.soil = soil('#b67f48', '#98663a', '#c9925a');
  SP.wet = soil('#7d5433', '#684427', '#8d6240');
  SP.path = sprite(16, 16, p => {
    p.r(0, 0, 16, 16, '#8f8a7c');
    [[1, 1, 6, 4], [8, 1, 7, 4], [1, 6, 4, 4], [6, 6, 5, 4], [12, 6, 3, 4], [1, 11, 7, 4], [9, 11, 6, 4]].forEach(s => {
      p.r(s[0], s[1], s[2], s[3], '#bdb8a8'); p.r(s[0], s[1], s[2], 1, '#d3cfc0'); p.p(s[0] + s[2] - 1, s[1] + s[3] - 1, '#a5a091');
    });
  });
  SP.water = [0, 1].map(f => sprite(16, 16, p => {
    p.r(0, 0, 16, 16, '#4aa0d9'); const o = f * 4;
    p.r((2 + o) % 16, 3, 4, 1, '#84c9f0'); p.r((9 + o) % 16, 8, 3, 1, '#84c9f0'); p.r((5 + o) % 16, 12, 4, 1, '#84c9f0');
    p.r((12 + o) % 16, 14, 2, 1, '#3d8cc6'); p.r((7 + o) % 16, 5, 2, 1, '#3d8cc6');
  }));

  // --- nature ---
  SP.tree = [
    sprite(32, 44, p => {
      p.r(13, 28, 6, 14, '#8a5a30'); p.r(13, 28, 2, 14, '#6b4324'); p.r(11, 41, 10, 2, '#8a5a30'); p.p(17, 33, '#6b4324'); p.p(16, 37, '#6b4324');
      p.e(16, 16, 14, 14, G1); p.e(15, 14, 12, 11, G2); p.e(13, 11, 8, 6, G3); p.e(11, 8, 3, 2, '#8bd674');
      [[22, 18], [8, 20], [18, 24], [24, 12], [6, 13], [14, 27], [20, 7]].forEach(q => { p.p(q[0], q[1], G3); p.p(q[0] + 1, q[1] + 1, G1); });
    }, LEAF_OUT),
    sprite(32, 46, p => {
      p.r(14, 36, 4, 9, '#7a4f2a'); p.r(14, 36, 1, 9, '#5f3b1f'); p.r(12, 44, 8, 2, '#7a4f2a');
      const tier = (top, h, half, c, c2) => { for (let i = 0; i < h; i++) { const hw = Math.max(1, Math.round(half * (i + 1) / h)); p.r(16 - hw, top + i, hw * 2, 1, c); if (hw > 2) p.r(16 - hw + 1, top + i, Math.max(1, hw >> 1), 1, c2); } };
      tier(18, 20, 14, '#27694a', '#34855c'); tier(8, 18, 11, '#2c7552', '#3b9466'); tier(0, 14, 8, '#34855c', '#49a877');
    }, '#173626'),
  ];
  SP.rock = sprite(14, 11, p => { p.e(7, 6, 6, 4, '#8f8f9a'); p.e(6, 5, 4, 2, '#a9a9b5'); p.r(3, 3, 3, 1, '#c9c9d4'); p.r(2, 9, 10, 1, '#74747f'); p.p(10, 6, '#74747f'); p.p(9, 7, '#74747f'); }, '#3d3d47');
  SP.weed = sprite(12, 9, p => { p.r(2, 3, 1, 6, G1); p.r(5, 1, 1, 8, G2); p.r(8, 2, 1, 7, G1); p.p(1, 2, G1); p.p(6, 0, G3); p.p(9, 1, G2); p.r(3, 5, 1, 4, G3); p.r(7, 5, 1, 4, G3); p.p(10, 4, G2); p.r(10, 5, 1, 4, G1); }, LEAF_OUT);
  SP.sapling = sprite(8, 11, p => { p.r(3, 5, 2, 6, '#8a5a30'); p.e(4, 3, 3, 3, G2); p.e(3, 2, 1, 1, G3); }, LEAF_OUT);
  SP.flower = ['#f29ac0', '#f6d743', '#b9a2f2'].map(c => sprite(9, 10, p => {
    p.r(3, 4, 1, 6, G2); p.p(2, 7, G3); p.p(4, 6, G3); p.r(2, 0, 3, 3, c); p.p(3, 1, '#fff7c0'); p.r(6, 5, 1, 5, G2); p.r(5, 3, 3, 2, c); p.p(6, 3, '#fff7c0');
  }, LEAF_OUT));

  // --- placeables ---
  SP.fence = [];
  for (let m = 0; m < 16; m++) SP.fence.push(sprite(16, 16, p => {
    const W = '#c79a5b', D = '#96693a', L = '#e0b877';
    if (m & 2) { p.r(8, 5, 8, 2, W); p.r(8, 7, 8, 1, D); p.r(8, 10, 8, 2, W); p.r(8, 12, 8, 1, D); }
    if (m & 8) { p.r(0, 5, 8, 2, W); p.r(0, 7, 8, 1, D); p.r(0, 10, 8, 2, W); p.r(0, 12, 8, 1, D); }
    if (m & 1) { p.r(6, 0, 2, 6, W); p.r(8, 0, 2, 6, D); }
    if (m & 4) { p.r(6, 10, 2, 6, W); p.r(8, 10, 2, 6, D); }
    p.r(5, 2, 6, 13, W); p.r(5, 2, 6, 1, L); p.r(5, 3, 1, 12, L); p.r(9, 3, 2, 12, D);
  }, '#4a3018', 0));
  SP.sprinkler = sprite(10, 9, p => { p.r(3, 5, 4, 4, '#7d8794'); p.r(1, 2, 8, 3, '#aab5c2'); p.r(1, 2, 8, 1, '#cfd8e2'); p.r(4, 0, 2, 2, '#4aa0d9'); p.p(0, 3, '#4aa0d9'); p.p(9, 3, '#4aa0d9'); }, OUT);
  SP.lamp = sprite(8, 24, p => { p.r(3, 7, 2, 15, '#4a4a55'); p.r(2, 22, 4, 2, '#3a3a44'); p.r(1, 1, 6, 6, '#f7d76a'); p.r(2, 2, 4, 4, '#fff3b0'); p.r(1, 0, 6, 1, '#3a3a44'); p.r(1, 6, 6, 1, '#3a3a44'); p.r(3, 3, 2, 2, '#ffffff'); }, OUT);

  // --- buildings ---
  SP.house = building(80, 70, {
    rh: 28, wall: '#ecdcae', wallD: '#d6c18c', trim: '#c79a5b', roof: '#b9553d', roofD: '#963f2d', roofL: '#d47860',
    detail(p) {
      p.r(58, 2, 8, 14, '#a5604d'); p.r(57, 1, 10, 3, '#7d463a'); p.r(58, 7, 8, 1, '#8a4c3c');
      p.r(33, 45, 14, 25, '#5a3c1c'); p.r(35, 47, 10, 23, '#94602f'); p.r(35, 47, 10, 1, '#b07a42'); p.r(39, 47, 1, 23, '#7d4f25'); p.r(42, 58, 2, 2, '#f6d743');
      p.r(31, 68, 18, 2, '#96919c');
      HOUSE_WINDOWS.forEach(w => win(p, w[0], w[1]));
    },
  });
  SP.coop = building(48, 44, {
    rh: 17, wall: '#dba569', wallD: '#c08a52', trim: '#f3e6c4', roof: '#5f8fa3', roofD: '#4a7486', roofL: '#86b5c6',
    detail(p) {
      p.r(18, 28, 12, 16, '#f3e6c4'); p.r(20, 30, 8, 14, '#2b1b12'); p.r(17, 42, 14, 2, '#c79a5b'); p.r(17, 43, 14, 1, '#96693a');
      p.e(38, 30, 3, 3, '#f3e6c4'); p.e(38, 30, 2, 2, '#a6dcf0'); p.e(9, 30, 3, 3, '#f3e6c4'); p.e(9, 30, 2, 2, '#a6dcf0');
    },
  });
  SP.barn = building(64, 58, {
    rh: 24, wall: '#b8453a', wallD: '#9a362e', trim: '#f3e6c4', roof: '#5d5560', roofD: '#48414b', roofL: '#807888',
    detail(p) {
      p.r(20, 34, 24, 24, '#f3e6c4'); p.r(22, 36, 20, 22, '#8f2f28');
      p.line(22, 36, 41, 57, '#f3e6c4'); p.line(41, 36, 22, 57, '#f3e6c4'); p.r(31, 36, 2, 22, '#f3e6c4');
      p.r(27, 19, 10, 9, '#f3e6c4'); p.r(28, 20, 8, 7, '#3a2616');
    },
  });
  SP.bin = sprite(16, 15, p => {
    p.r(0, 5, 16, 10, '#a8713c'); p.r(0, 5, 16, 1, '#7d5229'); p.r(0, 10, 16, 1, '#8a5a2c'); p.r(5, 6, 1, 9, '#8a5a2c'); p.r(10, 6, 1, 9, '#8a5a2c');
    p.r(0, 0, 16, 5, '#c8935a'); p.r(0, 0, 16, 1, '#e3b980'); p.r(7, 3, 2, 4, '#c3ccd6');
  }, OUT);

  // --- characters ---
  SP.player = [0, 1, 2, 3].map(d => [0, 1, 2].map(f => sprite(16, 21, p => drawPlayer(p, d, f), OUT)));
  SP.chicken = [0, 1].map(f => sprite(12, 11, p => {
    p.e(6, 6, 4, 3, '#ffffff'); p.e(3, 3, 2, 2, '#ffffff'); p.r(2, 0, 2, 1, '#d9342b'); p.p(0, 3, '#f2a93b'); p.p(2, 3, '#222');
    p.p(2, 5, '#d9342b'); p.r(10, 3, 1, 3, '#e8e8e8'); p.e(7, 6, 2, 1, '#dedede');
    if (f) { p.p(4, 10, '#f2a93b'); p.p(8, 10, '#f2a93b'); } else { p.p(5, 10, '#f2a93b'); p.p(7, 10, '#f2a93b'); }
  }, OUT));
  SP.cow = [0, 1].map(f => sprite(22, 15, p => {
    p.r(6 + f, 10, 2, 5, '#e2e2e2'); p.r(16 - f, 10, 2, 5, '#e2e2e2'); p.r(6 + f, 14, 2, 1, '#3a2616'); p.r(16 - f, 14, 2, 1, '#3a2616');
    p.e(12, 7, 8, 4, '#ffffff'); p.e(15, 6, 3, 2, '#3b3b3b'); p.e(8, 8, 2, 1, '#3b3b3b'); p.r(12, 11, 3, 1, '#f2a7a7');
    p.r(0, 3, 6, 6, '#ffffff'); p.r(0, 6, 4, 3, '#f2a7a7'); p.p(1, 7, '#b86a6a'); p.p(3, 4, '#222'); p.r(5, 2, 2, 2, '#3b3b3b'); p.p(2, 2, '#d9cfa8'); p.r(20, 5, 1, 5, '#e2e2e2');
  }, OUT));

  // --- crops & icons ---
  SP.crop = CROPS.map((c, k) => [0, 1, 2, 3, 4].map(st => cropSprite(k, st)));
  SP.good = GOODS.map((g, k) => goodIcon(k));
  const handle = p => { p.line(3, 13, 10, 6, '#a8743a'); p.line(4, 13, 11, 6, '#7a4f2a'); };
  SP.tool = [
    sprite(16, 16, p => { handle(p); p.r(9, 2, 5, 2, '#c3ccd6'); p.r(12, 4, 2, 3, '#9aa5b1'); p.p(9, 2, '#eef2f6'); }, OUT),
    sprite(16, 16, p => { p.r(4, 6, 8, 8, '#6f9fc8'); p.r(4, 6, 8, 1, '#a9cdea'); p.r(10, 7, 2, 7, '#5586b0'); p.r(12, 8, 2, 1, '#6f9fc8'); p.r(13, 7, 2, 1, '#6f9fc8'); p.r(14, 5, 1, 2, '#6f9fc8'); p.r(2, 7, 2, 1, '#4f7ea6'); p.r(1, 8, 1, 4, '#4f7ea6'); p.r(2, 12, 2, 1, '#4f7ea6'); }, OUT),
    sprite(16, 16, p => { handle(p); p.line(10, 5, 12, 3, '#7a4f2a'); p.r(6, 2, 6, 5, '#c3ccd6'); p.r(4, 1, 2, 7, '#eef2f6'); p.r(6, 6, 6, 1, '#9aa5b1'); p.r(11, 3, 1, 3, '#9aa5b1'); }, OUT),
    sprite(16, 16, p => { handle(p); p.r(6, 2, 8, 2, '#c3ccd6'); p.r(4, 3, 2, 2, '#9aa5b1'); p.r(13, 4, 2, 3, '#9aa5b1'); p.r(6, 2, 4, 1, '#eef2f6'); }, OUT),
  ];
  SP.seed = CROPS.map(c => sprite(16, 16, p => { p.r(3, 1, 10, 14, '#f4e7c6'); p.r(3, 1, 10, 3, '#d9c08f'); p.r(3, 13, 10, 2, '#e3d2a6'); p.e(8, 9, 3, 3, c.col); p.p(7, 7, '#ffffff'); p.r(7, 4, 2, 2, G2); }, '#5a3c1c'));
  SP.wood = sprite(16, 16, p => { p.r(2, 6, 12, 6, '#9a6a3a'); p.r(2, 6, 12, 1, '#b98550'); p.r(2, 11, 12, 1, '#7a4f2a'); p.e(13, 8, 1, 2, '#deb07a'); p.p(13, 9, '#9a6a3a'); p.p(6, 8, '#7a4f2a'); p.p(9, 9, '#7a4f2a'); }, OUT);
  SP.coin = sprite(16, 16, p => { p.e(8, 8, 5, 5, '#f6c343'); p.e(7, 7, 3, 3, '#ffe58a'); p.r(7, 5, 2, 7, '#c9952a'); }, '#7a5a10');
}

// ---------------------------------------------------------------------
//  State
// ---------------------------------------------------------------------
let S = null;
const idx = (x, y) => y * MW + x;
const inMap = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
const bld = id => S.blds.find(b => b.id === id);

function addBld(type, x, y) {
  const d = BLD[type], b = { id: S.nextId++, type, x, y, prod: 0 };
  S.blds.push(b);
  for (let yy = 0; yy < d.h; yy++) for (let xx = 0; xx < d.w; xx++) S.objs[idx(x + xx, y + yy)] = { t: 'bld', id: b.id };
  return b;
}
function doorPos() { const h = S.blds.find(b => b.type === 'house'); return { x: (h.x + 2) * 16 + 8, y: (h.y + 3) * 16 + 11 }; }

function newGame() {
  const n = MW * MH;
  S = {
    v: 1, day: 1, time: DAY_START, gold: 250, wood: 0, stone: 0, water: CAN_MAX,
    seeds: [8, 0, 0, 0, 0, 0], goods: [0, 0, 0, 0, 0, 0, 0, 0],
    ground: new Array(n).fill(GRASS), wet: new Array(n).fill(0), objs: new Array(n).fill(null),
    blds: [], animals: [], p: { x: 0, y: 0, dir: 0 }, rain: false, sel: 0, nextId: 1,
  };
  // thick forest around the edge
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++)
    if (x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2) S.objs[idx(x, y)] = { t: 'tree', v: (x * 7 + y * 13) % 3 ? 0 : 1, hp: 4, b: 1 };
  const hx = (MW >> 1) - 2, hy = 4;
  addBld('house', hx, hy);
  addBld('bin', hx + 6, hy + 2);
  for (let i = 0; i < 3; i++) S.ground[idx(hx + 2, hy + 3 + i)] = PATH;
  // pond
  const pcx = MW - 12, pcy = MH - 11;
  for (let y = pcy - 5; y <= pcy + 5; y++) for (let x = pcx - 7; x <= pcx + 7; x++) {
    const dx = (x - pcx) / 5.2, dy = (y - pcy) / 3.4;
    if (dx * dx + dy * dy < 1 + Math.sin(x * 1.7 + y) * 0.12) S.ground[idx(x, y)] = WATER;
  }
  // scatter wild stuff, leaving a starter field in front of the house mostly clear
  const inYard = (x, y) => x >= hx - 4 && x <= hx + 9 && y >= hy - 1 && y <= hy + 11;
  const scatter = (count, yard, make) => {
    for (let i = 0, tries = 0; i < count && tries < 5000; tries++) {
      const x = 2 + rand(MW - 4), y = 2 + rand(MH - 4), k = idx(x, y);
      if (S.ground[k] !== GRASS || S.objs[k] || inYard(x, y) !== yard) continue;
      S.objs[k] = make(); i++;
    }
  };
  scatter(55, false, () => ({ t: 'tree', v: rand(3) ? 0 : 1, hp: 4 }));
  scatter(32, false, () => ({ t: 'rock', hp: 3 }));
  scatter(50, false, () => ({ t: 'weed' }));
  scatter(7, true, () => ({ t: 'weed' }));
  scatter(3, true, () => ({ t: 'rock', hp: 3 }));
  const d = doorPos(); S.p.x = d.x; S.p.y = d.y;
}

function saveGame() { try { if (S) localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY); if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || !Array.isArray(d.ground) || d.ground.length !== MW * MH) return false;
    S = d; return true;
  } catch (e) { return false; }
}

// ---------------------------------------------------------------------
//  World rules
// ---------------------------------------------------------------------
function solidAt(tx, ty) {
  if (!inMap(tx, ty)) return true;
  const i = idx(tx, ty);
  if (S.ground[i] === WATER) return true;
  const o = S.objs[i];
  return !!(o && SOLID[o.t]);
}
function boxBlocked(x, y) {
  const f = v => Math.floor(v / 16);
  return solidAt(f(x - 4), f(y - 5)) || solidAt(f(x + 4), f(y - 5)) || solidAt(f(x - 4), f(y - 1)) || solidAt(f(x + 4), f(y - 1));
}
function playerOnTile(tx, ty) {
  const P = S.p, x = tx * 16, y = ty * 16;
  return P.x + 4 >= x && P.x - 4 < x + 16 && P.y - 1 >= y && P.y - 5 < y + 16;
}
const playerTile = () => [Math.floor(S.p.x / 16), Math.floor((S.p.y - 3) / 16)];
const isRipe = o => o.d >= CROPS[o.k].days;
function cropStage(o) {
  const days = CROPS[o.k].days;
  if (o.d >= days) return 4;
  if (o.d === 0) return 0;
  return 1 + Math.min(2, Math.floor((o.d - 1) / (days - 1) * 3));
}

function newDay(passedOut) {
  S.day++; S.time = DAY_START;
  const n = MW * MH;
  for (let i = 0; i < n; i++) {
    const o = S.objs[i]; if (!o) continue;
    if (o.t === 'crop') { if (S.wet[i] && o.d < CROPS[o.k].days) o.d++; }
    else if (o.t === 'sapling') { o.d++; if (o.d >= 4 && !playerOnTile(i % MW, Math.floor(i / MW))) S.objs[i] = { t: 'tree', v: o.v, hp: 4 }; }
  }
  S.rain = S.day > 2 && Math.random() < 0.2;
  for (let i = 0; i < n; i++) S.wet[i] = (S.rain && S.ground[i] === SOIL) ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const o = S.objs[i]; if (!o || o.t !== 'sprinkler') continue;
    const sx = i % MW, sy = Math.floor(i / MW);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if (inMap(sx + dx, sy + dy) && S.ground[idx(sx + dx, sy + dy)] === SOIL) S.wet[idx(sx + dx, sy + dy)] = 1;
  }
  S.animals.forEach(a => { const b = bld(a.home); if (b) b.prod = Math.min(b.prod + 1, BLD[b.type].cap * 3); });
  // the wild creeps back in a little: weeds anywhere, new trees and rocks only near the forest edge
  const free = (x, y) => S.ground[idx(x, y)] === GRASS && !S.objs[idx(x, y)] && !playerOnTile(x, y);
  for (let i = 0; i < 2; i++) { const x = 2 + rand(MW - 4), y = 2 + rand(MH - 4); if (free(x, y)) S.objs[idx(x, y)] = { t: 'weed' }; }
  let trees = 0, rocks = 0;
  for (let i = 0; i < n; i++) { const o = S.objs[i]; if (o) { if ((o.t === 'tree' && !o.b) || o.t === 'sapling') trees++; else if (o.t === 'rock') rocks++; } }
  const edge = make => { const x = 2 + rand(MW - 4), y = 2 + rand(MH - 4); if ((x < 9 || y < 9 || x >= MW - 9 || y >= MH - 9) && free(x, y)) S.objs[idx(x, y)] = make(); };
  if (trees < 40) edge(() => ({ t: 'sapling', d: 0, v: rand(3) ? 0 : 1 }));
  if (rocks < 22) edge(() => ({ t: 'rock', hp: 3 }));

  const d = doorPos(); S.p.x = d.x; S.p.y = d.y; S.p.dir = 0;
  saveGame();
  toast((passedOut ? 'You dozed off on your feet and woke up at home. ' : '') + 'Day ' + S.day + ' — ' + (S.rain ? 'it\'s raining, so your crops are watered.' : 'a bright, sunny morning.'));
  hud();
}

function give(res, cx, cy) {
  const parts = [];
  if (res.wood) { S.wood += res.wood; parts.push('+' + res.wood + ' wood'); }
  if (res.stone) { S.stone += res.stone; parts.push('+' + res.stone + ' stone'); }
  if (parts.length) floatText(cx, cy, parts.join('  '), '#fff');
}

function useAt(tx, ty) {
  if (!inMap(tx, ty)) return;
  const P = S.p, i = idx(tx, ty), o = S.objs[i], g = S.ground[i];
  const pt = playerTile(), dx = tx - pt[0], dy = ty - pt[1];
  if (dx || dy) P.dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
  const cx = tx * 16 + 8, cy = ty * 16 + 8, sel = S.sel;

  if (o && o.t === 'bld') { useBuilding(bld(o.id)); return; }
  if (o && o.t === 'crop' && isRipe(o)) {
    const c = CROPS[o.k];
    S.goods[o.k]++;
    if (c.regrow) o.d = c.days - c.regrow; else S.objs[i] = null;
    floatText(cx, cy - 6, '+1 ' + c.name, '#fff'); burst(cx, cy, G3, 5);
    hud(); return;
  }
  swing = 0.18;
  if (o && o.t === 'weed') { S.objs[i] = null; burst(cx, cy, G2, 6); return; }

  if (sel === 0) {                                   // hoe
    if (!o && g === GRASS) { S.ground[i] = SOIL; S.wet[i] = S.rain ? 1 : 0; burst(cx, cy, '#98663a', 6); }
  } else if (sel === 1) {                            // watering can
    if (g === WATER) { if (S.water < CAN_MAX) { S.water = CAN_MAX; floatText(P.x, P.y - 24, 'Can refilled', '#bfe6ff'); } }
    else if (g === SOIL && !S.wet[i]) {
      if (S.water <= 0) toast('The watering can is empty — refill it at the pond.');
      else { S.wet[i] = 1; S.water--; burst(cx, cy, '#84c9f0', 6); }
    }
  } else if (sel === 2 || sel === 3) {               // axe / pickaxe
    if (o && o.t === 'tree' && sel === 2) {
      if (o.b) { toast('The forest edge is too thick to clear.'); return; }
      o.hp--; shake.i = i; shake.t = 0.25; burst(cx, cy - 6, '#b98550', 4);
      if (o.hp <= 0) { S.objs[i] = null; burst(cx, cy - 20, G2, 14); give({ wood: 5 + rand(3) }, cx, cy - 18); }
    } else if (o && o.t === 'rock' && sel === 3) {
      o.hp--; shake.i = i; shake.t = 0.2; burst(cx, cy, '#a9a9b5', 4);
      if (o.hp <= 0) { S.objs[i] = null; burst(cx, cy, '#8f8f9a', 10); give({ stone: 3 + rand(3) }, cx, cy - 8); }
    } else if (o && o.t === 'tree') toast('Use the axe to chop trees.');
    else if (o && o.t === 'rock') toast('Use the pickaxe to break rocks.');
    else if (o && REFUND[o.t]) { S.objs[i] = null; burst(cx, cy, '#c79a5b', 5); give(REFUND[o.t], cx, cy - 8); }
    else if (sel === 3 && o && o.t === 'crop') { S.objs[i] = null; burst(cx, cy, G2, 6); }
    else if (sel === 3 && !o && g === SOIL) { S.ground[i] = GRASS; S.wet[i] = 0; burst(cx, cy, '#98663a', 4); }
    else if (sel === 3 && !o && g === PATH) { S.ground[i] = GRASS; give({ stone: 1 }, cx, cy - 8); }
  } else {                                           // seeds
    const k = sel - 4, c = CROPS[k];
    if (g === SOIL && !o) {
      if (S.seeds[k] <= 0) toast('No ' + c.name + ' seeds left — buy more at the shop (Q).');
      else { S.seeds[k]--; S.objs[i] = { t: 'crop', k, d: 0 }; burst(cx, cy, '#e8d9a0', 3); }
    } else if (g === GRASS && !o) toast('Till the ground with the hoe before planting.');
  }
  hud();
}

function useBuilding(b) {
  mouse.down = false;
  const d = BLD[b.type], cx = (b.x + d.w / 2) * 16, cy = b.y * 16;
  if (b.type === 'house') {
    openModal('<h2>Call it a day?</h2><p>Sleep until morning. Watered crops grow overnight.</p>' +
      '<div class="actions"><button onclick="act(\'close\')">Not yet</button><button onclick="act(\'sleep\')">Go to bed</button></div>');
  } else if (b.type === 'bin') {
    let total = 0, count = 0;
    S.goods.forEach((n, k) => { total += n * GOODS[k].sell; count += n; });
    if (!count) { toast('Nothing to sell yet. Harvest crops, then come back to the shipping bin.'); return; }
    S.goods = S.goods.map(() => 0); S.gold += total;
    floatText(cx, cy, '+' + total + 'g', '#ffe58a'); burst(cx, cy + 4, '#f6c343', 12);
    toast('Sold ' + count + ' item' + (count > 1 ? 's' : '') + ' for ' + total + 'g.');
    hud();
  } else {
    const kind = b.type === 'coop' ? 0 : 1, good = kind ? MILK : EGG;
    const n = S.animals.filter(a => a.home === b.id).length;
    if (b.prod > 0) {
      S.goods[good] += b.prod;
      floatText(cx, cy, '+' + b.prod + ' ' + GOODS[good].name, '#fff');
      b.prod = 0; hud();
    } else if (!n) toast('This ' + (kind ? 'barn' : 'coop') + ' is empty. Buy ' + (kind ? 'cows' : 'chickens') + ' at the shop (Q).');
    else toast('Nothing to collect yet — check back tomorrow morning. (' + n + '/' + d.cap + ' ' + (kind ? 'cows' : 'chickens') + ')');
  }
}

// --- building / placing ---
let placing = null;
function afford(d) { return S.gold >= (d.gold || 0) && S.wood >= (d.wood || 0) && S.stone >= (d.stone || 0); }
function costText(d) {
  const p = [];
  if (d.wood) p.push(d.wood + ' wood'); if (d.stone) p.push(d.stone + ' stone'); if (d.gold) p.push(d.gold + 'g');
  return p.join(' · ');
}
function canPlace(d, tx, ty) {
  const w = d.w || 1, h = d.h || 1, soft = d.id === 'path' || d.id === 'flower' || d.id === 'sapling';
  for (let yy = ty; yy < ty + h; yy++) for (let xx = tx; xx < tx + w; xx++) {
    if (!inMap(xx, yy)) return false;
    const i = idx(xx, yy), g = S.ground[i];
    if (S.objs[i] || g === WATER) return false;
    if (d.id === 'path') { if (g === PATH) return false; }
    else if (d.id === 'flower' || d.id === 'sapling') { if (g !== GRASS) return false; }
    else if (w > 1 && g === SOIL) return false;
    if (!soft && playerOnTile(xx, yy)) return false;
    if (!soft && S.animals.some(a => Math.floor(a.x / 16) === xx && Math.floor(a.y / 16) === yy)) return false;
  }
  return true;
}
function tryPlace(tx, ty, loud) {
  const d = placing; if (!d) return;
  if (!canPlace(d, tx, ty)) { if (loud) toast('Can\'t place that there.'); return; }
  if (!afford(d)) { if (loud) toast('Not enough materials for a ' + d.name + ' (' + costText(d) + ').'); return; }
  S.gold -= d.gold || 0; S.wood -= d.wood || 0; S.stone -= d.stone || 0;
  const i = idx(tx, ty);
  if (d.id === 'path') { S.ground[i] = PATH; S.wet[i] = 0; }
  else if (d.w) { addBld(d.id, tx, ty); toast(d.name + ' built! Buy animals for it at the shop (Q).'); placing = null; }
  else if (d.id === 'flower') S.objs[i] = { t: 'flower', v: rand(3) };
  else if (d.id === 'sapling') S.objs[i] = { t: 'sapling', d: 0, v: rand(3) ? 0 : 1 };
  else S.objs[i] = { t: d.id };
  burst(tx * 16 + 8, ty * 16 + 8, '#e0b877', 5);
  hud();
}

// --- animals ---
function pickTarget(a) {
  const b = bld(a.home), d = BLD[b.type];
  a.tx = (b.x + d.w / 2) * 16 + (Math.random() - 0.5) * 120;
  a.ty = (b.y + d.h) * 16 + 4 + Math.random() * 64;
}
function buyAnimal(k) {
  const A = ANIMALS[k];
  const home = S.blds.find(b => b.type === A.home && S.animals.filter(a => a.home === b.id).length < BLD[A.home].cap);
  if (!home) { toast('You need a ' + (k ? 'Barn' : 'Chicken Coop') + ' with free space first — see Build (B).'); return; }
  if (S.gold < A.price) return;
  S.gold -= A.price;
  const d = BLD[home.type];
  const a = { k, home: home.id, x: (home.x + d.w / 2) * 16, y: (home.y + d.h) * 16 + 6, tx: 0, ty: 0, wait: 0.5, flip: false, walk: 0 };
  pickTarget(a); S.animals.push(a);
  toast('A new ' + A.name.toLowerCase() + ' has moved in!');
}

// ---------------------------------------------------------------------
//  UI (HTML overlay)
// ---------------------------------------------------------------------
let HOT = [], ICON = {}, modalOpen = false, busy = false, lastToast = '', lastToastAt = 0;
const TIPS = ['Hoe — till grass into soil', 'Watering Can — water tilled soil · refill at the pond', 'Axe — chop trees · pick up fences & lamps', 'Pickaxe — break rocks · dig up soil, paths & crops'];

function buildUI() {
  const u = c => c.toDataURL();
  ICON = {
    coin: u(SP.coin), wood: u(SP.wood), stone: u(SP.rock), chicken: u(SP.chicken[0]), cow: u(SP.cow[0]),
    fence: u(SP.fence[10]), path: u(SP.path), sprinkler: u(SP.sprinkler), lamp: u(SP.lamp), flower: u(SP.flower[0]),
    sapling: u(SP.sapling), coop: u(SP.coop), barn: u(SP.barn), good: SP.good.map(u),
  };
  HOT = ['Hoe', 'Watering Can', 'Axe', 'Pickaxe'].map((name, i) => ({ name, icon: u(SP.tool[i]) }))
    .concat(CROPS.map((c, k) => ({ name: c.name + ' Seeds', icon: u(SP.seed[k]) })));
  const hb = $('hotbar'); hb.innerHTML = '';
  HOT.forEach((h, i) => {
    const d = document.createElement('div');
    d.className = 'slot'; d.title = h.name;
    d.innerHTML = '<img src="' + h.icon + '" alt=""><span class="key">' + ((i + 1) % 10) + '</span><span class="cnt"></span>';
    d.onmousedown = e => { e.preventDefault(); select(i); };
    hb.appendChild(d); h.el = d; h.cnt = d.querySelector('.cnt');
  });
  $('btnShop').onclick = () => act('shop');
  $('btnBuild').onclick = () => act('buildMenu');
  $('btnHelp').onclick = () => act('help');
}
function select(i) { S.sel = i; placing = null; hud(); }
function clock() {
  const h = Math.floor(S.time / 60) % 24, m = Math.floor((S.time % 60) / 10) * 10;
  return ((h + 11) % 12 + 1) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' am' : ' pm');
}
function hud() {
  if (!S || !HOT.length) return;
  $('status').innerHTML = '<div class="big">Day ' + S.day + '</div><div>' + clock() + ' · ' + (S.rain ? 'Rainy' : 'Sunny') + '</div>' +
    '<div class="gold"><img src="' + ICON.coin + '" alt="">' + S.gold + 'g</div>' +
    '<div><img src="' + ICON.wood + '" alt="">' + S.wood + ' &nbsp;<img src="' + ICON.stone + '" alt="">' + S.stone + '</div>';
  HOT.forEach((h, i) => {
    const n = i === 1 ? S.water : i >= 4 ? S.seeds[i - 4] : -1;
    h.el.className = 'slot' + (i === S.sel && !placing ? ' sel' : '') + (n === 0 ? ' empty' : '');
    h.cnt.textContent = n < 0 ? '' : n;
  });
  let st = '<h3>HARVEST · sell at the bin</h3>', any = false;
  S.goods.forEach((n, k) => { if (n) { any = true; st += '<div class="g"><img src="' + ICON.good[k] + '" alt=""><span>' + n + ' ' + GOODS[k].name + '</span><span>' + n * GOODS[k].sell + 'g</span></div>'; } });
  $('storage').innerHTML = any ? st : '<h3>HARVEST</h3><div style="opacity:.6">Nothing yet</div>';
  $('hint').textContent = placing ? 'Placing ' + placing.name + ' (' + costText(placing) + ') — click to place · Esc or right-click to stop'
    : S.sel < 4 ? TIPS[S.sel] : HOT[S.sel].name + ' — plant on tilled soil';
}
function toast(msg) {
  const now = Date.now();
  if (msg === lastToast && now - lastToastAt < 1500) return;
  lastToast = msg; lastToastAt = now;
  const t = $('toasts'), d = document.createElement('div');
  d.className = 'toast panel'; d.textContent = msg; t.appendChild(d);
  while (t.childElementCount > 4) t.removeChild(t.firstChild);
  setTimeout(() => d.remove(), 4200);
}
function floatText(wx, wy, txt, col) {
  const d = document.createElement('div');
  d.className = 'float'; d.textContent = txt; d.style.color = col || '#fff';
  d.style.left = ((wx - camX) * scale) + 'px'; d.style.top = ((wy - camY) * scale) + 'px';
  $('floats').appendChild(d); setTimeout(() => d.remove(), 1100);
}
function openModal(html) { $('modalBox').innerHTML = html; $('modal').classList.remove('hidden'); modalOpen = true; mouse.down = false; for (const k in keys) keys[k] = false; }
function closeModal() { $('modal').classList.add('hidden'); modalOpen = false; }

function row(icon, name, desc, price, btns) {
  return '<div class="row"><img src="' + icon + '" alt=""><div class="info">' + name + '<small>' + desc + '</small></div><div class="price">' + price + '</div>' + btns + '</div>';
}
function shopHTML() {
  const dis = c => S.gold < c ? ' disabled' : '';
  let h = '<h2>General Store</h2><div class="sub">You have ' + S.gold + 'g</div>';
  CROPS.forEach((c, k) => {
    h += row(HOT[4 + k].icon, c.name + ' Seeds', c.days + ' days to grow' + (c.regrow ? ', then again every ' + c.regrow : '') + ' · sells for ' + c.sell + 'g', c.seed + 'g',
      '<button onclick="act(\'seed\',' + k + ',1)"' + dis(c.seed) + '>Buy</button><button onclick="act(\'seed\',' + k + ',5)"' + dis(c.seed * 5) + '>x5</button>');
  });
  ANIMALS.forEach((a, k) => {
    const homes = S.blds.filter(b => b.type === a.home), space = homes.length * BLD[a.home].cap - S.animals.filter(x => x.k === k).length;
    h += row(k ? ICON.cow : ICON.chicken, a.name, a.desc + ' ' + (homes.length ? space + ' free space' + (space === 1 ? '' : 's') + '.' : 'Needs a ' + (k ? 'Barn' : 'Chicken Coop') + '.'), a.price + 'g',
      '<button onclick="act(\'animal\',' + k + ')"' + (space <= 0 || S.gold < a.price ? ' disabled' : '') + '>Buy</button>');
  });
  h += row(ICON.wood, 'Wood x10', 'For when the trees run short.', '60g', '<button onclick="act(\'mat\',0)"' + dis(60) + '>Buy</button>');
  h += row(ICON.stone, 'Stone x10', 'For when the rocks run short.', '60g', '<button onclick="act(\'mat\',1)"' + dis(60) + '>Buy</button>');
  return h + '<div class="actions"><button onclick="act(\'close\')">Close</button></div>';
}
function buildHTML() {
  let h = '<h2>Build</h2><div class="sub">You have ' + S.wood + ' wood · ' + S.stone + ' stone · ' + S.gold + 'g</div>';
  BUILD.forEach((d, k) => { h += row(ICON[d.id], d.name, d.desc, costText(d), '<button onclick="act(\'build\',' + k + ')"' + (afford(d) ? '' : ' disabled') + '>Place</button>'); });
  return h + '<div class="actions"><button onclick="act(\'close\')">Close</button></div>';
}
function helpHTML(first) {
  return '<h2>' + (first ? 'Welcome to Little Acres' : 'How to play') + '</h2>' +
    (first ? '<p>This patch of land is yours. Clear it, plant it, build it up however you like.</p>' : '') +
    '<ul><li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys to walk.</li>' +
    '<li><b>Click</b> a tile next to you to use your tool (hold to keep going). <kbd>Space</kbd> uses it on the tile you face.</li>' +
    '<li><kbd>1</kbd>–<kbd>0</kbd> or the mouse wheel picks a tool or seed packet.</li>' +
    '<li>Farm: <b>hoe</b> the grass, <b>plant</b> seeds, <b>water</b> them every day, then click ripe crops to harvest.</li>' +
    '<li>Click the <b>wooden bin</b> beside your house to sell everything you\'ve harvested.</li>' +
    '<li>Click your <b>house</b> to sleep. Crops only grow overnight, and only if watered.</li>' +
    '<li><kbd>Q</kbd> Shop (seeds, animals) · <kbd>B</kbd> Build (fences, paths, sprinklers, coop, barn) · <kbd>H</kbd> this help.</li>' +
    '<li>Chop trees and break rocks for building materials. Refill the watering can at the pond.</li></ul>' +
    '<p style="opacity:.7">Your farm saves automatically in this browser.</p>' +
    '<div class="actions">' + (first ? '' : '<button onclick="act(\'reset\')">Start a new farm</button>') + '<button onclick="act(\'close\')">' + (first ? 'Start farming' : 'Close') + '</button></div>';
}
function sleep(passedOut) {
  if (busy) return;
  closeModal(); busy = true; placing = null;
  $('fade').classList.add('on');
  setTimeout(() => { newDay(passedOut); $('fade').classList.remove('on'); setTimeout(() => { busy = false; }, 400); }, 700);
}
// Single entry point for every button in the overlay.
function act(what, a, b) {
  if (busy) return;
  switch (what) {
    case 'close': closeModal(); break;
    case 'shop': placing = null; openModal(shopHTML()); break;
    case 'buildMenu': placing = null; openModal(buildHTML()); break;
    case 'help': openModal(helpHTML(false)); break;
    case 'sleep': sleep(false); break;
    case 'seed': { const cost = CROPS[a].seed * b; if (S.gold >= cost) { S.gold -= cost; S.seeds[a] += b; } openModal(shopHTML()); break; }
    case 'animal': buyAnimal(a); openModal(shopHTML()); break;
    case 'mat': if (S.gold >= 60) { S.gold -= 60; if (a) S.stone += 10; else S.wood += 10; } openModal(shopHTML()); break;
    case 'build': placing = BUILD[a]; closeModal(); break;
    case 'reset': if (confirm('Start a brand new farm? Your current farm will be erased.')) { newGame(); saveGame(); closeModal(); toast('A fresh start.'); } break;
  }
  hud();
}

// ---------------------------------------------------------------------
//  Input
// ---------------------------------------------------------------------
const keys = {}, mouse = { sx: -1, sy: -1, down: false, inside: false };
let scale = 3, camX = 0, camY = 0, cv, ctx, lc, lctx;
let animT = 0, walkT = 0, moving = false, swing = 0, useT = 0, lastClock = -1;
const shake = { i: -1, t: 0 }, parts = [];

const mouseTile = () => [Math.floor((camX + mouse.sx / scale) / 16), Math.floor((camY + mouse.sy / scale) / 16)];
function targetTile() {
  const pt = playerTile();
  if (mouse.inside) { const m = mouseTile(); if (Math.abs(m[0] - pt[0]) <= 1 && Math.abs(m[1] - pt[1]) <= 1) return m; }
  const d = DIRS[S.p.dir]; return [pt[0] + d[0], pt[1] + d[1]];
}
function clickAction(first) {
  if (placing) { const m = mouseTile(); tryPlace(m[0], m[1], first); return; }
  if (first) {
    const wx = camX + mouse.sx / scale, wy = camY + mouse.sy / scale, night = S.time >= 1200;
    const a = !night && S.animals.find(q => Math.abs(q.x - wx) < 9 && Math.abs(q.y - 6 - wy) < 9);
    if (a) { floatText(a.x, a.y - 14, '♥', '#ff7a9a'); a.wait = 1.2; return; }
  }
  const t = targetTile(); useAt(t[0], t[1]);
}
function setupInput() {
  window.addEventListener('keydown', e => {
    if (busy) return;
    if (modalOpen) { if (e.code === 'Escape' || e.code === 'KeyQ' || e.code === 'KeyB' || e.code === 'KeyH') { closeModal(); hud(); } return; }
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code.startsWith('Digit')) select((+e.code.slice(5) + 9) % 10);
    else if (e.code === 'KeyQ') act('shop');
    else if (e.code === 'KeyB') act('buildMenu');
    else if (e.code === 'KeyH') act('help');
    else if (e.code === 'Escape') { placing = null; hud(); }
    else if ((e.code === 'Space' || e.code === 'KeyE') && !placing) { const pt = playerTile(), d = DIRS[S.p.dir]; useAt(pt[0] + d[0], pt[1] + d[1]); }
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; });
  cv.addEventListener('mousemove', e => {
    mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.inside = true;
    if (placing && mouse.down && !modalOpen && !busy) clickAction(false);
  });
  cv.addEventListener('mouseleave', () => { mouse.inside = false; mouse.down = false; });
  cv.addEventListener('mousedown', e => {
    if (modalOpen || busy) return;
    mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.inside = true;
    if (e.button === 2) { placing = null; hud(); return; }
    if (e.button !== 0) return;
    mouse.down = true; useT = 0.3; clickAction(true);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('wheel', e => { if (!modalOpen && !busy) select((S.sel + (e.deltaY > 0 ? 1 : 9)) % 10); }, { passive: true });
  $('modal').addEventListener('mousedown', e => { if (e.target === $('modal') && !busy) { closeModal(); hud(); } });
  window.addEventListener('resize', resize);
  window.addEventListener('beforeunload', saveGame);
  setInterval(saveGame, 30000);
}
function resize() {
  scale = clamp(Math.round(window.innerHeight / 270), 2, 6);
  cv.width = Math.ceil(window.innerWidth / scale); cv.height = Math.ceil(window.innerHeight / scale);
  cv.style.width = cv.width * scale + 'px'; cv.style.height = cv.height * scale + 'px';
  lc.width = cv.width; lc.height = cv.height;
  ctx.imageSmoothingEnabled = false;
}

// ---------------------------------------------------------------------
//  Update
// ---------------------------------------------------------------------
function burst(x, y, col, n) {
  for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 50, life: 0.3 + Math.random() * 0.3, col });
}
function update(dt) {
  const P = S.p;
  let vx = 0, vy = 0;
  if (keys.ArrowLeft || keys.KeyA) vx--;
  if (keys.ArrowRight || keys.KeyD) vx++;
  if (keys.ArrowUp || keys.KeyW) vy--;
  if (keys.ArrowDown || keys.KeyS) vy++;
  moving = !!(vx || vy);
  if (moving) {
    P.dir = vx ? (vx < 0 ? 1 : 2) : (vy < 0 ? 3 : 0);
    if (vx && vy) { vx *= 0.7071; vy *= 0.7071; }
    const sp = 84 * dt, stuck = boxBlocked(P.x, P.y);
    if (stuck || !boxBlocked(P.x + vx * sp, P.y)) P.x += vx * sp;
    if (stuck || !boxBlocked(P.x, P.y + vy * sp)) P.y += vy * sp;
    P.x = clamp(P.x, 6, MW * 16 - 6); P.y = clamp(P.y, 8, MH * 16 - 2);
    walkT += dt;
  }
  S.time += dt * MIN_PER_SEC;
  if (S.time >= DAY_END) { sleep(true); return; }
  const c = Math.floor(S.time / 10); if (c !== lastClock) { lastClock = c; hud(); }

  if (mouse.down) { useT -= dt; if (useT <= 0) { useT = 0.22; clickAction(false); } }
  if (swing > 0) swing -= dt;
  if (shake.t > 0) shake.t -= dt;

  if (S.time < 1200) for (const a of S.animals) {
    if (a.wait > 0) { a.wait -= dt; continue; }
    const dx = a.tx - a.x, dy = a.ty - a.y, dist = Math.hypot(dx, dy), sp = ANIMALS[a.k].speed * dt;
    if (dist < 1.5) { a.wait = 1 + Math.random() * 4; pickTarget(a); continue; }
    const nx = a.x + dx / dist * sp, ny = a.y + dy / dist * sp;
    if (solidAt(Math.floor(nx / 16), Math.floor(ny / 16)) && !solidAt(Math.floor(a.x / 16), Math.floor(a.y / 16))) { pickTarget(a); a.wait = 0.4; continue; }
    a.x = nx; a.y = ny; a.flip = dx > 0; a.walk += dt;
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.vy += 220 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
}

// ---------------------------------------------------------------------
//  Render
// ---------------------------------------------------------------------
const GRASS_PICK = [0, 0, 1, 1, 0, 1, 2, 0, 1, 0, 3];
function darkness() {
  let a = S.time > 1020 ? Math.min(1, (S.time - 1020) / 180) * 0.62 : 0;
  if (S.rain) a = Math.max(a, 0.2);
  return a;
}
function shadow(x, y, w) {
  ctx.fillStyle = 'rgba(20,40,20,.28)';
  const h = w >> 1;
  ctx.fillRect(x - h, y - 1, w, 2); ctx.fillRect(x - h + 1, y - 2, w - 2, 4);
}
function drawBld(b, dark) {
  const d = BLD[b.type], s = SP[b.type];
  const x = b.x * 16 + ((d.w * 16 - s.width) >> 1), y = (b.y + d.h) * 16 - s.height + 1;
  ctx.drawImage(s, x, y);
  if (b.type === 'house' && dark > 0.25) {
    ctx.fillStyle = '#ffe27a';
    HOUSE_WINDOWS.forEach(w => { ctx.fillRect(x + w[0] + 2, y + w[1] + 2, 4, 4); ctx.fillRect(x + w[0] + 8, y + w[1] + 2, 4, 4); ctx.fillRect(x + w[0] + 2, y + w[1] + 7, 4, 4); ctx.fillRect(x + w[0] + 8, y + w[1] + 7, 4, 4); });
  }
  if (b.prod > 0 && (animT * 2 | 0) % 2 === 0) {       // "something to collect" marker
    const g = SP.good[b.type === 'coop' ? EGG : MILK];
    ctx.drawImage(g, b.x * 16 + d.w * 8 - 9, y - 16);
  }
}
function drawObj(o, tx, ty, i) {
  const bx = tx * 16, base = ty * 16 + 16;
  let s, ox = 0;
  if (shake.i === i && shake.t > 0) ox = Math.round(Math.sin(shake.t * 70) * 1.5);
  switch (o.t) {
    case 'tree': s = SP.tree[o.v]; shadow(bx + 8, base - 2, 18); ctx.drawImage(s, bx + 8 - (s.width >> 1) + ox, base - s.height); break;
    case 'rock': s = SP.rock; ctx.drawImage(s, bx + ox, base - s.height - 1); break;
    case 'weed': ctx.drawImage(SP.weed, bx + 1, base - 13); break;
    case 'sapling': ctx.drawImage(SP.sapling, bx + 3, base - 15); break;
    case 'flower': ctx.drawImage(SP.flower[o.v || 0], bx + 3, base - 14); break;
    case 'crop': ctx.drawImage(SP.crop[o.k][cropStage(o)], bx - 1, base - 20); break;
    case 'sprinkler': ctx.drawImage(SP.sprinkler, bx + 2, base - 14); break;
    case 'lamp': ctx.drawImage(SP.lamp, bx + 3, base - 27); break;
    case 'fence': {
      const f = (x, y) => inMap(x, y) && S.objs[idx(x, y)] && S.objs[idx(x, y)].t === 'fence';
      const m = (f(tx, ty - 1) ? 1 : 0) | (f(tx + 1, ty) ? 2 : 0) | (f(tx, ty + 1) ? 4 : 0) | (f(tx - 1, ty) ? 8 : 0);
      ctx.drawImage(SP.fence[i < 0 ? 10 : m], bx, base - 18); break;
    }
  }
}
const drawList = [], lights = [];
function render() {
  const vw = cv.width, vh = cv.height, P = S.p, dark = darkness();
  const camAxis = (v, max) => max < 0 ? max / 2 : clamp(v, 0, max);
  camX = Math.round(camAxis(P.x - vw / 2, MW * 16 - vw));
  camY = Math.round(camAxis(P.y - 12 - vh / 2, MH * 16 - vh));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1d3320'; ctx.fillRect(0, 0, vw, vh);
  ctx.translate(-camX, -camY);

  const x0 = Math.max(0, Math.floor(camX / 16)), x1 = Math.min(MW - 1, Math.floor((camX + vw) / 16));
  const y0 = Math.max(0, Math.floor(camY / 16)), y1 = Math.min(MH - 1, Math.floor((camY + vh) / 16));
  const wf = (animT * 1.6 | 0) % 2;
  const gAt = (x, y) => inMap(x, y) ? S.ground[idx(x, y)] : GRASS;

  // ground
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const i = idx(tx, ty), g = S.ground[i], x = tx * 16, y = ty * 16;
    if (g === GRASS) ctx.drawImage(SP.grass[GRASS_PICK[(((tx * 374761393 + ty * 668265263) ^ (tx * ty * 31)) >>> 0) % 11]], x, y);
    else if (g === PATH) ctx.drawImage(SP.path, x, y);
    else if (g === WATER) {
      ctx.drawImage(SP.water[(wf + tx + ty) % 2], x, y);
      if (gAt(tx, ty - 1) !== WATER) { ctx.fillStyle = '#7a5c36'; ctx.fillRect(x, y, 16, 3); ctx.fillStyle = '#2f6f9f'; ctx.fillRect(x, y + 3, 16, 1); }
      ctx.fillStyle = '#2f6f9f';
      if (gAt(tx, ty + 1) !== WATER) ctx.fillRect(x, y + 15, 16, 1);
      if (gAt(tx - 1, ty) !== WATER) ctx.fillRect(x, y, 1, 16);
      if (gAt(tx + 1, ty) !== WATER) ctx.fillRect(x + 15, y, 1, 16);
    } else {
      ctx.drawImage(S.wet[i] ? SP.wet : SP.soil, x, y);
      ctx.fillStyle = 'rgba(58,34,14,.5)';
      if (gAt(tx, ty - 1) !== SOIL) ctx.fillRect(x, y, 16, 1);
      if (gAt(tx, ty + 1) !== SOIL) ctx.fillRect(x, y + 15, 16, 1);
      if (gAt(tx - 1, ty) !== SOIL) ctx.fillRect(x, y, 1, 16);
      if (gAt(tx + 1, ty) !== SOIL) ctx.fillRect(x + 15, y, 1, 16);
    }
  }

  // target highlight (under objects so it reads as "on the ground")
  if (!modalOpen && !placing) {
    const t = targetTile();
    if (inMap(t[0], t[1])) {
      const x = t[0] * 16, y = t[1] * 16;
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      [[0, 0], [11, 0], [0, 15], [11, 15]].forEach(q => ctx.fillRect(x + q[0], y + q[1], 5, 1));
      [[0, 0], [15, 0], [0, 11], [15, 11]].forEach(q => ctx.fillRect(x + q[0], y + q[1], 1, 5));
    }
  }

  // everything that stands up, sorted back-to-front
  drawList.length = 0; lights.length = 0;
  for (let ty = Math.max(0, y0 - 1); ty <= Math.min(MH - 1, y1 + 3); ty++)
    for (let tx = Math.max(0, x0 - 2); tx <= Math.min(MW - 1, x1 + 2); tx++) {
      const i = idx(tx, ty), o = S.objs[i];
      if (!o || o.t === 'bld') continue;
      if (o.t === 'lamp') lights.push(tx * 16 + 8, ty * 16 - 6, 52);
      drawList.push({ y: ty * 16 + (o.t === 'crop' || o.t === 'weed' || o.t === 'flower' ? 9 : 15), f: () => drawObj(o, tx, ty, i) });
    }
  for (const b of S.blds) {
    const d = BLD[b.type];
    drawList.push({ y: (b.y + d.h) * 16 - 1, f: () => drawBld(b, dark) });
    if (b.type === 'house') lights.push((b.x + 1) * 16 + 4, (b.y + 2) * 16, 34, (b.x + 4) * 16, (b.y + 2) * 16, 34);
  }
  if (S.time < 1200) for (const a of S.animals) drawList.push({
    y: a.y, f: () => {
      const s = (a.k ? SP.cow : SP.chicken)[a.wait > 0 ? 0 : (a.walk * 6 | 0) % 2], x = Math.round(a.x), y = Math.round(a.y);
      shadow(x, y, a.k ? 18 : 8);
      if (a.flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(s, -(s.width >> 1), y - s.height + 1); ctx.restore(); }
      else ctx.drawImage(s, x - (s.width >> 1), y - s.height + 1);
    },
  });
  drawList.push({
    y: P.y, f: () => {
      const x = Math.round(P.x), y = Math.round(P.y);
      shadow(x, y, 12);
      ctx.drawImage(SP.player[P.dir][moving ? 1 + ((walkT * 8 | 0) % 2) : 0], x - 9, y - 22);
      if (swing > 0) {
        const d = DIRS[P.dir], icon = S.sel < 4 ? SP.tool[S.sel] : SP.seed[S.sel - 4], k = Math.sin((0.18 - swing) / 0.18 * Math.PI);
        ctx.drawImage(icon, x - 9 + d[0] * (7 + k * 4), y - 20 + d[1] * (5 + k * 4) - (d[1] ? 0 : k * 3));
      }
    },
  });
  drawList.sort((a, b) => a.y - b.y);
  for (const d of drawList) d.f();

  // placement ghost
  if (placing && mouse.inside && !modalOpen) {
    const m = mouseTile(), d = placing, w = d.w || 1, h = d.h || 1, ok = canPlace(d, m[0], m[1]) && afford(d);
    ctx.fillStyle = ok ? 'rgba(120,255,140,.4)' : 'rgba(255,80,70,.45)';
    ctx.fillRect(m[0] * 16, m[1] * 16, w * 16, h * 16);
    ctx.globalAlpha = 0.7;
    if (d.id === 'path') ctx.drawImage(SP.path, m[0] * 16, m[1] * 16);
    else if (d.w) drawBld({ type: d.id, x: m[0], y: m[1], prod: 0 }, 0);
    else drawObj({ t: d.id, v: 0, d: 0 }, m[0], m[1], -1);
    ctx.globalAlpha = 1;
  }

  for (const p of parts) { ctx.fillStyle = p.col; ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }

  // weather + night
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (S.rain) {
    ctx.fillStyle = 'rgba(205,225,255,.55)';
    for (let i = 0; i < 90; i++) {
      const x = ((i * 97 + animT * 70 - camX) % (vw + 20) + vw + 20) % (vw + 20) - 10;
      const y = ((i * 53 + i * i * 7 + animT * 330 - camY) % (vh + 20) + vh + 20) % (vh + 20) - 10;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 4);
    }
  }
  if (dark > 0.01) {
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, vw, vh);
    lctx.fillStyle = S.time > 1020 ? 'rgba(14,18,60,' + dark + ')' : 'rgba(40,50,80,' + dark + ')';
    lctx.fillRect(0, 0, vw, vh);
    if (S.time > 1020) {
      lctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < lights.length; i += 3) {
        const x = lights[i] - camX, y = lights[i + 1] - camY, r = lights[i + 2];
        const g = lctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(0,0,0,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g; lctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.drawImage(lc, 0, 0);
  }
}

// ---------------------------------------------------------------------
//  Boot
// ---------------------------------------------------------------------
let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0); lastTs = ts;
  animT += dt;
  if (!modalOpen && !busy) update(dt);
  render();
  requestAnimationFrame(frame);
}
function init() {
  cv = $('game'); ctx = cv.getContext('2d');
  lc = mkCanvas(1, 1); lctx = lc.getContext('2d');
  buildSprites();
  buildUI();
  const fresh = !loadGame();
  if (fresh) newGame();
  setupInput(); resize(); hud();
  if (fresh) openModal(helpHTML(true));
  requestAnimationFrame(frame);
}
init();
