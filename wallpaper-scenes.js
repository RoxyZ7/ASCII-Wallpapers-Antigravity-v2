/* Character-field scenes. Every cell of one fixed glyph grid samples a procedural scene, so shading, depth and
   motion all come from characters and tiles, as in the reference video. Wrapped so nothing leaks into preload scope. */
const drawAsciiScene = (() => {
  'use strict';
  // 0..11 is a density ramp; 12+ are special glyphs scenes pick directly.
  const SPECIAL = 'v^~o|/\\@\',zZ';
  const GLYPHS = {
    ascii: ' .:-=+*tx%S#' + SPECIAL,
    braille: ' ⠁⠃⠇⠏⠟⠿⡿⣿▊▉█' + SPECIAL,
    blocks: ' ·∙░▒▓█▀▄▌▐█' + SPECIAL,
    katakana: ' ｡･ｰ+=*ﾅﾓﾐｼ#' + SPECIAL
  };
  const CH = GLYPHS.ascii, SCALES = { fine: 11, normal: 14, chunky: 18 };
  const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y) => noise(x, y) * .57 + noise(x * 2.03 + 17.1, y * 2.03 + 9.7) * .29 + noise(x * 4.07 + 3.3, y * 4.07 + 41.9) * .14;
  const tri = x => 1 - Math.abs(2 * (x - Math.floor(x)) - 1);
  const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const sm = (a, b, v) => { v = sat((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const wrap = (v, m) => ((v % m) + m) % m;
  const grad = (g, w, h, stops) => { const s = g.createLinearGradient(0, 0, 0, h); stops.forEach(([p, c]) => s.addColorStop(p, c)); g.fillStyle = s; g.fillRect(0, 0, w, h); };
  const glow = (g, x, y, r, color) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, color); s.addColorStop(1, color.slice(0, 7) + '00'); g.fillStyle = s; g.fillRect(0, 0, g.canvas.width, g.canvas.height); };

  // Layouts: x values are fractions of the scene width; y and sizes are fractions of its height.
  const KOI = [[.83, .3, .1, .09, .11, 0, .3, 0], [.86, .72, .08, .07, -.09, 2, .24, 1], [.13, .5, .06, .16, .08, 4, .27, 2]];
  const KOIP = [[1, 3], [2, 1], [4, 2]];
  const LILY = [[.05, .16, .1, 1, 0], [.95, .1, .085, 4, 1], [.93, .9, .11, 2, 0], [.08, .87, .09, 5, 1], [.035, .52, .06, .5, 0], [.97, .52, .055, 3, 0]];
  const JELLY = [[.12, .25, .3, 0], [.87, .6, .26, 2], [.2, 1.05, .2, 1], [.8, 1.3, .18, 0]];
  const BOATS = [[.08, .2, .24, .008, -.5], [.88, .16, .2, .006, .4], [.82, .64, .23, .007, -.3], [.1, .7, .26, .009, .55], [.45, .4, .14, .005, .15]];
  const FTREES = [[.02, -.05, .24], [.98, 0, .22], [.13, .2, .15], [.88, .28, .13]];
  const PINES = [[.06, .95, .5], [.33, .97, .26], [-.07, .94, .56], [-.22, .98, .36], [-.01, .9, .28]];
  // Dune layers near→far: base y, crest height, frequency, phase, silhouette colour. Crests are sharp with a short slip face.
  const DUNES = [[.94, .13, .42, .3, '#7a3a34', '#c46a40'], [.8, .11, .62, .75, '#5e2e3e', '#9a4c44'], [.69, .09, .95, .1, '#442240', '#743448']];
  let DP = 0;
  function duneY(x, L) {
    const D = DUNES[L], q = x * D[2] + D[3], p = q - Math.floor(q); DP = p;
    return D[0] - D[1] * (p < .72 ? Math.pow(p / .72, 1.6) : Math.pow((1 - p) / .28, .9)) - .012 * noise(x * 4 + L * 5, L);
  }
  // Height of the sunlit slip face below the crest: a crescent that thins out at both ends.
  const slip = (p, L) => { const q = (p - .72) / .28; return q > 0 ? DUNES[L][1] * 2.2 * Math.sqrt(q) * (1 - q) : 0; };
  const meadowY = (x, L) => L ? .76 - .06 * Math.sin(x * 2.6 + 1) - .03 * noise(x * 3, 7) : .88 - .06 * Math.sin(x * 1.6 - .4) - .02 * noise(x * 4, 3);
  // Bamboo stalks, near first: x (negative = from the right edge), depth, half-width.
  const STALKS = [[.05, 1, .022], [-.06, 1, .024], [.2, .85, .018], [-.21, .9, .019], [.12, .62, .014], [-.13, .7, .016], [.3, .42, .01], [-.31, .45, .011], [.4, .28, .008], [-.42, .3, .008]];
  const MAPLES = [[.14, .5, .26], [-.13, .46, .29], [.36, .66, .1]];
  // Mountain ranges far→near: base y, height, frequency, phase, colour.
  const ALPS = [[.62, .2, 2.1, .3, '#e3d6ee'], [.7, .22, 1.5, .8, '#cdbfe4'], [.8, .2, 1.1, .1, '#b3a5d6'], [.9, .14, .8, .55, '#9a8dc8']];
  const alpY = (x, L) => { const D = ALPS[L]; return D[0] - D[1] * (Math.pow(tri(x * D[2] + D[3]), 1.8) * .75 + .25 * tri(x * D[2] * 2.7 + D[3] * 3)) - .015 * fbm(x * 9, L); };
  const retroY = (x, A) => .6 - (.05 + .13 * tri(x * 2.3 + .2) ** 2 + .02 * noise(x * 8, 4)) * sm(A * .12, A * .38, Math.abs(x - A / 2));
  const AUR = [[-.05, .62, .4, 1], [.42, .66, .32, .95], [.2, .6, .22, .7]];
  const CLOUDS = [[.04, .16, .15, .02], [.3, .1, .09, .03], [.62, .2, .1, .025], [.9, .14, .17, .018], [.16, .45, .12, .022], [.82, .48, .13, .02], [.47, .36, .07, .035], [.06, .78, .13, .02], [.93, .82, .15, .017], [.62, .7, .08, .03]];
  const BUMPS = [[-.55, -.18, .34], [-.15, -.4, .44], [.3, -.32, .38], [.66, -.14, .26]];
  // A flat-bottomed cloud: a base lozenge plus four bumps whose sizes vary per cloud.
  function cumulus(u, v, k) {
    if (v > 0) return false;
    if ((u / 1) ** 2 + (v / .3) ** 2 < 1) return true;
    for (let b = 0; b < 4; b++) { const B = BUMPS[b], r = B[2] * (.8 + .4 * hash(k, b)), du = u - B[0], dv = v - B[1] * (.85 + .3 * hash(b, k)); if (du * du + dv * dv < r * r) return true; }
    return false;
  }
  const NEON_SC = [0, 1, 2, 5];
  const bhDisk = (dx, dy, rd, t, o, back) => { if (rd < .09 || rd > .34) return false; const a = Math.atan2(dy * 3.4, dx), I = (noise(a * 3 - t * .5 / rd, rd * 24) * .6 + .4) * (1 - (rd - .09) / .25) * (1.1 - .5 * dx / rd); if (I < .12) return false; o.v = Math.min(1, I * (back ? .7 : 1.2)); o.c = I > .75 ? 0 : I > .5 ? 1 : I > .3 ? 2 : 3; if (I > .85 && !back) o.t = 1; return true; };
  const radarWave = (x, q) => .5 + .13 * Math.sin(x * 16 - q * 3) * Math.sin(x * 2.4 + q * .7);
  const SATURN_MOONS = [[.48, .06, 0, .016], [.6, .04, 2, .012], [.72, .025, 4, .02]];
  const REEF_CORALS = [[.06, .3, .07, 1], [.18, .18, .06, 2], [.3, .12, .05, 3], [-.07, .34, .08, 3], [-.2, .2, .06, 1], [-.32, .14, .05, 2]];
  const OASIS_PALMS = [[.06, .84, .34, .25, 0], [.3, .83, .26, -.3, 1], [.18, .8, .2, .15, 2]];
  const WINDMILL_TOWERS = [[.17, .74, .28, .5], [-.15, .72, .22, -.4], [-.34, .7, .12, .6]];
  const TULIP_BANDS = [4, 7, 5, 8, 6, 7];
  const ISLAND_PALMS_L = [[-.06, .3, .25, 0], [.06, .22, -.3, 1]];
  const ISLAND_PALMS_R = [[0, .22, -.2, 2]];
  const ZEN_STONES = [[.16, .32, .1], [.32, .74, .07], [-.17, .52, .12], [-.33, .2, .06], [.07, .86, .05]];
  // Per-frame particle positions, filled by each scene's pre() so cells only compare numbers.
  const PX = new Float64Array(64), PY = new Float64Array(64), PZ = new Float64Array(64);

  function turtle(x, y, cx, cy, ang, s, t, seed, o) {
    const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy > s * s * .75) return false;
    const ca = Math.cos(ang), sa = Math.sin(ang), u = (dx * ca + dy * sa) / s, v = (-dx * sa + dy * ca) / s;
    const e = (u / .55) ** 2 + (v / .42) ** 2;
    if (e < 1) { o.t = 1; o.c = e > .72 ? 2 : Math.sin(u * 13) + Math.sin(v * 13 + u * 6) > .9 ? 2 : e < .25 && u > -.1 ? 8 : 1; return true; }
    if (((u - .68) / .17) ** 2 + (v / .12) ** 2 < 1) { o.t = 1; o.c = 3; return true; }
    const flap = Math.sin(t * 1.5 + seed) * .45;
    for (let k = -1; k <= 1; k += 2) for (let f = 0; f < 2; f++) {
      const pu = f ? -.38 : .22, pv = k * (f ? .28 : .34), th = k * (f ? 2.6 + flap * .3 : 2.1 + flap), len = f ? .24 : .5, wd = f ? .08 : .12;
      const a = (u - pu) * Math.cos(th) + (v - pv) * Math.sin(th), p = -(u - pu) * Math.sin(th) + (v - pv) * Math.cos(th);
      if (a > 0 && a < len && Math.abs(p) < wd * (1 - a / len * .8)) { o.t = 1; o.c = 3; return true; }
    }
    return false;
  }
  const branchY = (b, span, right) => .02 + (right ? .3 : .22) * Math.pow(Math.max(0, b) / span, 1.5);
  const buildBranchFlowers = right => {
    const span = right ? .85 : .55, out = [];
    for (let k = 0; k < 26; k++) {
      const bs = span * (.04 + .037 * k); if (bs > span) break;
      const seed = k + (right ? 0 : 40), r = .026 + .016 * hash(seed, 9);
      out.push([bs + (hash(seed, 8) - .5) * .05, branchY(bs, span, right) + (hash(seed, 7) - .5) * .11, r, seed, k]);
    }
    return out;
  };
  const BRANCH_FLOWERS_R = buildBranchFlowers(true), BRANCH_FLOWERS_L = buildBranchFlowers(false);
  function branch(x, y, t, A, o, right) {
    const s = right ? A - x : x, span = right ? .85 : .55; if (s < -.04 || s > span + .06 || y > (right ? .44 : .36)) return false;
    const sway = .006 * Math.sin(t * .6 + s * 3), flowers = right ? BRANCH_FLOWERS_R : BRANCH_FLOWERS_L;
    // Individual five-petal flowers clustered along the branch, each with a deep pink centre.
    for (let k = 0; k < flowers.length; k++) {
      const fl = flowers[k], r = fl[2], ds = s - fl[0], dy = y - fl[1] - sway;
      if (ds > r || ds < -r || dy > r || dy < -r) continue;
      const d = Math.hypot(ds, dy);
      if (d > r) continue;
      const a = Math.atan2(dy, ds) + fl[3] + Math.sin(t * .4 + fl[4]) * .2, petal = r * (.62 + .38 * Math.abs(Math.cos(a * 2.5)));
      if (d < petal) { o.t = 1; o.c = d < r * .24 ? 2 : d > petal * .75 ? 1 : 0; return true; }
    }
    if (s >= 0 && s <= span && Math.abs(y - branchY(s, span, right) - sway) < .02 * (1 - s / span) + .005) { o.t = 1; o.c = 3; return true; }
    // A twig off the main branch
    if (s > span * .3 && s < span * .62) { const q = (s - span * .3) / (span * .32); if (Math.abs(y - branchY(span * .3, span, right) - q * .12 - sway) < .008 + .006 * (1 - q)) { o.t = 1; o.c = 3; return true; } }
    return false;
  }

  // Starry Catnap: the near hill the cat sleeps on, and the curled cat in units of its own size (v grows downward).
  let NAPN = 0; const NAPF = new Float64Array(64), NAPC = new Float64Array(64);
  const napF = (x, A) => .8 + .03 * Math.sin(x * 3.1 + 2) + .018 * noise(x * 6, 3);
  const napY = (x, A) => .845 + .018 * Math.sin(x * 2.6 + 1) + .05 * ((x - A + .36) / .8) ** 2;
  function napCat(u, v, t, o, i, j) {
    if (u < -1.35 || u > 1.3 || v < -.75 || v > .8) return false;
    const yb = (v - .58) / (1 + .04 * Math.sin(t * 1.15)) + .58; // the back rises and falls from the ground up
    const hx = u + .78, hy = v - .22 - .012 * Math.sin(t * 1.15), hd = Math.hypot(hx, hy * 1.08);
    if (hy < -.14) for (const e of [-.26, .2]) {
      const twitch = e > 0 && o.e ? o.e * .045 * Math.sin(t * 7) : 0;
      const w = .19 * (hy + .63) / .49, dx = Math.abs(hx - e - twitch);
      if (hy > -.63 && dx < w) { o.t = 1; o.c = dx < w * .42 && hy > -.5 ? 7 : 4; return true; }
    }
    if (hd < .4) {
      o.t = 1; o.c = 4;
      if (Math.abs(hy + .03) < .055 && (Math.abs(hx + .2) < .075 || Math.abs(hx - .2) < .075)) { o.c = 8; o.g = 3; }
      else if (Math.abs(hx) < .07 && Math.abs(hy - .11) < .05) o.c = 7;
      else if (hy > .08) o.c = 6;
      else if (hy < -.2 && Math.abs(Math.sin(hx * 14)) > .75) o.c = 5;
      return true;
    }
    if (hd < .47) { o.t = 1; o.c = 8; return true; }
    const tv = .47 + .09 * Math.sin(u * 1.5 + .4 + (o.e || 0) * Math.sin(t * 3.2) * .7), td = Math.abs(v - tv);
    if (u > -.42 && u < 1.08 && td < .13) { o.t = 1; o.c = u < -.2 ? 6 : Math.sin(u * 9) > .35 ? 5 : 4; return true; }
    if (u > -.42 && u < 1.08 && td < .2 && v < tv) { o.t = 1; o.c = 8; return true; }
    const q = (u - .1) ** 2 + (yb / .6) ** 2;
    if (q < 1) { o.t = 1; o.c = Math.sin(u * 7 + yb * 2.4) > .42 ? 5 : q > .78 && yb > .2 ? 5 : 4; return true; }
    return false;
  }

  // A palm: curved trunk rising from (cx, base) plus six drooping fronds. 0 = miss, 1 = trunk, 2/3 = frond shade/light.
  const FRONDS = [-2.9, -2.35, -1.85, -1.3, -.8, -.25];
  function palm(x, y, cx, base, h, lean, t, k) {
    const s = (base - y) / h;
    if (s > 0 && s < 1 && Math.abs(x - cx - lean * s * s * h) < h * (.045 - .02 * s)) return 1;
    const dx = x - cx - lean * h, dy = y - base + h, r = Math.hypot(dx, dy), L = h * .55;
    if (r > L) return 0;
    const ang = Math.atan2(dy, dx), q = r / L;
    for (let f = 0; f < 6; f++) {
      const th = FRONDS[f] + .06 * Math.sin(t * .8 + f + k * 2) + (FRONDS[f] < -Math.PI / 2 ? -1 : 1) * q * q * 1.1;
      const d = Math.atan2(Math.sin(ang - th), Math.cos(ang - th));
      if (Math.abs(d) < .03 + .14 * (1 - q) * Math.min(1, q * 4)) return d > 0 ? 3 : 2;
    }
    return 0;
  }
  // Points on a rotating ring of blades: true when (dx, dy) lies on one of n blades of length L.
  const onBlade = (dx, dy, a, n, L, w) => { const r = Math.hypot(dx, dy); if (r > L) return false; const ang = Math.atan2(dy, dx); for (let b = 0; b < n; b++) { if (Math.cos(ang - a - b * 2 * Math.PI / n) > 0 && Math.abs(Math.sin(ang - a - b * 2 * Math.PI / n)) * r < w * (.4 + .6 * r / L)) return true; } return false; };
  const stars = (o, i, j, t, c, y, top = .6) => { const h = hash(i, j); if (y < top && h > .987) { o.v = (h > .997 ? .9 : .35) * (.6 + .4 * Math.sin(t * 1.7 + h * 80)); o.c = c; o.g = h > .997 ? 6 : 1; return true; } return false; };

  // Jittered-grid Voronoi: returns the distance to the nearest cell border and leaves the cell's random id in VID.
  let VID = 0;
  function voronoi(x, y, s) {
    x /= s; y /= s; const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const cx = xi + a, cy = yi + b, dx = x - cx - hash(cx, cy), dy = y - cy - hash(cy + 17, cx + 5), d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; id = hash(cx * 7 + 3, cy * 13 + 1); } else if (d < d2) d2 = d; }
    VID = id; return (Math.sqrt(d2) - Math.sqrt(d1)) * s * .5;
  }
  // Ben-Day halftone: true inside a dot of the staggered grid (spacing s, fill f in 0..1).
  const dotFill = (x, y, s, f) => { const gy = y / s, row = Math.floor(gy), gx = x / s + (row % 2) * .5; return Math.hypot(gx - Math.floor(gx) - .5, gy - row - .5) < f * .5; };
  const VENTS = [[.1, .4, .045], [.24, .6, .035], [.87, .34, .05]];
  const CANDLES = [[.08, .44, .035], [.17, .27, .03], [.26, .36, .025], [-.09, .52, .04], [-.19, .3, .03], [-.28, .2, .024]];
  const STARRY = [[.1, .12, .05], [.24, .4, .04], [.42, .1, .035], [-.3, .1, .05], [-.16, .44, .04], [.36, .52, .03]], SWIRLS = [[.3, .3, .12], [.56, .2, .09], [.8, .36, .11]];
  const GEARS = [[.16, .42, .13, 14, .3], [.36, .557, .09, 10, -.42], [.112, .626, .06, 7, -.6], [-.22, .4, .15, 16, .25], [-.398, .563, .07, 8, -.54]];
  // Glitch subject: rotating concentric squares on the left, a wireframe globe on the right.
  function glitchShape(x, y, t, A) {
    { const dx = x - A * .18, dy = y - .5, c = Math.cos(t * .2), s = Math.sin(t * .2), m = Math.max(Math.abs(dx * c - dy * s), Math.abs(dx * s + dy * c)); if (m < .24 && wrap(m - t * .02, .06) < .016) return true; }
    { const dx = x - (A - .2), dy = y - .48, r = .2, d = Math.hypot(dx, dy); if (d < r) { if (d > r - .01) return true; const lat = Math.asin(dy / r), lon = Math.asin(Math.max(-1, Math.min(1, dx / (r * Math.cos(lat))))); return Math.abs(Math.sin(lat * 5)) < .12 || Math.abs(Math.sin(lon * 3 + t * .6)) < .08; } }
    return false;
  }

  const SCENES = {
    clouds: { pal: ['#ffffff', '#f4f9fd', '#cfe1ee', '#ffffff', '#4b7592', '#ecf8ff'], ink: '#8aa8bd', inkA: .42,
      bg(g, w, h) { grad(g, w, h, [[0, '#5aaee6'], [.6, '#a6d6f3'], [1, '#d3eefb']]); glow(g, w * .86, h * .04, h * .8, '#fff6dcd0'); },
      pre(t, A) {
        for (let b = 0; b < 6; b++) { PX[b] = wrap(t * .035 + b * .045 + (b % 2) * .02, A + .6) - .3; PY[b] = .3 + .025 * Math.sin(b * 2.3) + .006 * Math.sin(t * 2 + b); PZ[b] = Math.sin(t * 6 + b * 1.7) > 0 ? 12 : 13; }
        for (let k = 0; k < CLOUDS.length; k++) { const C = CLOUDS[k]; PX[10 + k] = wrap(A * C[0] + t * C[3], A + .8) - .4; PY[10 + k] = C[1] + .006 * Math.sin(t * .3 + k); }
      },
      f(x, y, t, A, o, i, j) {
        for (let b = 0; b < 6; b++) if (Math.abs(x - PX[b]) < o.cw * .5 && Math.abs(y - PY[b]) < o.ch * .5) { o.g = PZ[b]; o.c = 4; o.v = 1; return; }
        // Flat-bottomed cumulus built from bumps; top rim white, underside shaded, like the reference.
        for (let k = 0; k < CLOUDS.length; k++) {
          const s = CLOUDS[k][2], u = (x - PX[10 + k]) / s, v = (y - PY[10 + k]) / s; if (u < -1.15 || u > 1.15 || v < -1 || v > .05) continue;
          if (cumulus(u, v, k)) { o.t = 1; o.c = v > -.12 ? 2 : !cumulus(u, v - .1, k) ? 0 : 1; return; }
          if (cumulus(u * .94, v * .9 - .02, k) && hash(i, j) > .55) { o.v = .55; o.c = 3; o.g = 1; return; }
        }
        const h = hash(i, j); if (h > .986) { o.v = .3 + .15 * Math.sin(t * 1.5 + h * 40); o.c = 5; o.g = 1; }
      } },
    aurora: { pal: ['#c9ffe4', '#62f0aa', '#2fc0a8', '#a27cff', '#ff86cc', '#1c3450', '#0d1a29', '#d3e3f3', '#e8f0ff', '#2a6f72'], ink: '#0a1622',
      bg(g, w, h) { grad(g, w, h, [[0, '#030915'], [.55, '#0a1d2e'], [.8, '#10354a'], [1, '#081828']]); glow(g, w * .5, h * .45, h * .9, '#22c49a24'); },
      f(x, y, t, A, o, i, j) {
        const far = .66 - .15 * tri(x * 1.3 + .2) - .06 * tri(x * 3.1 + .6) - .02 * noise(x * 9, 1), near = .79 - .07 * tri(x * 2.2 + .5) - .03 * noise(x * 12, 2), lake = .87;
        let yy = y, refl = 1;
        if (y > lake) { yy = 2 * lake - y + .01 * Math.sin(y * 160 + t * 2); refl = .38; }
        else if (y > near) { o.t = 1; o.c = 6; return; }
        else if (y > far) { o.t = 1; o.c = y < far + .03 && noise(x * 36, y * 36) > .35 ? 7 : 5; return; }
        // Curtains: a bright, sharply defined lower hem that folds across the sky, with soft rays rising from it.
        let v = 0, c = 1;
        for (let L = 0; L < 3; L++) {
          const C = AUR[L], s = (x - A * C[0]) / (A * C[1]); if (s < 0 || s > 1) continue;
          const env = sm(0, .18, s) * sm(0, .18, 1 - s);
          const hem = C[2] + .07 * Math.sin(s * 5.2 + t * .09 + L * 2) + .035 * Math.sin(s * 13 - t * .15 + L), d = hem - yy;
          if (d < -.02) continue;
          const rise = d < 0 ? 1 + d * 50 : Math.exp(-d * (2.6 + L * .8)), ray = .45 + .55 * noise(s * 60 + L * 9, t * .18 + L);
          const pulse = .7 + .3 * Math.sin(s * 7 - t * .35 + L * 1.7), I = env * rise * ray * pulse * C[3] * (1 + .35 * (o.e || 0));
          if (I > v) { v = I; c = d < .025 ? 0 : d < .08 ? 1 : d < .17 ? 2 : L === 1 ? 4 : 3; }
        }
        v *= refl;
        if (v > .08) { o.v = Math.min(1, v); o.c = c; if (v > .78 && refl === 1 && c === 0) o.t = 1; else if (refl < 1) o.g = v > .25 ? 14 : -1; return; }
        if (y > lake) { if (noise(x * 14, y * 60 + t * .4) > .74) { o.v = .25; o.c = 9; o.g = 14; } return; }
        const h = hash(i, j); if (h > .985) { o.v = (h > .997 ? .9 : .35) * (.6 + .4 * Math.sin(t * 2 + h * 90)); o.c = 8; o.g = h > .997 ? 6 : 1; }
      } },
    lagoon: { pal: ['#b4f5ec', '#cdb75a', '#7f8c3c', '#e0cb72', '#43a693', '#e9fffb', '#e2617f', '#f3e7c9', '#e7d58a', '#d9c99a'], ink: '#2f4a3a',
      bg(g, w, h) { grad(g, w, h, [[0, '#3a9290'], [.45, '#196a73'], [1, '#063f55']]); for (let k = 0; k < 4; k++) { const x = w * (.1 + k * .27), s = g.createLinearGradient(x, 0, x + w * .12, h); s.addColorStop(0, '#9ff5ea30'); s.addColorStop(1, '#9ff5ea00'); g.fillStyle = s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .06, 0); g.lineTo(x + w * .2, h); g.lineTo(x + w * .08, h); g.fill(); } },
      pre(t, A) { for (let k = 0; k < 9; k++) { PX[k] = hash(k, 1) * A + .012 * Math.sin(t * 1.3 + k); PY[k] = 1.05 - wrap(t * .05 * (1 + hash(k, 2)) + hash(k, 4), 1.3); } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 9; k++) if (Math.abs(x - PX[k]) < o.cw * .5 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = 15; o.c = 5; o.v = .85; return; }
        if (turtle(x, y, A * .8 + .09 * Math.sin(t * .06), .3 + .08 * Math.sin(t * .09), Math.atan2(.0072 * Math.cos(t * .09), .0054 * Math.cos(t * .06)), .27, t, 0, o)) return;
        if (turtle(x, y, A * .15 + .07 * Math.cos(t * .05), .62 + .06 * Math.sin(t * .07), Math.atan2(.0042 * Math.cos(t * .07), -.0035 * Math.sin(t * .05)), .19, t, 2, o)) return;
        { const dx = x - A * .92, dy = y - .95; if ((dx / .13) ** 2 + (dy / .17) ** 2 < 1 && noise(x * 20, y * 20) > .4) { o.t = 1; o.c = 6; return; } }
        { const dx = x - A * .06, dy = y - .9, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + t * .05; if (r < .055 * (.45 + .55 * Math.abs(Math.cos(a * 2.5)))) { o.t = 1; o.c = 7; return; } }
        if (y > .62) for (let k = 0; k < 11; k++) {
          const sx = hash(k, 7) * A, h = .14 + .22 * hash(k, 3); if (y < 1 - h) continue;
          const q = (1 - y) / h, ph = q * 5 - t * 1.1 + k, sway = Math.sin(ph) * .03 * q;
          if (Math.abs(x - sx - sway) < o.cw * .7) { const s = Math.cos(ph); o.g = s > .35 ? 17 : s < -.35 ? 18 : 16; o.c = 4; o.v = .9; return; }
        }
        if (y > .955 + .02 * Math.sin(x * 5)) { o.t = 1; o.c = 9; return; }
        const n1 = noise(x * 6 + t * .13, y * 6 - t * .09), n2 = noise(x * 6 - t * .1 + 9.3, y * 6 + t * .07 + 4.1), w = 1 - Math.abs(n1 - n2) * 7;
        if (w > .45) { o.v = (w - .45) * 1.6 * (1.1 - y * .6); o.c = 0; }
      } },
    koi: { pal: ['#8fe3c0', '#f6f3e8', '#ef7d3a', '#cf3d2e', '#1b2621', '#78b858', '#4a8a3c', '#f7b9cd', '#5aa489'], ink: '#2a3b2f',
      bg(g, w, h) { grad(g, w, h, [[0, '#3c6f5f'], [.5, '#27594b'], [1, '#183f35']]); glow(g, w * .5, h * .5, h * .9, '#000c0820'); },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 3; k++) {
          const F = KOI[k], a = t * F[4] + F[5], cx = A * F[0] + F[2] * Math.cos(a), cy = F[1] + F[3] * Math.sin(a), dx = x - cx, dy = y - cy, L = F[6];
          if (dx * dx + dy * dy > L * L * .36) continue;
          const ang = Math.atan2(F[3] * Math.cos(a) * F[4], -F[2] * Math.sin(a) * F[4]), ca = Math.cos(ang), sa = Math.sin(ang);
          const u = (dx * ca + dy * sa) / (L * .5); let v = (-dx * sa + dy * ca) / (L * .5);
          v -= Math.sin(u * 2.4 + t * (4.2 + 2.5 * (o.e || 0)) + k) * (.065 + .025 * (o.e || 0)) * (1 - u);
          if (u > -.72 && u < 1) {
            const q = (u - .18) / .86, w = .32 * Math.pow(Math.max(0, 1 - q * q), .6);
            if (Math.abs(v) < w) { o.t = 1; o.c = KOIP[F[7]][noise(u * 2.6 + k * 9, v * 5 + k * 3) > .56 ? 1 : 0]; return; }
            if (u > .2 && u < .5 && Math.abs(v) < w + .12) { o.v = .6; o.c = KOIP[F[7]][0]; return; }
          }
          if (u <= -.6 && u > -1.2 && Math.abs(v) < .04 + (-.6 - u) * .6) { o.v = .8; o.c = KOIP[F[7]][0]; return; }
          if (Math.abs(v) < .5 && u < 1.1) { o.v = .12; o.c = 8; }
        }
        for (let k = 0; k < LILY.length; k++) {
          const P = LILY[k], dx = x - A * P[0], dy = y - P[1] - .004 * Math.sin(t * .5 + k), r = P[2], d = Math.hypot(dx, dy); if (d > r) continue;
          const aa = wrap(Math.atan2(dy, dx) - P[3], Math.PI * 2); if (aa < .5 && d > r * .15) continue;
          if (P[4] && d < r * .34) { o.t = 1; o.c = 7; return; }
          o.t = 1; o.c = d > r * .82 || Math.abs(Math.sin(aa * 4)) < .08 ? 6 : 5; return;
        }
        for (let k = 0; k < 4; k++) {
          const cyc = t * .16 + k * .27, p = wrap(cyc, 1), n = Math.floor(cyc), d = Math.hypot(x - A * hash(k, n + 11), (y - .15 - .7 * hash(k, n + 12)) * 1.8);
          if (Math.abs(d - p * .2) < .008) { o.v = (1 - p) * .9; o.c = 0; return; }
        }
        const wn = noise(x * 2.6 + t * .04, y * 5.5 - t * .02) * 7, wl = Math.abs(wn - Math.round(wn));
        if (wl < .04 && hash(i, j >> 1) > .5) { o.g = 14; o.c = 8; o.v = .45; }
      } },
    jelly: { pal: ['#f5a8d9', '#c79ff5', '#f8c8a4', '#fff0fa', '#a5c8f2', '#5a7fc4', '#8e6bd0'], ink: '#3a2346',
      bg(g, w, h) { grad(g, w, h, [[0, '#14466a'], [.4, '#0b2741'], [1, '#040b18']]); glow(g, w * .5, 0, h * .9, '#4fa0e030'); },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 4; k++) {
          const J = JELLY[k], s = J[2], cx = A * J[0] + .03 * Math.sin(t * .17 + k * 2), cy = wrap(J[1] - t * .011 * (1 + k * .15), 1.6) - .25;
          const dx = x - cx; if (Math.abs(dx) > s * .75) continue; const dy = y - cy; if (dy < -s * .6 || dy > s * 1.9) continue;
          const u = dx / s, v = dy / s, p = .5 + .5 * Math.sin(t * 1.7 + k * 2.3), rx = .48 * (1 + .1 * p), ry = .52 * (1 - .12 * p);
          if (v < .06) {
            const e = (u / rx) ** 2 + ((v - .06) / ry) ** 2;
            if (e < 1) { o.t = 1; o.c = e < .28 ? 3 : J[3]; return; }
            if (e < 1.7) { o.v = (1.7 - e) * .7; o.c = J[3]; return; }
            continue;
          }
          if (v < .14 && Math.abs(u) < rx * (1 - (v - .06) * 2)) { o.v = .9; o.c = J[3]; o.g = 12; return; }
          const arm = Math.sin(v * 6 - t * 1.6 + k) * .05; if (v < .85 && Math.abs(u - arm) < .07 * (1 - v) + o.cw / s * .4) { o.v = .9 - .5 * v; o.c = 3; return; }
          for (let n = 0; n < 6; n++) {
            const u0 = -.4 + n * .16, len = 1.2 + .5 * hash(k, n); if (v > len) continue;
            const w = Math.sin(v * 8 - t * 2.1 + n * 1.3 + k) * .08 * v;
            if (Math.abs(u - u0 - w) < o.cw / s * .55) { o.v = (1 - v / len) * .85 + .15; o.c = J[3]; o.g = hash(n, j) > .55 ? 16 : -1; return; }
          }
        }
        const jj = j - Math.floor(t * (.8 + hash(i, 0) * 1.4) + hash(i, 1) * 40);
        if (hash(i, jj) > .98) { o.v = .35; o.c = 4; o.g = 1; } else if (hash(i, j) > .994) { o.v = .2; o.c = 5; }
      } },
    boats: { pal: ['#ffffff', '#e3eeeb', '#5f9c94', '#ffffff', '#7fb0a8', '#e8a85a', '#bcd6d0'], ink: '#86a49c', inkA: .36,
      bg(g, w, h) { grad(g, w, h, [[0, '#8fc9c1'], [.5, '#b0dbd3'], [1, '#cfe9e1']]); },
      f(x, y, t, A, o, i, j) {
        // Side-view paper boats: folded hull, centre sail split into lit and shaded faces, rippled reflection below.
        for (let k = 0; k < 5; k++) {
          const B = BOATS[k], s = B[2] * 1.15, cx = wrap(A * B[0] + t * B[3], A + .6) - .3, cy = B[1] + .01 * Math.sin(t * .9 + k * 2);
          const dx = x - cx, dy = y - cy; if (dx < -s * .75 || dx > s * .75 || dy < -s * .65 || dy > s * .6) continue;
          const tilt = .06 * Math.sin(t * .8 + k * 1.3), u = (dx - dy * tilt) / s, v = (dy + dx * tilt) / s, au = Math.abs(u);
          if (v >= 0 && v < .2 && au < .62 - v * 1.15) { o.t = 1; o.c = v < .07 ? 0 : au > .5 - v * 1.15 ? 6 : 1; return; }
          if (v < 0 && v > -.55 && au < .3 * (1 + v / .55)) { o.t = 1; o.c = u < 0 ? 0 : 6; return; }
          if (v > .24 && v < .5) { const m = .5 - (v - .24) * .8; if (au < m && hash(i, j + Math.floor(t * 3)) > .45) { o.g = 14; o.c = 4; o.v = .75 - (v - .24) * 1.6; return; } }
        }
        // Water as drifting contour lines of a slow noise field, broken up so it never reads as ruled paper.
        const wn = noise(x * 3.2 + t * .05, y * 7 - t * .03) * 8 + noise(x * 9 - t * .04, y * 16) * .8, wl = Math.abs(wn - Math.round(wn));
        if (wl < .06 && hash(i >> 1, j) > .3) { o.g = 14; o.c = 2; o.v = .7; return; }
        const h = hash(i, j); if (h > .988) { o.v = .45 * (.5 + .5 * Math.sin(t * 2 + h * 70)); o.c = 3; o.g = 1; }
      } },
    sakura: { pal: ['#f59cbc', '#fdd3e2', '#c9446f', '#5a3a40', '#ec8fb0', '#f4d4df', '#ffffff', '#ecbccd'], ink: '#a65a74', inkA: .34,
      bg(g, w, h) { grad(g, w, h, [[0, '#f7c9d8'], [.6, '#fbe3eb'], [1, '#fdf1f5']]); glow(g, w * .5, h * .78, h * .5, '#fff4e6c0'); },
      pre(t, A) { for (let k = 0; k < 44; k++) { PX[k] = wrap(hash(k, 1) * (A + .4) + t * .035 * (.6 + hash(k, 2)), A + .4) - .2 + .02 * Math.sin(t * 1.2 + k); PY[k] = wrap(hash(k, 3) * 1.1 + t * .045 * (.6 + hash(k, 4)), 1.1) - .05; PZ[k] = hash(k, 5) > .55 ? -1 : Math.sin(t * 3 + k) > 0 ? 6 : 15; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 44; k++) if (Math.abs(x - PX[k]) < o.cw * .5 && Math.abs(y - PY[k]) < o.ch * .5) { if (PZ[k] < 0) { o.t = 1; o.c = 1; } else { o.g = PZ[k]; o.c = 4; o.v = 1; } return; }
        if (branch(x, y, t, A, o, true) || branch(x, y, t, A, o, false)) return;
        const near = .87 + .04 * Math.sin(x * 3.4 + 2) + .02 * noise(x * 6, 4), far = .78 + .06 * Math.sin(x * 2.1 + 1) + .04 * noise(x * 4, 3);
        if (y > near) { o.t = 1; o.c = 7; return; }
        if (y > far) { o.t = 1; o.c = 5; return; }
        if (hash(i, j) > .992) { o.v = .4; o.c = 6; o.g = 1; }
      } },
    fireflies: { pal: ['#fbffb8', '#d8ef6f', '#7f9e3c', '#04100b', '#0a1d15', '#4f8a55', '#123224'], ink: '#020906',
      bg(g, w, h) { grad(g, w, h, [[0, '#0b2a26'], [.6, '#16392f'], [1, '#1e4433']]); glow(g, w * .5, h * .7, h * .8, '#9cd07a22'); },
      pre(t, A, o) { const exp = 3 - 1.6 * (o?.e || 0); for (let k = 0; k < 30; k++) { PX[k] = hash(k, 1) * A + .06 * Math.sin(t * .27 * (1 + hash(k, 3)) + k); PY[k] = .1 + .74 * hash(k, 2) + .05 * Math.cos(t * .23 * (1 + hash(k, 5)) + k * 1.7); PZ[k] = Math.pow(.5 + .5 * Math.sin(t * (.7 + hash(k, 4) * .8) + k * 3), exp); } },
      f(x, y, t, A, o, i, j) {
        let best = 0;
        for (let k = 0; k < 30; k++) {
          const dx = x - PX[k]; if (dx > .08 || dx < -.08) continue; const dy = y - PY[k]; if (dy > .08 || dy < -.08) continue;
          const gl = PZ[k]; if (gl < .04) continue; const d = Math.hypot(dx, dy);
          if (d < o.ch * .5) { o.t = gl > .3 ? 1 : 0; o.c = 0; o.v = gl; o.g = o.t ? -1 : 19; return; }
          if (d < .075) best = Math.max(best, gl * (1 - d / .075) ** 2);
        }
        if (best > .05) { o.v = Math.min(.55, best * 1.2); o.c = best > .3 ? 1 : 2; o.g = best > .3 ? -1 : hash(i, j) > .5 ? 1 : 2; return; }
        for (let k = 0; k < FTREES.length; k++) {
          const T = FTREES[k], dx = x - A * T[0], r = T[2]; if (Math.abs(dx) > r * 1.1) continue;
          if (Math.abs(dx) < r * .1 && y > T[1] + r) { o.t = 1; o.c = 3; return; }
          const e = (dx / r) ** 2 + ((y - T[1] - r * .6) / (r * 1.7)) ** 2; if (e < 1 && fbm(x * 8 + k, y * 8) > .3 + e * .25) { o.t = 1; o.c = e > .6 ? 4 : 3; return; }
        }
        const hill = .82 - .08 * fbm(x * 3.5, 2.3);
        if (y > hill) {
          if (y < hill + .035) { const h = hash(i, j), lean = Math.sin(t * .8 + x * 6); if (h < .35) return; o.v = .75; o.c = 5; o.g = h > .8 ? 20 : lean > .3 ? 17 : lean < -.3 ? 18 : 16; return; }
          o.t = 1; o.c = y > .93 ? 3 : 4; return;
        }
        if (y > .45 && noise(x * 3 + t * .03, y * 4) > .7) { o.v = .2; o.c = 6; }
      } },
    moon: { pal: ['#f6f0cf', '#d6cfa6', '#e2e9ff', '#8a9be0', '#5b6fb4', '#a9b8ea', '#fff6d8', '#34478e', '#f6f0cf'], ink: '#6a6650',
      bg(g, w, h) { grad(g, w, h, [[0, '#060a1a'], [.6, '#16225a'], [.86, '#25387a'], [1, '#0d1638']]); glow(g, w * .8, h * .2, h * .5, '#a3b2f048'); },
      f(x, y, t, A, o, i, j) {
        const sea = .86;
        if (y > sea) {
          const col = Math.abs(x - A * .8) < .05 + (y - sea) * .5 && noise(x * 30, y * 70 + t * .6) > .42;
          if (col) { o.v = .85 - (y - sea) * 3; o.c = 8; o.g = 14; return; }
          if (Math.sin(y * 120 + noise(x * 3 + t * .1, y * 9) * 6 + x * 2 - t * .8) > .7) { o.v = .45; o.c = 7; o.g = 14; }
          return;
        }
        const c = fbm(x * 1.6 - t * .014, y * 7 + 2) + .32 * Math.sin(y * 12.5 - 4.05) - .68;
        if (c > .03) { o.t = 1; o.c = c > .1 ? 3 : 4; return; } if (c > -.01) { o.v = .5; o.c = 4; return; }
        const dx = x - A * .8, dy = y - .2, r = .11, d = Math.hypot(dx, dy);
        if (d < r) { o.t = 1; o.c = noise(dx * 22 + 3, dy * 22 + 7) > .62 || dx + dy * .3 < -r * .7 ? 1 : 0; return; }
        if (d < r * 2.4 && hash(i, j) > .3) { const h = 1 - (d - r) / (r * 1.4); if (h > 0) { o.v = h * h * .7; o.c = 5; return; } }
        const cyc = t % 11;
        if (cyc < 1.1) {
          const p = cyc / 1.1, px = x - A * (.18 + .3 * p), py = y - .06 - .16 * p, along = -(px * .88 + py * .47);
          if (along > 0 && along < .16 && Math.abs(px * .47 - py * .88) < o.ch * .4) { o.v = (1 - along / .16) * (1 - p * .3); o.c = 6; o.g = 18; return; }
        }
        const h = hash(i, j); if (h > .986) { o.v = (h > .997 ? .9 : .35) * (.55 + .45 * Math.sin(t * 1.7 + h * 100)); o.c = 2; o.g = h > .997 ? 6 : 1; }
      } },
    dunes: { pal: ['#ffe7b0', '#ff9d5c', '#ffd08c', '#e98f58', '#a4523f', '#5e2e4c', '#f6dcc0', '#2c1428', '#ffb070', '#ffc98a', '#8a4150'], ink: '#6a3424', inkA: .3,
      bg(g, w, h) {
        grad(g, w, h, [[0, '#140a24'], [.38, '#4a1d42'], [.64, '#d4643c'], [.75, '#f08a4a'], [1, '#5a2a2a']]); glow(g, w - h * .36, h * .6, h * .75, '#ffb36080');
        // The dunes never move, so their silhouettes live in the cached background and the glyph field only adds light and ripples.
        for (let L = 2; L >= 0; L--) {
          const D = DUNES[L]; g.fillStyle = D[4]; g.beginPath(); g.moveTo(0, h);
          for (let px = 0; px <= w + 4; px += 4) g.lineTo(px, duneY(px / h, L) * h);
          g.lineTo(w, h); g.fill(); g.fillStyle = D[5];
          for (let px = 0; px <= w; px += 2) { const y = duneY(px / h, L) * h; g.fillRect(px, y, 2, h * slip(DP, L)); }
        }
      },
      f(x, y, t, A, o, i, j) {
        const nY = duneY(x, 0), nP = DP, mY = duneY(x, 1), mP = DP, fY = duneY(x, 2), fP = DP;
        const L = y > nY ? 0 : y > mY ? 1 : y > fY ? 2 : -1;
        if (L >= 0) {
          const top = L === 0 ? nY : L === 1 ? mY : fY, p = L === 0 ? nP : L === 1 ? mP : fP, depth = y - top;
          const lit = depth < slip(p, L), k = L === 0 ? 1 : L === 1 ? .75 : .5;
          if (depth < o.ch * .9) { o.g = 3; o.c = lit ? 0 : L === 2 ? 10 : 2; o.v = k; return; }
          if (L === 0 && hash(i + Math.floor(t * 7), j) > .99) { o.g = 1; o.c = 2; o.v = .9; return; }
          // Wind ripples: thin wavy bands that follow the slope, brighter on the sunlit slip face.
          const rip = Math.sin(x * 38 + depth * (lit ? 120 : 160) + 2 * noise(x * 6, y * 6 + L));
          if (rip > .55) { o.g = 14; o.c = lit ? 2 : 3; o.v = (lit ? .7 : .4) * k * (rip - .4); }
          return;
        }
        const dx = x - (A - .36), dy = y - .6, r = .2, d = Math.hypot(dx, dy);
        if (d < r) { o.t = 1; o.c = dy < -.1 ? 0 : dy < .03 ? 9 : 1; return; }
        if (d < r * 1.9 && hash(i, j) > .25) { const hh = 1 - (d - r) / (r * .9); o.v = hh * hh * .75; o.c = 8; return; }
        const h = hash(i, j); if (y < .4 && h > .986) { o.v = (h > .997 ? .9 : .4) * (1 - y * 1.6) * (.6 + .4 * Math.sin(t * 1.5 + h * 60)); o.c = 6; o.g = h > .997 ? 6 : 1; }
      } },
    rain: { pal: ['#8fb0e6', '#1c2742', '#26345a', '#ffd27a', '#ff9f5a', '#5d7cb5', '#cfe0ff', '#9fd0ff', '#ff5fa2'], ink: '#0b1220',
      bg(g, w, h) { grad(g, w, h, [[0, '#070c18'], [.6, '#101a30'], [.9, '#1a2848'], [1, '#0b1222']]); glow(g, w * .5, h * .92, h * .6, '#ff9f5a1c'); },
      f(x, y, t, A, o, i, j) {
        if (hash(i, 9) > .42) for (let k = 0; k < 2; k++) {
          const d = wrap(t * (.9 + .5 * hash(i, k + 2)) + hash(i, k + 4) * 3, 1.35) - .15 - y;
          if (d > 0 && d < .08) { o.v = .3 + .55 * (1 - d / .08); o.c = 0; o.g = d < .025 ? 16 : -1; return; }
        }
        if (y > .9) {
          for (let k = 0; k < 4; k++) {
            const cyc = t * .7 + k * .25, p = wrap(cyc, 1), d = Math.hypot(x - A * hash(k, Math.floor(cyc)), (y - .95) * 4);
            if (Math.abs(d - p * .09) < .009) { o.v = (1 - p) * .85; o.c = 5; o.g = 14; return; }
          }
          const b = Math.floor(x / .085); if (hash(b, 3) > .45 && noise(x * 30, y * 20 + t) > .58) { o.v = .45; o.c = hash(b, 4) > .5 ? 3 : 4; o.g = 16; }
          return;
        }
        const b = Math.floor(x / .085), top = .9 - (.14 + .46 * hash(b, 1)) * (.3 + .7 * Math.min(1, Math.abs(x - A / 2) / (A * .5)));
        if (y > top) {
          o.t = 1; o.c = b % 2 ? 1 : 2;
          // Neon sign on one tall building per side
          if (hash(b, 5) > .82 && y > top + .05 && y < top + .2 && Math.abs((x / .085 - b) - .5) < .22) { o.c = Math.sin(t * 9) > -.8 ? 8 : 2; return; }
          if (i % 3 === 1 && j % 2 === 0 && y > top + .03 && hash(i, j) > .45) o.c = hash(i, j + Math.floor(t * .15)) > .93 ? 2 : hash(i, 7) > .66 ? 7 : hash(i, 7) > .33 ? 3 : 4;
          return;
        }
        if (hash(i, j) > .993) { o.v = .25; o.c = 6; o.g = 1; }
      } },
    snow: { pal: ['#ffffff', '#20443a', '#2e5e4d', '#f7fbff', '#ffffff', '#dbe7f0', '#b3c8da', '#6b4b36', '#ffd27a', '#f4f8fc'], ink: '#6f8ba1', inkA: .36,
      bg(g, w, h) { grad(g, w, h, [[0, '#9fbbd6'], [.55, '#c4d7e8'], [1, '#e9f1f8']]); },
      pre(t, A) { for (let k = 0; k < 64; k++) { const z = hash(k, 9); PX[k] = hash(k, 1) * A + .03 * Math.sin(t * (.5 + z) + k); PY[k] = wrap(hash(k, 2) + t * (.025 + .05 * z), 1.1) - .05; PZ[k] = z; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 64; k++) if (Math.abs(x - PX[k]) < o.cw * .55 && Math.abs(y - PY[k]) < o.ch * .5) { const z = PZ[k]; if (z > .62) { o.t = 1; o.c = 0; } else { o.g = z > .4 ? 6 : 1; o.c = 0; o.v = 1; } return; }
        for (let k = 0; k < PINES.length; k++) {
          const P = PINES[k], h = P[2], q = (y - P[1] + h) / h; if (q < 0 || q > 1) continue;
          const dx = x - (P[0] < 0 ? A + P[0] : P[0]);
          if (q > .86) { if (Math.abs(dx) < h * .045) { o.t = 1; o.c = 7; return; } continue; }
          const tier = (q * 4.2) % 1, hw = h * .36 * (q * .75 + .25) * (.62 + .38 * tier);
          if (Math.abs(dx) < hw) { o.t = 1; o.c = tier < .2 || Math.abs(dx) > hw - .01 && tier < .4 ? 3 : dx < 0 ? 2 : 1; return; }
        }
        // Cabin with a warm window
        { const cx = .21, dx = x - cx, base = .935; if (Math.abs(dx) < .07 && y < base && y > base - .1) { const ry = base - .065 - (.07 - Math.abs(dx)) * .5; if (y < ry) { if (y > ry - .03) { o.t = 1; o.c = 3; return; } } else { o.t = 1; o.c = Math.abs(dx - .025) < .012 && y > base - .055 && y < base - .025 ? 8 : 7; return; } } }
        if (y > .93 + .015 * Math.sin(x * 3)) { o.t = 1; o.c = noise(x * 20, y * 20) > .6 ? 5 : 4; return; }
        const m = .7 - .2 * tri(x * 1.1 + .35) - .08 * tri(x * 2.9 + .1) - .02 * fbm(x * 8, 1);
        if (y > m) { o.t = 1; o.c = y < m + .05 + .03 * noise(x * 20, 3) ? 9 : 6; return; }
      } },
    lanterns: { pal: ['#ffe2a0', '#d9532f', '#ff9a4e', '#ffb46a', '#191736', '#4a5ca0', '#c9d2ff', '#ff8a45'], ink: '#5a1f14', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#070b22'], [.5, '#171c48'], [.67, '#3d2c5a'], [.69, '#121838'], [1, '#060918']]); glow(g, w * .5, h * .68, h * .7, '#ff9a5a26');
        g.fillStyle = '#16142f'; g.beginPath(); g.moveTo(0, h * .68); for (let px = 0; px <= w + 4; px += 4) { const x = px / h; g.lineTo(px, (.678 - (.02 + .06 * fbm(x * 3, 1.3)) * sm(w / h * .2, w / h * .45, Math.abs(x - w / h / 2))) * h); } g.lineTo(w, h * .68); g.fill(); },
      pre(t, A) { for (let k = 0; k < 26; k++) { const z = hash(k, 9); PZ[k] = z; PX[k] = hash(k, 1) * A + .025 * Math.sin(t * .3 + k); PY[k] = .66 - wrap(hash(k, 2) * .8 + t * (.006 + .012 * z), .8); } },
      f(x, y, t, A, o, i, j) {
        const H = .68; let best = 0;
        for (let k = 0; k < 26; k++) {
          const z = PZ[k], s = .01 + .028 * z, dx = x - PX[k]; if (dx > s * 3 || dx < -s * 3) continue;
          const dy = y - PY[k];
          if (z > .4 ? Math.abs(dx) < s * .7 && Math.abs(dy) < s : Math.abs(dx) < o.cw * .5 && Math.abs(dy) < o.ch * .5) { if (z > .4) { o.t = 1; o.c = dy < -s * .55 ? 1 : Math.abs(dx) < s * .35 ? 0 : 2; } else { o.g = 19; o.c = 0; o.v = .85 + .15 * Math.sin(t * 7 + k * 3); } return; }
          const d = Math.hypot(dx, dy) / s; if (d < 3) best = Math.max(best, (1 - d / 3) ** 2 * (.4 + .6 * z));
          // Each lantern leaves a broken, shimmering reflection on the lake.
          if (y > H && Math.abs(y - (2 * H - PY[k])) < s * 1.6 && Math.abs(dx) < s * .7) { const sh = Math.sin(y * 300 + t * 3 + k); if (sh > -.2) { o.g = 3; o.c = 7; o.v = .35 + .4 * z * (sh + .2); return; } }
        }
        if (best > .08) { o.v = best * .6; o.c = 3; o.g = hash(i, j) > .5 ? 1 : 2; return; }
        if (y > H) { if (hash(i, j) > .8 && Math.sin(x * 40 + y * 200 - t * .8) > .6) { o.g = 3; o.c = 5; o.v = .3 + .3 * (y - H) / (1 - H); } return; }
        const h = hash(i, j); if (y < .5 && h > .988) { o.v = .5 * (.6 + .4 * Math.sin(t * 1.3 + h * 50)); o.c = 6; o.g = 1; }
      } },
    meadow: { pal: ['#ffffff', '#8cbc6a', '#4f8a3e', '#7cb653', '#f2c94c', '#e8698a', '#f08a3c', '#5a7fd8', '#3f7a3a', '#74b04e', '#6b4a2e'], ink: '#2f5a2a', inkA: .3,
      bg(g, w, h) {
        grad(g, w, h, [[0, '#a9d6f0'], [.55, '#def0f2'], [1, '#e9f4e2']]); glow(g, w * .2, h * .1, h * .5, '#fff8d880');
        for (let L = 1; L >= 0; L--) { g.fillStyle = L ? '#b7d79c' : '#9ccb7c'; g.beginPath(); g.moveTo(0, h); for (let px = 0; px <= w + 4; px += 4) g.lineTo(px, meadowY(px / h, L) * h); g.lineTo(w, h); g.fill(); }
      },
      pre(t, A) { for (let k = 0; k < 6; k++) { PX[k] = wrap(hash(k, 1) * A + t * .015 + .05 * Math.sin(t * .6 + k), A + .2) - .1; PY[k] = .5 + .25 * hash(k, 2) + .04 * Math.sin(t * 1.1 + k * 2); } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 6; k++) if (Math.abs(x - PX[k]) < o.cw * .6 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = Math.sin(t * 14 + k) > 0 ? 8 : 16; o.c = k % 2 ? 7 : 6; o.v = 1; return; }
        const n = meadowY(x, 0), f = meadowY(x, 1), dx = x - (A - .3);
        // A lone oak on the far hill
        if (Math.abs(dx) < .2 && y < f + .01) {
          if (Math.abs(dx) < .012 + Math.max(0, y - .6) * .06 && y > .5) { o.t = 1; o.c = 10; return; }
          const e = (dx / .19) ** 2 + ((y - .44) / .17) ** 2;
          if (e < 1 && fbm(x * 9, y * 9 + .3 * Math.sin(t * .8)) > .28 + e * .3) { o.t = 1; o.c = fbm(x * 5 + 3, y * 5) - (y - .44) * 1.5 > .5 ? 9 : 8; return; }
        }
        // Gusts roll across the grass as a travelling wave of leaning blades.
        const gust = Math.sin(t * 1.4 - x * 4 + noise(x * 2, t * .2) * 2), blade = gust > .3 ? 17 : gust < -.5 ? 18 : 16;
        if (y > n) {
          const d = y - n, h = hash(i, j);
          if (d < .05) { if (h < .3) return; o.g = blade; o.c = gust > .3 ? 3 : 2; o.v = .85; return; }
          if (h > .965) { o.g = 6; o.c = h > .983 ? 4 : 5; o.v = 1; return; }
          if (h > .55) { o.g = gust > .3 ? 20 : 21; o.c = 2; o.v = .55; }
          return;
        }
        if (y > f) { const h = hash(i, j); if (y - f < .03 && h > .4) { o.g = blade; o.c = 1; o.v = .6; return; } if (h > .97) { o.g = 6; o.c = 4; o.v = .6; } return; }
      } },
    galaxy: { pal: ['#fff4dc', '#f4a6d8', '#8fb8ff', '#b8a8ff', '#c45ab0', '#3fb8c0', '#e8ecff', '#ffe9a8'], ink: '#0a0718',
      bg(g, w, h) { grad(g, w, h, [[0, '#04030e'], [.6, '#0a0820'], [1, '#110a26']]); glow(g, w - h * .42, h * .42, h * .6, '#6a4ab030'); glow(g, h * .3, h * .8, h * .6, '#2a8a9a1c'); },
      f(x, y, t, A, o, i, j) {
        // A shooting star every seven seconds
        const cyc = Math.floor(t / 7), p = (t / 7 - cyc) * 2.5;
        if (p < 1) { const sx = hash(cyc, 1) * A * .8, sy = .05 + .2 * hash(cyc, 2), hx = sx + p * .6, back = hx - x;
          if (x > sx && back > 0 && back < .18 && Math.abs(y - sy - (x - sx) * .5) < o.ch * .5) { o.v = 1 - back / .18; o.c = 6; o.g = back < o.cw ? 5 : 18; return; } }
        // Spiral seen at a tilt: rotate into the galaxy plane, then undo the foreshortening.
        const dx = x - (A - .36), dy = y - .42, rx = dx * .94 + dy * .34, ry = (dy * .94 - dx * .34) * 2.6, r = Math.hypot(rx, ry);
        if (r < .5) {
          const arm = .5 + .5 * Math.cos(2 * (Math.atan2(ry, rx) - Math.log(r + .01) * 2.6 - t * .04)), core = Math.exp(-r / .05);
          if (core > .5) { o.t = 1; o.c = 0; return; }
          const v = core * 1.6 + arm ** 2.5 * Math.exp(-r / .26) * (.9 + 1.2 * fbm(x * 14, y * 14));
          if (v > .1) { o.v = Math.min(1, v); o.c = core > .15 ? 7 : r < .12 || hash(i, j) > .8 ? 1 : 2; return; }
        }
        { const m = fbm(x * 2.4 + t * .006, y * 2.4) - .36 - .3 * Math.hypot(x / (A * .4), (1 - y) / .6); if (m > 0) { o.v = Math.min(.4, m * 2); o.c = noise(x * 3, y * 3) > .5 ? 4 : 5; o.g = m > .12 ? 2 : 1; return; } }
        const fd = Math.hypot((x - .25) / .06, (y - .2) / .02); if (fd < 1) { o.v = (1 - fd) * .6; o.c = 3; return; }
        const h = hash(i, j); if (h > .985) { o.v = h > .997 ? .9 : .3 + .2 * Math.sin(t * (1 + h * 3) + h * 90) + .2; o.c = h > .993 ? 7 : 6; o.g = h > .997 ? 5 : 1; }
      } },
    bamboo: { pal: ['#4f8a3c', '#8cc66a', '#b4d3a8', '#5d9c45', '#c9d46a', '#ffffff', '#7a9a5a', '#2f5a26', '#9fc28e'], ink: '#2c4f24', inkA: .28,
      bg(g, w, h) { grad(g, w, h, [[0, '#d8ead6'], [.6, '#eef5e6'], [1, '#d4e4c8']]); glow(g, w * .5, h * .2, h * .8, '#ffffffa0'); },
      pre(t, A) { for (let k = 0; k < 14; k++) { PX[k] = wrap(hash(k, 1) * A - t * .02 + .04 * Math.sin(t * .8 + k), A + .1) - .05; PY[k] = wrap(hash(k, 2) + t * (.03 + .03 * hash(k, 3)), 1.1) - .05; PZ[k] = Math.floor(t * 3 + k) % 4; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 14; k++) if (Math.abs(x - PX[k]) < o.cw * .55 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = [17, 3, 18, 16][PZ[k]]; o.c = k % 3 ? 3 : 4; o.v = 1; return; }
        for (let s = 0; s < STALKS.length; s++) {
          const S = STALKS[s], z = S[1], w = S[2], dx = x - (S[0] < 0 ? A + S[0] : S[0]) - .02 * z * (1 - y) ** 2 * Math.sin(t * .5 + s * 1.7);
          if (Math.abs(dx) < w && y < .95) { o.t = 1; o.c = z < .5 ? 2 : wrap(y + hash(s, 1), .14) < .012 ? 7 : dx < -w * .3 ? 1 : 0; return; }
          // Leaves droop outward from a few nodes
          for (let l = 0; l < 3; l++) {
            const side = hash(s, l + 7) > .5 ? 1 : -1, L = .05 + .07 * z, u = (dx * side - w) / L; if (u < 0 || u > 1) continue;
            const py = .1 + .55 * hash(s, l + 3) + .05 * u * u + .006 * Math.sin(t * 1.3 + s + l), th = (.004 + .01 * z) * (1 - (2 * u - 1) ** 2) + o.ch * .3;
            if (Math.abs(y - py) < th) { o.g = side > 0 ? 18 : 17; o.c = z < .5 ? 8 : 3; o.v = 1; return; }
          }
        }
        if (y > .93) { const h = hash(i, j); if (h > .4) { o.g = h > .8 ? 20 : 21; o.c = 6; o.v = .7; } return; }
        if (y > .55) { const m = noise(x * 2 + t * .02, y * 4); if (m > .62) { o.v = (m - .62) * 2.5; o.c = 5; o.g = 3; } }
      } },
    code: { pal: ['#eaffef', '#5dff8a', '#22c25e', '#0f5a2c'], ink: '#001a08',
      bg(g, w, h) { grad(g, w, h, [[0, '#010805'], [1, '#03140a']]); glow(g, w * .5, h * .5, h * .9, '#0a4a2030'); },
      f(x, y, t, A, o, i, j) {
        if (hash(i, 9) > .3 - .22 * (o.e || 0)) for (let k = 0; k < ((o.e || 0) > .35 ? 3 : 2); k++) {
          const len = .25 + .35 * hash(i, k + 5), d = wrap(t * (.12 + .22 * hash(i, k + 2)) + hash(i, k + 4) * 3, 1.6) - .3 - y;
          if (d > 0 && d < len) { const q = d / len; o.v = 1 - q * .85; o.c = d < o.ch ? 0 : q < .3 ? 1 : 2; o.g = 3 + Math.floor(hash(i, j + Math.floor(t * (2 + 6 * hash(j, i)))) * 19); return; }
        }
        if (hash(i, j) > .975) { o.v = .2; o.c = 3; o.g = 3 + Math.floor(hash(j, i) * 19); }
      } },
    tide: { pal: ['#fff3c4', '#ffc58a', '#ffffff', '#ffffff', '#f2dcb6', '#dcc092', '#4a5a6e', '#fffaf2', '#5aa4b8', '#ffe2a8'], ink: '#a88a60', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#f9d6c4'], [.47, '#ffe7cf'], [.48, '#bfe0e6'], [.75, '#9ccfdb'], [1, '#86c2d0']]); glow(g, w - h * .45, h * .46, h * .5, '#fff3c890'); },
      f(x, y, t, A, o, i, j) {
        const H = .48, sx = A - .3;
        for (let b = 0; b < 3; b++) { const bx = wrap(t * .02 + b * .09 + .3, A + .3) - .15, by = .18 + .05 * b + .01 * Math.sin(t * .7 + b); if (Math.abs(x - bx) < o.cw * .5 && Math.abs(y - by) < o.ch * .5) { o.g = Math.sin(t * 4 + b * 2) > 0 ? 12 : 13; o.c = 6; o.v = .9; return; } }
        if (y < H) {
          const d = Math.hypot(x - sx, y - H);
          if (d < .1) { o.t = 1; o.c = d < .075 ? 0 : 1; return; }
          if (d < .16 && hash(i, j) > .4) { o.v = (1 - (d - .1) / .06) * .6; o.c = 9; o.g = 1; return; }
          if (y < .4 && noise(x * 1.4 - t * .006, y * 14) > .7) { o.v = .55; o.c = 7; o.g = 3; }
          return;
        }
        const shore = .9 + .025 * Math.sin(t * .5) + .015 * Math.sin(x * 3.1 + t * .3);
        if (y > shore) { o.t = 1; o.c = y < shore + .012 ? 3 : y < shore + .04 ? 5 : 4; return; }
        const z = (y - H) / (1 - H);
        if (Math.abs(x - sx) < .03 + z * .25 && hash(i, j + Math.floor(t * 4)) > .6 - z * .2) { o.g = 3; o.c = 9; o.v = .8 - z * .5; return; }
        // Swell lines in perspective, rolling toward the shore
        const band = wrap(1.2 / (z + .08) + t * .18 + .15 * Math.sin(x * 3 + z * 4), 1);
        if (band < .1 + z * .1) { o.g = 14; o.c = band < .04 ? 2 : 8; o.v = .4 + .5 * z; }
      } },
    autumn: { pal: ['#d9482f', '#ee8a2e', '#f4c04a', '#b8532a', '#a8361f', '#6a4530', '#d9a066'], ink: '#7a3a1a', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#f7e2c4'], [.7, '#f4dcbc'], [1, '#ecc8a0']]); glow(g, w * .5, h * .35, h * .7, '#fff2d880'); },
      pre(t, A) { for (let k = 0; k < 40; k++) { const z = hash(k, 9); PX[k] = wrap(hash(k, 1) * A + t * (.015 + .02 * z) + .05 * Math.sin(t * (.6 + z) + k), A + .1) - .05; PY[k] = wrap(hash(k, 2) + t * (.025 + .035 * z), 1.1) - .05; PZ[k] = z; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 40; k++) if (Math.abs(x - PX[k]) < o.cw * .55 && Math.abs(y - PY[k]) < o.ch * .5) { const z = PZ[k]; if (z > .8) { o.t = 1; o.c = k % 3; } else { o.g = [17, 3, 18, 16][Math.floor(t * (2 + 3 * z) + k) % 4]; o.c = k % 4; o.v = 1; } return; }
        for (let k = 0; k < MAPLES.length; k++) {
          const T = MAPLES[k], r = T[2], dx = x - (T[0] < 0 ? A + T[0] : T[0]); if (Math.abs(dx) > r * 1.15) continue;
          if (y > T[1] + r * .5 && y < .92 && Math.abs(dx) < r * .09 + Math.max(0, y - .82) * .15) { o.t = 1; o.c = 5; return; }
          const e = (dx / r) ** 2 + ((y - T[1]) / (r * .8)) ** 2;
          if (e < 1 && fbm(x * 7 + k * 3, y * 7 + .2 * Math.sin(t * .7)) > .3 + e * .28) { const n = fbm(x * 4 + 9, y * 4); o.t = 1; o.c = e > .75 && y > T[1] ? 4 : n > .58 ? 0 : n > .44 ? 1 : 2; return; }
        }
        if (y > .92 + .01 * Math.sin(x * 4)) { const h = hash(i, j); o.t = 1; o.c = h > .8 ? 1 : h > .6 ? 0 : h > .4 ? 2 : 6; }
      } },
    alpine: { pal: ['#ffffff', '#fff7f4', '#fff6e0', '#4a4670', '#6e6aa0', '#efe6f6', '#c9bce2', '#ffbf8a', '#857ab8'], ink: '#8a80b4', inkA: .34,
      bg(g, w, h) {
        grad(g, w, h, [[0, '#c7c3ea'], [.35, '#efd2dc'], [.6, '#ffe2c8'], [1, '#f6dccb']]); glow(g, w - h * .6, h * .5, h * .5, '#fff1d0a0');
        for (let L = 0; L < 4; L++) { g.fillStyle = ALPS[L][4]; g.beginPath(); g.moveTo(0, h); for (let px = 0; px <= w + 4; px += 4) g.lineTo(px, alpY(px / h, L) * h); g.lineTo(w, h); g.fill(); }
      },
      f(x, y, t, A, o, i, j) {
        // A V of geese crossing slowly
        for (let b = 0; b < 5; b++) { const s = b - 2, bx = wrap(t * .018, A + .5) - .25 - Math.abs(s) * .03, by = .22 + s * .018 + .005 * Math.sin(t * 2 + b); if (Math.abs(x - bx) < o.cw * .5 && Math.abs(y - by) < o.ch * .5) { o.g = Math.sin(t * 5 + b) > 0 ? 12 : 13; o.c = 3; o.v = .9; return; } }
        for (let L = 3; L >= 0; L--) {
          const top = alpY(x, L); if (y < top) continue;
          const d = y - top, lit = alpY(x + .01, L) > top;
          if (L >= 1 && d < .07 && y < .56 + .02 * noise(x * 12, L)) { o.t = 1; o.c = d < o.ch ? 0 : 5; return; }
          if (d < o.ch * .8) { o.g = 3; o.c = lit ? 1 : 6; o.v = .6 + .1 * L; return; }
          if (L < 3) { const m = fbm(x * 1.6 - t * .012, y * 6 + L) - .55; if (m > 0 && d > .02) { o.v = Math.min(.7, m * 4); o.c = 1; o.g = m > .08 ? 4 : 3; return; } }
          if (L < 3 && hash(i, j) > .7 + .08 * L && Math.sin((x * 30 + d * 60) * (lit ? 1 : -1)) > .4) { o.g = lit ? 18 : 17; o.c = lit ? 5 : 8; o.v = .3 + .1 * L; }
          return;
        }
        const d = Math.hypot(x - (A - .32), y - .36);
        if (d < .07) { o.t = 1; o.c = 2; return; }
        if (d < .15 && hash(i, j) > .3) { o.v = (1 - (d - .07) / .08) * .9; o.c = 7; o.g = d < .1 ? 2 : 1; }
      } },
    retro: { pal: ['#ffe066', '#ff8a3d', '#ff2d8a', '#24093f', '#ff5ad8', '#ff4fd8', '#6ad8ff', '#f2e6ff'], ink: '#3a0820', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#0b021d'], [.4, '#25093f'], [.6, '#6a1b5a'], [.601, '#12042a'], [1, '#1c0638']]); glow(g, w - h * .5, h * .5, h * .6, '#ff3d8a38'); },
      f(x, y, t, A, o, i, j) {
        if (y > .6) {
          // Neon floor grid running to a vanishing point on the horizon
          const z = (y - .6) / .4, vp = A / 2, n = Math.round((x - vp) / (z + .03) * 1.5);
          if (Math.abs(x - vp - n / 1.5 * (z + .03)) < o.cw * .55) { o.g = n < 0 ? 17 : n > 0 ? 18 : 16; o.c = 6; o.v = .25 + .6 * z; return; }
          const dz = o.ch / .8; if (z > .04 && Math.floor(4 / (z - dz + .12) + t * .6) !== Math.floor(4 / (z + dz + .12) + t * .6)) { o.g = 3; o.c = 5; o.v = .15 + .85 * z; }
          return;
        }
        const ridge = retroY(x, A);
        if (y > ridge) { if (y - ridge < o.ch) { const s = retroY(x + .01, A) - ridge; o.g = Math.abs(s) < .002 ? 3 : s < 0 ? 17 : 18; o.c = 4; o.v = 1; } else { o.t = 1; o.c = 3; } return; }
        const d = Math.hypot(x - (A - .3), y - .44);
        if (d < .16) { const q = (y - .28) / .32; if (!(q > .45 && Math.sin(y * 120 + t * 1.5) > 1.4 - q * 2)) { o.t = 1; o.c = q < .35 ? 0 : q < .65 ? 1 : 2; return; } }
        const h = hash(i, j); if (y < .45 && h > .988) { o.v = .5 + .3 * Math.sin(t * 1.7 + h * 40); o.c = 7; o.g = 1; }
      } },
    lava: { pal: ['#ffe27a', '#ff9a3c', '#ff4a5a', '#ff7a4a', '#ffb0d0'], ink: '#6a1020', inkA: .32,
      bg(g, w, h) { grad(g, w, h, [[0, '#14051f'], [.6, '#250929'], [1, '#3a0d22']]); glow(g, w * .5, h * 1.05, h * .7, '#ff6a2a40'); },
      pre(t, A) { for (let k = 0; k < 9; k++) { PX[k] = A / 2 + (k % 2 ? 1 : -1) * A * (.3 + .17 * hash(k, 1)) + .04 * Math.sin(t * .13 + k); PY[k] = .5 + .42 * Math.sin(t * (.05 + .05 * hash(k, 2)) + k * 2.1); PZ[k] = (.035 + .045 * hash(k, 3)) ** 2; } },
      f(x, y, t, A, o, i, j) {
        // Metaballs: blobs merge and split where their summed field crosses 1.
        let F = y > .95 + .015 * Math.sin(x * 5 + t * .4) ? 1.6 : 0;
        for (let k = 0; k < 9; k++) { const dx = x - PX[k], dy = (y - PY[k]) * .8; F += PZ[k] * (1 + .28 * (o.e || 0)) / (dx * dx + dy * dy + 1e-4); }
        if (F > 1) { o.t = 1; o.c = F > 2.6 ? 0 : F > 1.5 ? 1 : 2; return; }
        if (F > .7) { o.v = (F - .7) * 1.4; o.c = 3; o.g = hash(i, j) > .5 ? 1 : 2; return; }
        if (hash(i, 5) > .93 && Math.abs(y - 1 + wrap(t * .05 * (1 + hash(i, 2)) + hash(i, 3), 1.1)) < o.ch * .5) { o.g = 15; o.c = 4; o.v = .6; }
      } },
    catnap: { pal: ['#ffffff', '#9fe8ff', '#b79cff', '#ff9fd6', '#f0a95e', '#c8743a', '#fff0dc', '#ffa9a0', '#2a1c2e', '#141d3c', '#22325a', '#e9efff', '#fff0b8'], ink: '#5a3218', inkA: .34,
      bg(g, w, h) { grad(g, w, h, [[0, '#04061a'], [.5, '#0d1140'], [.8, '#211c5e'], [1, '#0b0f2a']]); glow(g, w * .55, h * .28, h * .9, '#5b4bd034');
        const A = w / h;
        for (const [fn, c] of [[napF, '#141d3c'], [napY, '#22325a']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let px = 0; px <= w + 4; px += 4) g.lineTo(px, fn(px / h, A) * h); g.lineTo(w, h); g.fill(); } },
      pre(t, A, o) {
        // A meteor spends a third of its cycle crossing the sky; agent activity or completion triggers a fuller shower.
        NAPN = 0;
        const duty = Math.min(.88, .34 + .28 * (o?.e || 0) + .35 * (o?.p || 0));
        for (let k = 0; k < 120 && NAPN < 64; k++) {
          const q = wrap(t / (5 + 9 * hash(k, 7)) + hash(k, 8), 1) / duty; if (q >= 1) continue;
          const d = q * (.9 + .5 * hash(k, 4));
          PX[NAPN] = hash(k, 1) * (A + .75) - d * .6; PY[NAPN] = hash(k, 2) * .6 - .3 + d * .8; PZ[NAPN] = .14 + .3 * hash(k, 3); NAPF[NAPN] = Math.sin(q * Math.PI); NAPC[NAPN++] = hash(k, 5) * 3;
        }
      },
      f(x, y, t, A, o, i, j) {
        const cx = A - .36, s = .15, cy = napY(cx, A) - s * .56;
        if (napCat((x - cx) / s, (y - cy) / s, t, o, i, j)) return;
        for (let k = 0; k < 3; k++) {
          const q = wrap(t * .11 + k / 3, 1), zx = cx - s * 1.05 + .07 * q + .012 * Math.sin(t + k * 2), zy = cy - s * .55 - q * .24;
          if (Math.abs(x - zx) < o.cw * .5 && Math.abs(y - zy) < o.ch * .5) { o.g = q < .45 ? 22 : 23; o.c = 12; o.v = 1 - q * .62; return; }
        }
        const near = napY(x, A), far = napF(x, A);
        if (y > near) {
          if (y - near < o.ch && hash(i, 9) > .35) { o.g = hash(i, 4) > .5 ? 17 : 18; o.c = 10; o.v = .8; return; }
          if (noise(x * 22, y * 44) > .62) { o.v = .34; o.c = 11; o.g = hash(i, j) > .5 ? 1 : 2; } return;
        }
        if (y > far) { if (noise(x * 18 + 5, y * 36) > .7) { o.v = .28; o.c = 2; o.g = 1; } return; }
        for (let k = 0; k < NAPN; k++) {
          if (y > PY[k] + o.ch || y < PY[k] - PZ[k]) continue;
          const rx = x - PX[k], ry = y - PY[k], back = rx * .6 - ry * .8, side = Math.abs(rx * .8 + ry * .6);
          if (back < -o.ch * .5 || back > PZ[k] || side > o.cw * .95) continue;
          if (back < o.ch * .8 && side < o.cw * .55) { o.t = 1; o.g = 6; o.c = 0; return; }
          const f = 1 - back / PZ[k]; o.g = side < o.cw * .5 ? 17 : 1; o.v = NAPF[k] * (f * .85 + .25); o.c = f > .68 ? 1 + (NAPC[k] | 0) : f > .3 ? 1 : 2; return;
        }
        const h = hash(i, j), band = noise(x * 1.5 + 4, y * 2.4 - x * .9);
        if (h > .985 - band * .05) { o.v = (h > .996 ? .9 : .32) * (.62 + .38 * Math.sin(t * 1.6 + h * 70)); o.c = 11; o.g = h > .996 ? 5 : 1; }
      } },
    supercell: { pal: ['#f4f0b0', '#c8c878', '#8a8a4a', '#5a5e34', '#383c22', '#ecd070', '#b8962e', '#e8eeff', '#7a8a5a'], ink: '#1e2012',
      bg(g, w, h) { grad(g, w, h, [[0, '#262a18'], [.45, '#4a5030'], [.63, '#b8b070'], [.69, '#5a5a34'], [1, '#3a3820']]); glow(g, w * .5, h * .64, h * .5, '#f4e8a040'); },
      f(x, y, t, A, o, i, j) {
        const cx = A * .74, cy = .3, flash = (o.p || 0) > .5 || wrap(t, 9) < .12;
        // Funnel: a narrowing, wavering rope from the wall cloud down to the ground, kicking up dust.
        if (y > .4 && y < .69) { const q = (y - .4) / .29, fx = cx + .05 + .04 * Math.sin(y * 9 + t * .9) * q, w = .05 * (1 - q) ** 1.4 + .006; if (Math.abs(x - fx) < w) { o.t = 1; o.c = x < fx ? 3 : 4; return; } if (q > .85 && Math.abs(x - fx) < .07 && noise(x * 30 + t * 2, y * 30) > .55) { o.v = .6; o.c = 6; o.g = 2; return; } }
        // Mesocyclone: stacked striations turning slowly around the updraft.
        const dx = (x - cx) / (A * .55), dy = (y - cy) / .16, r = Math.hypot(dx, dy);
        if (r < 1 + .15 * noise(x * 3, 1) && y < .44) { const band = Math.sin(Math.atan2(dy, dx) * 2 + r * 9 - t * .35 + 1.5 * noise(x * 4, y * 6)); o.t = 1; o.c = flash ? 1 : band > .5 ? 2 : band > -.2 ? 3 : 4; if (r < .25 && band > .3) o.c = flash ? 0 : 2; return; }
        if (y < .38 && fbm(x * 2 - t * .02, y * 5) > .52 + y) { o.t = 1; o.c = flash ? 2 : 4; return; }
        if (x < A * .3 && y > .3 && y < .66 && hash(i, j + Math.floor(t * 8)) > .55) { o.v = .35; o.c = 8; o.g = 16; return; }
        // Wheat bending in waves of wind
        if (y > .69) { const wave = Math.sin(x * 7 - t * 2.2 + y * 18 + noise(x * 2, y * 4) * 2), z = (y - .69) / .31; if (z > .5 && wave > .2) { o.t = 1; o.c = wave > .7 ? 5 : 6; return; } o.g = wave > .4 ? 17 : wave < -.4 ? 18 : 16; o.c = wave > 0 ? 5 : 6; o.v = .5 + .4 * z; }
      } },
    vents: { pal: ['#fff2d0', '#ffb040', '#e04a1a', '#161212', '#2e2624', '#f4f2ec', '#d8203a', '#6a605c', '#a0948e'], ink: '#050303',
      bg(g, w, h) { grad(g, w, h, [[0, '#040303'], [1, '#140a08']]); glow(g, w * .1, h * .4, h * .22, '#ff6a2030'); glow(g, w * .24, h * .6, h * .18, '#ff6a2028'); glow(g, w * .87, h * .34, h * .22, '#ff6a2030'); },
      f(x, y, t, A, o, i, j) {
        for (const [xf, top, w] of VENTS) {
          const cx = A * xf + .015 * Math.sin(y * 13 + xf * 9), dx = x - cx, ww = w * (.8 + .4 * noise(y * 14, xf * 20)) * (1 + (y - top) * .6);
          if (y > top && Math.abs(dx) < ww) { if (Math.abs(noise(x * 22, y * 16) - .5) < .04) { o.t = 1; o.c = Math.sin(t * 3 + y * 40) > 0 ? 1 : 2; return; } o.t = 1; o.c = y < top + .015 ? 0 : dx > ww * .3 ? 4 : 3; return; }
          // Black smoke boils up and spreads out from each mouth.
          if (y < top) { const s = top - y, drift = .06 * Math.sin(s * 5 + t * .3); if (Math.abs(dx - drift) < .02 + s * .35) { const m = fbm(x * 9 - t * .1, y * 7 + t * .5); if (m > .42 + s * .4) { o.v = .55 + (m - .42) * 1.5; o.c = s < .04 ? 2 : m > .6 ? 8 : 7; return; } } }
          // Tube worms crowd the base: white tubes, red plumes.
          if (Math.abs(dx) < w * 3.2 && Math.abs(dx) > ww && y > .8) { const col = Math.floor(x / .012), hh = .03 + .08 * hash(col, 3), tip = .93 - hh; if (hash(col, 1) > .45 && y > tip) { o.t = 1; o.c = y < tip + .02 ? 6 : 5; return; } }
        }
        if (y > .93 - .02 * fbm(x * 6, 4)) { o.t = 1; o.c = Math.abs(noise(x * 14, y * 8) - .5) < .03 ? 2 : 3; return; }
        if (hash(i, j - Math.floor(t * 1.5)) > .993) { o.v = .25; o.c = 8; o.g = 1; }
      } },
    candles: { pal: ['#fffbe8', '#ffd474', '#ff9a30', '#f4e8d0', '#d4bf98', '#3e2616', '#64401f', '#ffc878', '#1e120a'], ink: '#2a1a0a', inkA: .35,
      bg(g, w, h) { grad(g, w, h, [[0, '#120804'], [.6, '#22140a'], [.86, '#2e1a0c'], [1, '#1a0e06']]); for (const C of CANDLES) glow(g, C[0] < 0 ? w + C[0] * h : C[0] * h, h * (.82 - C[1]), h * .3, '#ffb05a26'); },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < CANDLES.length; k++) {
          const C = CANDLES[k], cx = C[0] < 0 ? A + C[0] : C[0], w = C[2], top = .86 - C[1], dx = x - cx;
          const fx = cx + .004 * Math.sin(t * 7 + k) + .008 * (noise(t * 2, k) - .5), fy = top - .06, u = (x - fx) / (w * .85), v = (y - fy) / .06;
          // Teardrop flame: white core, gold body, orange rim.
          if (v > -1.3 && v < 1 && Math.abs(u) < (v < 0 ? (1 + v / 1.3) ** 1.5 : Math.sqrt(1 - v * v))) { const r = Math.hypot(u, v * .7); o.t = 1; o.c = r < .35 ? 0 : r < .7 ? 1 : 2; return; }
          if (Math.abs(dx) < .004 && y > top - .012 && y <= top) { o.t = 1; o.c = 8; return; }
          if (y > top && y < .86 && Math.abs(dx) < w) { o.t = 1; o.c = y < top + .012 ? 7 : dx > w * .35 ? 4 : 3; return; }
          const d = Math.hypot(x - fx, (y - fy) * 1.2); if (d < .16 && hash(i, j) > .55) { const g = (1 - d / .16) ** 2 * (.8 + .2 * Math.sin(t * 6 + k)); if (g > .06) { o.v = g * .6; o.c = 7; o.g = 1; return; } }
          if (y > .87 && Math.abs(dx) < w * .8 && hash(i, j + Math.floor(t * 4)) > .5) { o.v = .35 * (1 - (y - .87) / .13); o.c = 7; o.g = 16; return; }
        }
        if (y > .86) { o.t = 1; o.c = Math.sin(x * 4 + 3 * noise(x * 2, y * 25)) > .5 ? 6 : 5; return; }
        if (hash(i, Math.floor(j + t * .6)) > .996) { o.v = .3; o.c = 7; o.g = 1; }
      } },
    neon: { pal: ['#ff3fbf', '#3ff0ff', '#ffe14a', '#0a0714', '#150d24', '#9a5cff', '#ffffff', '#ff5a3a', '#1a1230'], ink: '#05030a',
      bg(g, w, h) { grad(g, w, h, [[0, '#05030c'], [.45, '#1a0c2c'], [.46, '#0a0614'], [1, '#120a20']]); },
      f(x, y, t, A, o, i, j) {
        const vx = A / 2, vy = .45, ax = x - vx, ay = y - vy, hw = .06 + Math.abs(ay) * 1.4;
        if (Math.abs(ax) > hw) {
          // A wall seen in one-point perspective: u is depth toward the vanishing point, hgt is height on the wall.
          const u = 1 / Math.abs(ax), hgt = ay / Math.abs(ax), side = ax < 0 ? 0 : 1, k = Math.floor(u * 1.2 + side * .5), f = wrap(u * 1.2 + side * .5, 1), col = NEON_SC[Math.floor(hash(k, side + 7) * 4)];
          if (hgt > -.55 && hgt < -.12 && f > .25 && f < .55 && hash(k, side + 3) > .25) { const on = Math.sin(t * (3 + 5 * hash(k, side)) + k) > -.85; o.t = 1; o.c = on ? col : 4; if (on && Math.abs(hgt + .335) < .06 && hash(Math.floor(f * 30), k) > .5) o.c = 6; return; }
          if (hgt > -.6 && hgt < -.07 && f > .2 && f < .6 && hash(k, side + 3) > .25) { o.v = .4; o.c = col; return; }
          o.t = 1; o.c = (Math.floor(u * 4) + side) % 2 ? 3 : 4;
          if (hgt < -.7 && wrap(u * 4, 1) < .5 && wrap(hgt * 4, 1) < .5 && hash(Math.floor(u * 4) + side, Math.floor(hgt * 4)) > .55) o.c = hash(Math.floor(u * 4) + side, 9) > .5 ? 2 : 5;
          return;
        }
        if (ay > 0) {
          // Wet asphalt: each sign smears into a vertical streak of reflection near the wall it hangs on.
          const k = Math.floor(1 / hw * 1.2), side = ax < 0 ? 0 : 1;
          if (Math.abs(Math.abs(ax) - hw) < hw * .45 && hash(i, j + Math.floor(t * 3)) > .5) { o.v = .25 + .25 * Math.sin(t * 2 + i); o.c = NEON_SC[Math.floor(hash(k, side + 7) * 4)]; o.g = 16; return; }
          if (Math.abs(ax) < .006 + ay * .02 && wrap(.3 / (ay + .02) - t * .5, 1) < .4) { o.v = .5; o.c = 2; o.g = 16; return; }
          if (noise(x * 20, y * 6 - t * .4) > .72) { o.v = .25; o.c = 6; o.g = 2; return; }
          o.t = 1; o.c = 8; return;
        }
        if (Math.abs(y - (vy - hw * .9)) < .004) { o.v = .4; o.c = 5; o.g = 3; return; }
        if (hash(i, j + Math.floor(t * 2)) > .992) { o.v = .3; o.c = 6; o.g = 1; }
      } },
    blackhole: { pal: ['#fff8e8', '#ffc46a', '#ff7a3a', '#b03a6a', '#000000', '#cfd8ff', '#9a7cff'], ink: '#000000',
      bg(g, w, h) { grad(g, w, h, [[0, '#04020a'], [1, '#0a0614']]); glow(g, w - h * .5, h * .48, h * .8, '#ffb04a22'); },
      f(x, y, t, A, o, i, j) {
        const dx = (x - (A - .5)) / 2.2, dy = (y - .48) / 2.2, d = Math.hypot(dx, dy), rd = Math.hypot(dx, dy * 3.4);
        if (dy > 0 && bhDisk(dx, dy, rd, t, o, false)) return;
        if (d < .075) { o.t = 1; o.c = 4; return; }
        if (d < .09) { o.v = .9; o.c = 6; return; }
        if (dy <= 0 && bhDisk(dx, dy, rd, t, o, true)) return;
        // The far side of the disk, bent up over the shadow by the hole's gravity.
        if (dy < .02 && d > .09 && d < .14) { const I = (1 - (d - .09) / .05) * (.6 + .4 * noise(Math.atan2(dy, dx) * 5 + t * .4, 3)); if (I > .2) { o.v = I * .8; o.c = I > .5 ? 1 : 2; return; } }
        if (d > .2) stars(o, i, j, t, 5, y, 1.1);
      } },
    volcano: { pal: ['#fff2a8', '#ffa040', '#ff5020', '#a02a1a', '#1a1012', '#2e1c1a', '#4a3e42', '#7a6a6a', '#ffd0a0'], ink: '#0a0406',
      bg(g, w, h) { grad(g, w, h, [[0, '#0c0610'], [.5, '#1e0c14'], [1, '#2a0e10']]); glow(g, h * .36, h * .42, h * .45, '#ff5a2030'); },
      pre(t, A) { const cx = A * .2; for (let k = 0; k < 24; k++) { const q = wrap(t * (.35 + .2 * hash(k, 1)) + hash(k, 2), 1), vx = (hash(k, 3) - .5) * .5; PX[k] = cx + vx * q; PY[k] = .42 - (.5 + .3 * hash(k, 4)) * q + .75 * q * q; PZ[k] = q; } },
      f(x, y, t, A, o, i, j) {
        const cx = A * .2, peak = .42;
        for (let k = 0; k < 24; k++) if (PY[k] < peak + .02 && Math.abs(x - PX[k]) < o.cw * .5 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = 6; o.c = PZ[k] < .5 ? 8 : 1; o.v = 1 - PZ[k] * .6; return; }
        const dx = x - cx, hw = (y - peak) / .53 * .34 + .035;
        if (y > peak && Math.abs(dx) < hw) {
          for (let s = -1; s <= 1; s += 2) { const px = cx + s * (y - peak) * .32 + .015 * Math.sin(y * 22 + s); if (Math.abs(x - px) < .008 + (y - peak) * .015) { const fl = .55 + .45 * Math.sin(y * 45 - t * 2.5); o.t = fl > .5 ? 1 : 0; o.c = fl > .85 ? 0 : fl > .5 ? 1 : 2; o.v = fl; return; } }
          if (y < peak + .02) { o.t = 1; o.c = 1; return; }
          o.t = 1; o.c = dx < -hw * .2 ? 5 : 4; return;
        }
        if (y < peak) {
          const s = peak - y, drift = s * .35, w = .04 + s * .45, m = fbm(x * 3.2 - t * .05, y * 3 + t * .08);
          if (Math.abs(dx - drift) < w * (m + .3)) { o.v = Math.min(.8, .3 + m * .6); o.c = s < .06 ? 2 : m > .6 ? 7 : 6; o.g = m > .55 ? 3 : 2; return; }
        }
        { const r = .88 - .12 * tri(x * 1.2 + .4) - .03 * noise(x * 8, 2); if (x > A * .55 && y > r) { o.t = 1; o.c = 4; return; } }
        stars(o, i, j, t, 8, y, .45);
      } },
    starry: { pal: ['#fff8c0', '#ffd84a', '#e8a820', '#7aa8ec', '#4a74c8', '#24458e', '#0c1a34', '#141c28', '#ffcf5a'], ink: '#081430',
      bg(g, w, h) { grad(g, w, h, [[0, '#10245e'], [.6, '#1c3c84'], [1, '#0c1838']]); },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < STARRY.length; k++) { const S = STARRY[k], d = Math.hypot(x - (S[0] < 0 ? A + S[0] : S[0]), y - S[1]); if (d < S[2] * .3) { o.t = 1; o.c = 0; return; } if (d < S[2]) { const ring = Math.sin(d / S[2] * 14 - t * 1.5 + k); if (ring > .2) { o.v = .9; o.c = ring > .7 ? 1 : 2; return; } } }
        { const d = Math.hypot(x - (A - .12), y - .14); if (d < .06 && Math.hypot(x - (A - .1), y - .125) > .05) { o.t = 1; o.c = 1; return; } }
        // A flame-shaped cypress licking up the left side
        { const q = (.98 - y) / .86, dx = x - A * .09, w = q > 0 && q < 1 ? .06 * (1 - q) ** .6 * (1 + .25 * Math.sin(y * 30 + t * .8)) : 0; if (Math.abs(dx) < w) { o.t = 1; o.c = Math.sin(y * 50 + dx * 80) > .4 ? 7 : 6; return; } }
        // Village roofs with lit windows
        if (y > .86) { const col = Math.floor(x / .05), hh = .03 + .05 * hash(col, 1); if (y > .95 - hh) { o.t = 1; o.c = hash(i, j) > .86 && y > .96 - hh + .015 ? 8 : 7; return; } }
        // Everything else is brushwork: each cell is a stroke laid along a swirling flow field.
        let ang = (noise(x * 1.3 + t * .015, y * 1.6) - .5) * 3;
        let band = 0;
        for (const [sx, sy, r] of SWIRLS) { const dx = x - sx * A, dy = y - sy, d = Math.hypot(dx, dy), wgt = Math.exp(-d / (r * 1.6)); ang = ang * (1 - wgt) + (Math.atan2(dy, dx) + Math.PI / 2) * wgt; if (wgt > .45) band = Math.sin(d / r * 9 - Math.atan2(dy, dx) * .5 - t * .4); }
        const a = wrap(ang, Math.PI), n = noise(x * 5, y * 5 + t * .05);
        o.g = a < .39 || a > 2.75 ? 3 : a < 1.18 ? 18 : a < 1.96 ? 16 : 17; o.v = .5 + .4 * n;
        // Inside a swirl, strokes alternate pale and deep blue in rings so the eddy reads from across the room.
        if (band > .35) { o.c = 3; o.v = .95; if (band > .85) { o.t = 1; o.c = 4; } } else o.c = y > .78 ? 5 : n > .62 ? 3 : n > .4 ? 4 : 5;
      } },
    radar: { pal: ['#fff2c4', '#ffc24a', '#c8861c', '#6a4612', '#2e1e08', '#ff7a3a'], ink: '#0a0602',
      bg(g, w, h) { grad(g, w, h, [[0, '#0c0702'], [1, '#160c03']]); glow(g, w - h * .42, h * .5, h * .45, '#ffb04a14'); },
      pre(t, A) { for (let k = 0; k < 7; k++) { const a = hash(k, 1) * 6.283 + t * .02 * (hash(k, 2) - .5), r = .08 + .3 * hash(k, 3); PX[k] = A - .42 + r * Math.cos(a); PY[k] = .5 + r * Math.sin(a); PZ[k] = a; } },
      f(x, y, t, A, o, i, j) {
        const scan = j % 2 ? .75 : 1, cx = A - .42, dx = x - cx, dy = y - .5, r = Math.hypot(dx, dy), sw = wrap(t * 1.1, 6.283);
        if (r < .4) {
          const lag = wrap(sw - wrap(Math.atan2(dy, dx), 6.283), 6.283);
          // Contacts flare when the beam passes and fade until the next sweep.
          for (let k = 0; k < 7; k++) if (Math.abs(x - PX[k]) < o.cw * .6 && Math.abs(y - PY[k]) < o.ch * .5) { const age = wrap(sw - wrap(PZ[k], 6.283), 6.283); o.v = Math.max(.15, 1 - age / 3.5); o.c = age < .4 ? 0 : 1; o.t = age < .25 ? 1 : 0; o.g = 19; return; }
          if (lag < .03) { o.t = 1; o.c = 0; return; }
          if (lag < 1.3) { const v = (1 - lag / 1.3) ** 2; if (v > .05) { o.v = v * .8 * scan; o.c = v > .5 ? 1 : 2; return; } }
          if (Math.abs(r - Math.round(r / .1) * .1) < .004 || Math.abs(dx) < o.cw * .3 || Math.abs(dy) < o.ch * .3) { o.v = .4 * scan; o.c = 3; o.g = 1; }
          return;
        }
        if (Math.abs(r - .41) < .006) { o.v = .7; o.c = 2; return; }
        // Oscilloscope on the left, with a phosphor ghost of the previous trace.
        const L = .04, R = A * .32, inX = x > L && x < R, inY = y > .25 && y < .75;
        if (inX && inY) {
          if (Math.abs(y - radarWave(x, t)) < o.ch * .6) { o.t = 1; o.c = 0; return; }
          if (Math.abs(y - radarWave(x, t - .12)) < o.ch * .6) { o.v = .55; o.c = 2; return; }
          if (wrap(x - L, .08) < o.cw * .5 || wrap(y - .25, .05) < o.ch * .5) { o.v = .3 * scan; o.c = 3; o.g = 1; }
          return;
        }
        if (inY && (Math.abs(x - L) < o.cw * .5 || Math.abs(x - R) < o.cw * .5)) { o.v = .6; o.c = 2; o.g = 16; return; }
        if (inX && (Math.abs(y - .25) < o.ch * .5 || Math.abs(y - .75) < o.ch * .5)) { o.v = .6; o.c = 2; o.g = 3; return; }
        if (inX && y > .8 && y < .9) { const h = hash(i, j + Math.floor(t * 3)); if (h > .45) { o.v = .6 * scan; o.c = h > .9 ? 5 : 1; o.g = 3 + Math.floor(h * 8); } }
      } },
    saturn: { pal: ['#effdff', '#b4f0fa', '#6cd0e6', '#2e92b4', '#145a7a', '#d4ecff', '#7a9cbc', '#dce8ff', '#9ae8c8'], ink: '#020a12',
      bg(g, w, h) { grad(g, w, h, [[0, '#020a12'], [1, '#05182a']]); glow(g, w - h * .4, h * .5, h * .5, '#4ad0e81c'); },
      f(x, y, t, A, o, i, j) {
        const cx = A - .4, cy = .5, r = .2, dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
        const ry = (dy + dx * .5) * 2.2, rr = Math.hypot(dx, ry), rw = Math.max(.006, o.ch * .45), ring = Math.abs(rr - .3) < rw || Math.abs(rr - .34) < rw * .7 || Math.abs(rr - .37) < rw * .5;
        if (ring && (ry > 0 || d > r)) { o.v = .7; o.c = rr < .32 ? 5 : 6; o.g = 3; return; }
        if (d < r) {
          const z = Math.sqrt(1 - (d / r) ** 2), lit = (-dx * .7 - dy * .35) / r + z * .55, sx = wrap(t * .02, 1) * 2 - 1;
          if (dy < -r * .82 && Math.sin(t * 2 + dx * 40) > -.2) { o.t = 1; o.c = 8; return; }
          const spot = Math.abs(sx) < .9 && ((dx / r - sx) / .16) ** 2 + ((dy / r - .2) / .07) ** 2 < 1;
          o.t = 1; o.c = spot ? 4 : lit > .95 ? 0 : lit > .6 ? 1 : lit > .25 ? 2 : lit > -.1 ? 3 : 4;
          if (!spot && o.c < 3 && Math.sin(dy / r * 18 + noise(x * 6, y * 30) * 2) > .85) o.c++;
          return;
        }
        for (let m = 0; m < SATURN_MOONS.length; m++) { const M = SATURN_MOONS[m], a = t * M[1] + M[2], mx = cx + M[0] * Math.cos(a), my = cy - M[0] * .2 * Math.cos(a) + M[0] * .25 * Math.sin(a); if (Math.sin(a) < 0 && Math.hypot(mx - cx, my - cy) < r) continue; if (Math.hypot(x - mx, y - my) < M[3]) { o.t = 1; o.c = x < mx ? 1 : 3; return; } }
        stars(o, i, j, t, 7, y, 1.1);
      } },
    kelp: { pal: ['#eef6ff', '#9ab8d4', '#d4a83c', '#8a661c', '#f0cc64', '#0a2440', '#14385a', '#c4e2ff', '#4e6c8c'], ink: '#030c18',
      bg(g, w, h) { grad(g, w, h, [[0, '#2a6e9e'], [.5, '#103e6a'], [1, '#061c3a']]); for (let k = 0; k < 4; k++) { const x = w * (.05 + k * .3), s = g.createLinearGradient(x, 0, x + w * .1, h); s.addColorStop(0, '#c4e2ff22'); s.addColorStop(1, '#c4e2ff00'); g.fillStyle = s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * .05, 0); g.lineTo(x + w * .16, h); g.lineTo(x + w * .07, h); g.fill(); } },
      pre(t, A) { const cx = A * .78 + .05 * Math.sin(t * .2), cy = .4 + .05 * Math.sin(t * .27), R = .13; for (let k = 0; k < 60; k++) { const lat = (hash(k, 1) - .5) * 2.6, a = hash(k, 2) * 6.283 + t * (.5 + .2 * hash(k, 3)); PX[k] = cx + R * Math.cos(lat) * Math.cos(a); PY[k] = cy + R * .8 * Math.sin(lat); PZ[k] = Math.cos(lat) * Math.sin(a); } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 60; k++) if (Math.abs(x - PX[k]) < o.cw * .5 && Math.abs(y - PY[k]) < o.ch * .5) { if (PZ[k] > 0) { o.t = 1; o.c = 0; } else { o.v = .55; o.c = 8; o.g = 3; } return; }
        for (let s = 0; s < 7; s++) {
          const X = s < 4 ? A * (.03 + s * .07) : A * (.96 - (s - 4) * .07), h = .5 + .4 * hash(s, 1);
          if (y < .95 - h) continue; const q = (.95 - y) / h, dx = x - X - .05 * q * q * Math.sin(t * .5 + s * 1.3);
          if (Math.abs(dx) < .007) { o.t = 1; o.c = 3; return; }
          // Broad blades with a gas float at each base
          const seg = wrap(y * 9 + s * .37, 1), side = Math.floor(y * 9 + s * .37) % 2 ? 1 : -1, u = dx * side;
          if (u > .007 && u < .06 && Math.abs(seg - .5 - (u - .007) * 3) < .22 * (1 - (u - .007) / .053)) { o.t = 1; o.c = u < .02 ? 2 : 4; if (u < .016 && Math.abs(seg - .5) < .1) { o.t = 0; o.g = 15; o.v = 1; } return; }
        }
        if (y > .93 - .025 * fbm(x * 5, 1)) { o.t = 1; o.c = noise(x * 20, y * 20) > .55 ? 6 : 5; return; }
        if (hash(i, 7) > .95) { const d = wrap(t * .1 * (1 + hash(i, 2)) + hash(i, 3), 1.1); if (Math.abs(y - 1 + d) < o.ch * .5) { o.g = 15; o.c = 7; o.v = .7; } }
      } },
    glitch: { pal: ['#ffffff', '#ff2a6a', '#2af0ff', '#20202e', '#f4f02a', '#7a7a96', '#34344a'], ink: '#040408',
      bg(g, w, h) { grad(g, w, h, [[0, '#050508'], [1, '#0a0a12']]); },
      f(x, y, t, A, o, i, j) {
        const band = Math.floor(y * 24), tick = Math.floor(t * 5), jolt = hash(band, tick) > .86 ? (hash(tick, band) - .5) * .25 : 0;
        // A tracking bar rolls down the screen like a worn tape.
        const roll = wrap(t * .13, 1.2) - .1; if (Math.abs(y - roll) < .02) { if (hash(i, j + Math.floor(t * 30)) > .4) { o.v = .5; o.c = 5; o.g = 3 + Math.floor(hash(j, i + tick) * 9); } return; }
        // Red and cyan copies drift apart; where they overlap the image is white.
        const X = x + jolt, sep = .012 + (jolt ? .02 : 0) + .01 * (o.e || 0), r = glitchShape(X - sep, y, t, A), c = glitchShape(X + sep, y, t, A);
        if (r && c) { o.t = 1; o.c = jolt ? 4 : 0; return; } if (r) { o.t = 1; o.c = 1; return; } if (c) { o.t = 1; o.c = 2; return; }
        if (jolt && hash(i, band) > .7) { o.v = .4; o.c = 6; o.g = 3; return; }
        if (hash(i, j + Math.floor(t * 24)) > .992) { o.v = .5; o.c = 5; o.g = 3 + Math.floor(hash(i, j) * 9); }
      } },
    peacock: { pal: ['#f4d860', '#14806e', '#2a58d0', '#0a1650', '#5ab84a', '#8a3ab0', '#d4f0a0', '#06121a', '#38d0bc'], ink: '#020a0e',
      bg(g, w, h) { grad(g, w, h, [[0, '#04100e'], [1, '#081e1c']]); },
      f(x, y, t, A, o, i, j) {
        // Eyes on a staggered lattice; their rings shimmer between blue/purple and teal as the light moves.
        const sx = .3, sy = .26, row = Math.floor(y / sy + .5), off = row % 2 ? sx / 2 : 0, col = Math.floor((x - off) / sx + .5), ex = x - off - col * sx - .008 * Math.sin(t * .5 + y * 4), ey = y - row * sy;
        const d = Math.hypot(ex / .12, ey / .155), shimmer = Math.sin(t * .7 + col * 1.3 + row * 2.1) > .3;
        if (d < 1) { o.t = 1; o.c = d < .28 ? 3 : d < .45 ? (shimmer ? 5 : 2) : d < .62 ? (shimmer ? 8 : 1) : d < .78 ? 0 : 4; if (d < .14 && ex < 0) o.c = 6; return; }
        // Barbs: fine strokes fanning out from below the screen.
        const a = Math.atan2(y - 1.4, x - A / 2);
        if (Math.sin(a * 140 + noise(x * 3, y * 3) * 4) > .35) { o.v = .35 + .25 * noise(x * 6, y * 6); o.c = noise(x * 2 + t * .05, y * 2) > .5 ? 8 : 1; o.g = Math.abs(a + Math.PI / 2) < .35 ? 16 : a < -Math.PI / 2 ? 18 : 17; }
      } },
    blueprint: { pal: ['#ffffff', '#cfe2ff', '#8ab2ee', '#5a86d0', '#ffd84a', '#2a5aa8'], ink: '#0a2a6a',
      bg(g, w, h) { grad(g, w, h, [[0, '#0f3c8c'], [1, '#0a2c6c']]); },
      f(x, y, t, A, o, i, j) {
        for (let n = 0; n < GEARS.length; n++) {
          const G = GEARS[n], cx = G[0] < 0 ? A + G[0] : G[0], dx = x - cx, dy = y - G[1], R = G[2];
          if (Math.abs(dx) >= R + .06 || Math.abs(dy) >= R + .06 + o.ch * .5) continue;
          if (Math.abs(dx) < R + .035 && Math.abs(dy) < R + .035) {
            const r = Math.hypot(dx, dy);
            if (r < R + .035) {
              const a = Math.atan2(dy, dx) - t * G[4], p = wrap(a * G[3] / 6.283, 1);
              // Outline of the teeth (rim plus flanks), the inner rim, five spokes and the bore.
              if ((p < .5 ? Math.abs(r - R - .022) : Math.abs(r - R)) < .004 || ((p < .04 || Math.abs(p - .5) < .04) && r > R && r < R + .022)) { o.t = 1; o.c = 0; return; }
              if (Math.abs(r - R * .78) < .004 || Math.abs(r - R * .25) < .004 || Math.abs(r - R * .1) < .004) { o.v = .9; o.c = 1; return; }
              if (r > R * .25 && r < R * .78) for (let s = 0; s < 5; s++) if (Math.abs(Math.sin(a - s * 1.2566)) * r < .005 && Math.cos(a - s * 1.2566) > 0) { o.v = .9; o.c = 1; return; }
            }
          }
          // Dashed centre lines and, on the big gears, a yellow dimension line.
          if ((Math.abs(dy) < o.ch * .3 && Math.abs(dx) < R + .06 || Math.abs(dx) < o.cw * .3 && Math.abs(dy) < R + .06) && wrap(dx + dy, .03) < .018) { o.v = .5; o.c = 3; o.g = Math.abs(dy) < o.ch * .3 ? 3 : 16; return; }
          if (R > .12 && Math.abs(y - (G[1] - R - .06)) < o.ch * .5 && Math.abs(dx) < R) { o.v = .9; o.c = 4; o.g = Math.abs(Math.abs(dx) - R) < o.cw ? 16 : 3; return; }
        }
        if (wrap(x, .25) < o.cw * .5 || wrap(y, .25) < o.ch * .5) { o.v = .35; o.c = 3; o.g = 1; return; }
        if (wrap(x, .05) < o.cw * .5 && wrap(y, .05) < o.ch * .5) { o.v = .3; o.c = 5; o.g = 1; }
      } },
    stainedglass: { pal: ['#141016', '#d8283a', '#2a54d0', '#f0b02a', '#249a58', '#8a34b0', '#4ac4e0', '#fff4d0', '#3a302c', '#5a4c44'], ink: '#0a0806', inkA: .35,
      bg(g, w, h) { grad(g, w, h, [[0, '#1e1814'], [1, '#2a221c']]); },
      f(x, y, t, A, o, i, j) {
        for (let side = 0; side < 2; side++) {
          const cxF = side ? -.17 : .17, w = .13, cx = cxF < 0 ? A + cxF : cxF, dx = x - cx, archY = .14 + w;
          const inside = Math.abs(dx) < w && y < .78 && (y > archY || Math.hypot(dx, y - archY) < w);
          if (inside) {
            const edge = voronoi(x, y, .06); if (edge < .005 || Math.abs(dx) < .004 || Math.abs(y - archY - .2) < .004) { o.t = 1; o.c = 0; return; }
            // A shaft of sun slides across the glass, turning lit panes pale gold.
            o.t = 1; o.c = wrap(x * .7 + y * .5 - t * .04, .6) < .08 && VID > .5 ? 7 : 1 + Math.floor(VID * 6); return;
          }
          if (Math.abs(dx) < w + .02 && y < .8 && (y > archY || Math.hypot(dx, y - archY) < w + .02)) { o.t = 1; o.c = 0; return; }
          if (y > .86 && Math.abs(dx - (y - .86) * .6) < w * 1.2 && hash(i, j) > .5) { voronoi(dx - (y - .86) * .6 + cx, .3 + (y - .86) * 3, .06); o.v = .35; o.c = 1 + Math.floor(VID * 6); o.g = 1; return; }
        }
        if (y > .86) { o.t = 1; o.c = 8; return; }
        // Stone courses around the windows
        const row = Math.floor(y / .06); if (wrap(y, .06) < o.ch * .45 || wrap(x / .14 + (row % 2) * .5, 1) < o.cw / .14 * .45) { o.v = .3; o.c = 9; o.g = 3; }
      } },
    inkwash: { pal: ['#141414', '#383838', '#626262', '#8e8e8e', '#b8b6b0', '#c4302a', '#f6f2e8'], ink: '#f6f2e8', inkA: .25,
      bg(g, w, h) { grad(g, w, h, [[0, '#f3eee2'], [1, '#e9e2d2']]); },
      f(x, y, t, A, o, i, j) {
        if (Math.abs(x - (A - .07)) < .025 && Math.abs(y - .88) < .03) { o.t = 1; o.c = Math.abs(x - (A - .07)) < .012 && Math.abs(y - .88) < .015 && hash(i, j) > .5 ? 6 : 5; return; }
        for (let k = 0; k < 3; k++) { const bx = wrap(t * .012 + k * .05, A + .4) - .2, by = .18 + k * .025 + .01 * Math.sin(t + k); if (Math.abs(x - bx) < o.cw * .5 && Math.abs(y - by) < o.ch * .5) { o.g = Math.sin(t * 4 + k) > 0 ? 12 : 13; o.c = 1; o.v = 1; return; } }
        // A pine branch reaching in from the top-left corner
        { const q = x / .45, by = .05 + .12 * q * q; if (q < 1 && Math.abs(y - by) < .008 + .006 * (1 - q)) { o.t = 1; o.c = 0; return; } if (q < 1 && q > .2 && Math.abs(y - by) < .05 && hash(i, j) > .35) { o.g = y < by ? 18 : 17; o.c = 1; o.v = .9; return; } }
        // Karst towers in washes: ink pools on each ridge and bleeds downward into the mist.
        for (let L = 0; L < 4; L++) {
          let peak = 0; for (let p = 0; p < 5; p++) { const s = .05 + .06 * hash(p, L + 5); peak = Math.max(peak, Math.exp(-(((x - hash(p, L + 1) * A) / s) ** 2)) * (.12 + .18 * hash(p, L + 9))); }
          // Between peaks the layer dissolves into mist instead of drawing a flat ridge.
          if (peak < .03) continue;
          const top = .5 + L * .12 - peak - .02 * fbm(x * 6, L), depth = .08 + peak * .9;
          if (y > top && y < top + depth) { const q = (y - top) / depth, v = (1 - q) ** 1.5 * (.6 + .4 * fbm(x * 12, y * 12 + L)); if (q < .06 || v > .62) { o.t = 1; o.c = q < .06 ? Math.max(0, 3 - L) : 4 - L; return; } if (v > .12) { o.v = v + .15; o.c = 4 - L; return; } }
        }
        // A sampan on still water
        { const dx = x - A * .2, sy = .86; if (Math.abs(dx) < .07 && y > sy && y < sy + .02 - Math.abs(dx) * .15) { o.t = 1; o.c = 0; return; } if (Math.abs(dx - .01) < .008 && y > sy - .035 && y <= sy) { o.t = 1; o.c = 0; return; } if (Math.abs(dx - .01) < .02 && Math.abs(y - sy + .04) < .006) { o.g = 13; o.c = 0; o.v = 1; return; } if (y > sy + .03 && y < sy + .05 && Math.abs(dx) < .1 && Math.sin(x * 60 + t * .5) > .6) { o.g = 14; o.c = 3; o.v = .6; } }
      } },
    glacier: { pal: ['#ffffff', '#dcf4ff', '#aee0f6', '#78c4ea', '#3a92c8', '#1e6496', '#f4fbff', '#8ad0e6'], ink: '#5a8aa8', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#d8ecf8'], [.55, '#f4fafe'], [.7, '#e6f2f8'], [1, '#cfe6f0']]); },
      pre(t, A) { for (let k = 0; k < 20; k++) { PX[k] = A * (.3 + .4 * hash(k, 1)) + .02 * Math.sin(t * .5 + k); PY[k] = wrap(hash(k, 2) + t * (.015 + .015 * hash(k, 3)), 1); } for (let k = 20; k < 30; k++) { PX[k] = A * (.17 + .66 * hash(k, 1)); PZ[k] = wrap(t * .3 + hash(k, 4) * 4, 1.6); } },
      f(x, y, t, A, o, i, j) {
        const ex = (x - A / 2) / (A * .36), ey = (y - .5) / .46, e = ex * ex + ey * ey;
        if (e > 1 || y < .08) {
          // Cave ice: faceted cells that get darker and bluer deeper into the wall.
          const edge = voronoi(x, y, .09), depth = Math.min(1, (Math.sqrt(e) - 1) * 2.2 + (y < .08 ? .5 : 0));
          o.t = 1; o.c = edge < .006 ? (depth > .6 ? 3 : 0) : Math.min(5, 1 + Math.floor(depth * 3 + VID * 2)); return;
        }
        // Icicles hang from the lip of the opening, each letting go of a drop now and then.
        for (let k = 20; k < 30; k++) {
          const ix = PX[k], lip = .5 - .46 * Math.sqrt(Math.max(0, 1 - ((ix - A / 2) / (A * .36)) ** 2)), len = .04 + .08 * hash(k, 6);
          if (y > lip && y < lip + len && Math.abs(x - ix) < .012 * (1 - (y - lip) / len) + o.cw * .3) { o.t = 1; o.c = 2; return; }
          if (PZ[k] < 1 && Math.abs(x - ix) < o.cw * .5 && Math.abs(y - lip - len - PZ[k] * .5) < o.ch * .5) { o.g = 16; o.c = 4; o.v = .9; return; }
        }
        for (let k = 0; k < 20; k++) if (Math.abs(x - PX[k]) < o.cw * .5 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = 6; o.c = 3; o.v = .9; return; }
        if (y > .8) { if (Math.sin(x * 40 + y * 200 - t) > .7) { o.v = .5; o.c = 7; o.g = 14; } else { o.t = 1; o.c = 1; } return; }
        const m = .7 - .12 * tri(x * 2.2 + .3) - .04 * noise(x * 8, 2); if (y > m) { o.t = 1; o.c = y < m + .02 ? 0 : 2; return; }
        if (wrap(x * .8 - y * .6 + t * .02, .25) < .05) { o.v = .3; o.c = 6; o.g = 1; }
      } },
    balloons: { pal: ['#ff7aa8', '#ffe07a', '#7ad0f0', '#8ae0b0', '#ffffff', '#a8745a', '#c8a0f8', '#cfeec0', '#f4ecb0', '#b8e0a8'], ink: '#6a4a3a', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#f2c4dc'], [.5, '#ffe2ee'], [.75, '#fff2e6'], [1, '#eef4dc']]); glow(g, w * .5, h * .74, h * .5, '#fff8e8a0'); },
      pre(t, A) { const X = [.08, .22, .34, -.08, -.22, -.34], C = [[0, 1], [2, 4], [3, 1], [6, 4], [0, 4], [2, 1]]; for (let k = 0; k < 6; k++) { const z = .6 + .4 * hash(k, 5); PX[k] = (X[k] < 0 ? A + X[k] : X[k]) + .02 * Math.sin(t * .2 + k); PY[k] = .65 - wrap(hash(k, 2) + t * (.006 + .006 * z), .8) * .75; PZ[k] = z; NAPC[k] = C[k][0]; NAPF[k] = C[k][1]; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 6; k++) {
          const r = .05 * PZ[k] + .015, dx = x - PX[k], dy = y - PY[k]; if (Math.abs(dx) > r * 1.2 || dy < -r * 1.3 || dy > r * 1.6) continue;
          const rx = dy > 0 ? r * Math.max(.15, 1 - dy / (r * 1.25)) : r;
          if ((dx / rx) ** 2 + (Math.min(0, dy) / (r * 1.15)) ** 2 < 1 && dy < r * 1.1) { o.t = 1; o.c = Math.floor((dx / rx + 1) * 2.5) % 2 ? NAPF[k] : NAPC[k]; return; }
          if (dy > r * 1.32 && dy < r * 1.55 && Math.abs(dx) < r * .2) { o.t = 1; o.c = 5; return; }
          if (dy > r * 1.1 && dy < r * 1.32 && Math.abs(Math.abs(dx) - r * .16) < o.cw * .5) { o.g = 16; o.c = 5; o.v = .8; return; }
        }
        if (y > .75) { const z = (y - .75) / .25, u = (x - A / 2) / (z + .25), row = Math.floor(1 / (z + .12)), col = Math.floor(u * 2.2); if (Math.abs(wrap(u * 2.2, 1) - .5) > .47) { o.g = 16; o.c = 9; o.v = .5; return; } o.t = 1; o.c = 7 + Math.floor(hash(col, row) * 3); return; }
        const m = noise(x * 1.5 - t * .01, y * 6); if (y < .5 && m > .7) { o.v = .5; o.c = 4; o.g = 3; }
      } },
    reef: { pal: ['#ffffff', '#ff7a8a', '#ffb04a', '#a87aff', '#ffe060', '#3a8ad0', '#f6e8c4', '#e0cc9a', '#3ab8b0'], ink: '#4a6a7a', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#6ad4e6'], [.5, '#9ae2ee'], [1, '#c4eeee']]); },
      pre(t, A) { for (let k = 0; k < 12; k++) { const dir = k % 2 ? 1 : -1; PX[k] = wrap(dir * t * (.03 + .03 * hash(k, 1)) + hash(k, 2) * 3, A + .3) - .15; PY[k] = .2 + .55 * hash(k, 3) + .015 * Math.sin(t + k); PZ[k] = dir; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 12; k++) { const dx = (x - PX[k]) * PZ[k], dy = y - PY[k]; if (Math.abs(dy) < .014 && dx > -.04 && dx < .025) { if (dx > -.012 && (dx / .025) ** 2 + (dy / .012) ** 2 < 1) { o.t = 1; o.c = k % 3 ? 4 : 5; return; } if (dx <= -.012 && Math.abs(dy) < (-.012 - dx) * .5) { o.t = 1; o.c = k % 3 ? 2 : 5; return; } } }
        for (let c = 0; c < REEF_CORALS.length; c++) {
          const rc = REEF_CORALS[c], cx = rc[0], X = cx < 0 ? A + cx : cx, q = (.9 - y) / rc[1]; if (q < 0 || q > 1) continue;
          if (Math.abs(x - X) < rc[2] * (1 - q * .6) && fbm(x * 16 + cx * 9, y * 16) > .38 + q * .12) { o.t = 1; o.c = rc[3]; if (q > .85) o.c = 0; return; }
        }
        if (y > .88 + .01 * Math.sin(x * 5)) { o.t = 1; o.c = Math.sin(x * 40 + y * 120) > .6 ? 7 : 6; return; }
        const q = Math.abs(noise(x * 5 + t * .15, y * 5) - noise(x * 5 + 4, y * 5 - t * .12)); if (q < .035) { o.v = .45; o.c = 0; o.g = 14; return; }
        if (hash(i, 7) > .96) { const d = wrap(t * .08 * (1 + hash(i, 2)) + hash(i, 3), 1.1); if (Math.abs(y - 1 + d) < o.ch * .5) { o.g = 15; o.c = 0; o.v = .7; } }
      } },
    popart: { pal: ['#ff2a2a', '#ffe02a', '#2a64ff', '#111111', '#ffffff', '#ff8ac8', '#22c4a0'], ink: '#111111', inkA: .2,
      bg(g, w, h) { grad(g, w, h, [[0, '#fff4d4'], [1, '#ffeec4']]); },
      f(x, y, t, A, o, i, j) {
        // Comic starburst with a heavy black outline and halftone shading
        { const dx = x - A * .2, dy = y - .45, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + t * .05, R = .2 + .08 * tri(a * 12 / 6.283), R2 = .11 + .04 * tri(a * 8 / 6.283 + .5);
          if (Math.abs(r - R) < .01 || Math.abs(r - R2) < .008) { o.t = 1; o.c = 3; return; }
          if (r < R) { o.t = 1; o.c = r < R2 || dotFill(x, y, .035, .35 + .4 * (r - R2) / (R - R2)) ? 0 : 1; return; } }
        // Speech balloon: white fill, black outline, three bold dots and a black tail
        { const cx = A - .26, cy = .34, u = (x - cx) / .2, v = (y - cy) / .13, e = Math.hypot(u, v);
          const ty = (y - cy - .1) / .16, tail = ty > 0 && ty < 1 && x > cx - .05 - ty * .1 - (1 - ty) * 0 && x < cx + .03 - ty * .17;
          if (Math.abs(e - 1) < .06) { o.t = 1; o.c = 3; return; }
          if (e < 1) { o.t = 1; o.c = e < .5 && Math.abs(v) < .25 && (Math.abs(u + .35) < .09 || Math.abs(u) < .09 || Math.abs(u - .35) < .09) ? 3 : 4; return; }
          if (tail) { o.t = 1; o.c = 3; return; } }
        // Ben-Day dots everywhere else, growing toward the bottom
        if (dotFill(x, y, .045, .15 + .6 * y)) { o.t = 1; o.c = hash(i, j) < sat((x - A * .3) / (A * .4)) ? 5 : 2; }
      } },
    cranes: { pal: ['#ffffff', '#f4a6b8', '#d8708e', '#8ac8e0', '#4a8ab0', '#f0d890', '#c8a860', '#d8d0e4', '#c4b4d0', '#f8e4ea', '#e2eef8', '#f6eedc'], ink: '#7a6a7a', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#e6ddf0'], [.6, '#f8ecea'], [1, '#fbf3e6']]); for (let L = 0; L < 2; L++) { g.fillStyle = L ? '#ddd0e4' : '#e8dde8'; g.beginPath(); g.moveTo(0, h); for (let px = 0; px <= w + 4; px += 4) { const x = px / h; g.lineTo(px, (.78 + L * .06 - (.14 - L * .05) * tri(x * (1.3 + L) + L * .4) ** 1.6) * h); } g.lineTo(w, h); g.fill(); } },
      pre(t, A) { for (let k = 0; k < 10; k++) { PX[k] = wrap(hash(k, 1) * (A + .4) + t * (.02 + .015 * hash(k, 2)), A + .4) - .2; PY[k] = .1 + .55 * hash(k, 3) - .02 * Math.sin(t * .3 + k); PZ[k] = Math.sin(t * (2 + hash(k, 4)) + k * 3); } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 10; k++) {
          const s = 1.5 + 1 * hash(k, 5), du = (x - PX[k]) / s, dv = (y - PY[k]) / s, blue = k % 3 === 0; if (Math.abs(du) > .06 || Math.abs(dv) > .06) continue;
          if (Math.abs(du) / .03 + Math.abs(dv) / .01 < 1) { o.t = 1; o.c = blue ? 3 : 1; return; }
          const f = PZ[k], wh = .045 * f; if (Math.abs(wh) > .004 && dv * Math.sign(-wh) > 0 && Math.abs(dv) < Math.abs(wh) && Math.abs(du + .004) < .022 * (1 - Math.abs(dv / wh))) { o.t = 1; o.c = blue ? (du > 0 ? 4 : 3) : (du > 0 ? 2 : 1); return; }
          if (du > .025 && du < .045 && Math.abs(dv + (du - .025) * .9) < .005) { o.g = 17; o.c = blue ? 4 : 2; o.v = .9; return; }
        }
        if (y > .7 && noise(x * 2 + t * .02, y * 9) > .62) { o.v = .45; o.c = 7; o.g = 14; return; }
        const u = x / .22, v = y / .19, fu = u - Math.floor(u), fv = v - Math.floor(v); if (fu < .03 || fv < .035 || Math.abs(fu + fv - 1) < .03) { o.v = .4; o.c = 8; o.g = fu < .03 ? 16 : fv < .035 ? 3 : 17; return; } const fh = hash(Math.floor(u) * 2 + (fu + fv > 1), Math.floor(v)); if (fh > .55) { o.t = 1; o.c = 9 + Math.floor((fh - .55) / .15); }
      } },
    tea: { pal: ['#98a286', '#24201c', '#4a4038', '#6e9a2e', '#c4dc84', '#ece2c8', '#cdbc94', '#e2d2a8', '#a8946a', '#f4bccb', '#e494ac'], ink: '#6a5a40', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#f4f0e2'], [1, '#e6dcc4']]); glow(g, w * .5, h * .3, h * .7, '#fffaf090'); },
      f(x, y, t, A, o, i, j) {
        const cx = A * .22, rim = .6, bot = .82, dx = x - cx;
        if (y > rim && y < bot) { const q = (y - rim) / (bot - rim), w = .15 * Math.sqrt(1 - q * q * .7); if (Math.abs(dx) < w) { o.t = 1; o.c = dx > w * .4 || q > .92 ? 2 : 1; return; } }
        if (Math.abs(y - rim) < .014 && Math.abs(dx) < .15) { o.t = 1; o.c = Math.abs(dx) < .135 ? (noise(x * 40, y * 40 + t * .2) > .55 ? 4 : 3) : 2; return; }
        if (y < rim) { const s = rim - y, xs = cx + .03 * Math.sin(s * 12 - t * 1.4) + .02 * Math.sin(s * 5 + t * .6); if (Math.abs(x - xs) < .015 + s * .1 && s < .5) { const n = noise(x * 18, y * 16 + t * 1.1); if (n > .4 + s * .35) { o.v = .95 * (1 - s / .5); o.c = 0; o.g = n > .6 ? 14 : -1; return; } } }
        // Chasen: a bamboo whisk standing beside the bowl
        { const wdx = x - A * .05; if (y > .55 && y < .7 && Math.abs(wdx) < .013) { o.t = 1; o.c = 7; return; } if (y >= .7 && y < .82) { const q = (y - .7) / .12, ww = .013 + .04 * Math.sin(q * 2.2); if (Math.abs(wdx) < ww) { if (q > .85) { o.t = 1; o.c = 8; } else { o.g = 16; o.c = Math.abs(wdx) > ww * .7 ? 8 : 7; o.v = 1; } return; } } }
        // Mochi on a small plate
        { const px = A - .2, pdx = x - px; for (let m = 0; m < 3; m++) { const mx = px + (m - 1) * .06, my = .76 - (m === 1 ? .03 : 0); if (((x - mx) / .035) ** 2 + ((y - my) / .028) ** 2 < 1) { o.t = 1; o.c = y < my - .01 ? 9 : 10; return; } } if ((pdx / .14) ** 2 + ((y - .8) / .02) ** 2 < 1) { o.t = 1; o.c = 5; return; } }
        if (y > .82) { o.t = 1; o.c = wrap(x, .06) < .006 ? 8 : y > .9 ? 6 : 5; return; }
      } },
    oasis: { pal: ['#fff8dc', '#f6d898', '#e6b866', '#c89040', '#2e7a4e', '#5ab070', '#7a5030', '#3ab8c8', '#a8e8f0', '#8a6040'], ink: '#8a6a40', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#f6d8a0'], [.5, '#fff0d4'], [1, '#f0d8a0']]); glow(g, w - h * .3, h * .2, h * .35, '#fffbe8d0'); },
      f(x, y, t, A, o, i, j) {
        if (y > .55 && y < .72) x += .004 * Math.sin(y * 90 + t * 4);
        for (let q = 0; q < OASIS_PALMS.length; q++) { const P = OASIS_PALMS[q], p = palm(x, y, P[0], P[1], P[2], P[3], t, P[4]); if (p) { o.t = 1; o.c = p === 1 ? 6 : p === 2 ? 4 : 5; return; } }
        if ((x - A * .18) ** 2 / .05 + (y - .85) ** 2 / .0012 < 1) { o.t = 1; o.c = Math.sin(x * 50 + t * 1.5) > .5 ? 8 : 7; return; }
        // A small caravan walking the far ridge
        for (let k = 0; k < 3; k++) { const cx = wrap(A - .1 - t * .006 - k * .07, A + .4) - .2, cy = .66, dx = x - cx, dy = y - cy; if ((dx / .022) ** 2 + (dy / .01) ** 2 < 1 || (Math.abs(dx) < .008 && dy < -.004 && dy > -.017) || (Math.abs(dx + .026) < .005 && dy < 0 && dy > -.022) || (Math.abs(dy - .016) < .008 && (Math.abs(dx - .012 + .004 * Math.sin(t * 3 + k)) < .003 || Math.abs(dx + .012 - .004 * Math.sin(t * 3 + k)) < .003))) { o.t = 1; o.c = 9; return; } }
        const far = .68 - .04 * Math.sin(x * 1.6 + 1) - .02 * noise(x * 4, 3), near = .88 - .05 * Math.sin(x * 2.4 + .3);
        if (y > near) { o.t = 1; o.c = Math.sin(x * 30 + y * 90) > .7 ? 3 : 2; return; }
        if (y > far) { o.t = 1; o.c = 1; return; }
        if (Math.hypot(x - (A - .3), y - .2) < .06) { o.t = 1; o.c = 0; return; }
      } },
    lavender: { pal: ['#b48ae0', '#8a5ac8', '#dcc4f2', '#6a9a4a', '#ffd86a', '#ffe9b0', '#f0c040', '#3a3a2a', '#5a4a7a'], ink: '#5a4a6a', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#ffd8c4'], [.45, '#ffe4d4'], [.56, '#f6d4e6'], [1, '#e8cce8']]); glow(g, w - h * .3, h * .52, h * .4, '#ffe9b0c0'); },
      pre(t, A) { for (let k = 0; k < 6; k++) { PX[k] = (k < 3 ? A * .15 : A * .85) + .08 * Math.sin(t * (.7 + .3 * k) + k); PY[k] = .66 + .1 * hash(k, 1) + .03 * Math.sin(t * (1.3 + .2 * k) + k * 2); } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 6; k++) if (Math.abs(x - PX[k]) < o.cw * .6 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = 15; o.c = Math.sin(t * 20 + k) > 0 ? 6 : 7; o.v = 1; return; }
        const H = .55;
        if (y > H) {
          const z = (y - H) / (1 - H), u = (x - A / 2) / (z + .02), f = wrap(u * 3, 1), sway = .04 * Math.sin(t * 1.2 + y * 12);
          if (Math.abs(f - .5 + sway) < .3) { if (z > .45 && hash(i, j) > .55) { o.g = hash(i, j) > .8 ? 20 : 16; o.c = 2; o.v = 1; return; } o.t = 1; o.c = noise(x * 20, y * 30) > .55 ? 1 : 0; return; }
          o.t = 1; o.c = 3; return;
        }
        { const tx = A * .18, dx = x - tx; if (y > H - .1 && y < H && Math.abs(dx) < .006) { o.t = 1; o.c = 8; return; } if ((dx / .06) ** 2 + ((y - H + .13) / .05) ** 2 < 1 && fbm(x * 18, y * 18) > .35) { o.t = 1; o.c = 8; return; } }
        if (Math.hypot(x - (A - .3), y - H) < .08) { o.t = 1; o.c = y > H - .03 ? 5 : 4; return; }
      } },
    windmills: { pal: ['#f6f6f4', '#ece4d4', '#c8b8a0', '#a85a3a', '#ff5a6a', '#ffd04a', '#ff8ad0', '#6ab04a', '#4a8a3a', '#8ab8e0'], ink: '#6a5a4a', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#aeb4bf'], [.55, '#d9dce2'], [1, '#eeede6']]); },
      f(x, y, t, A, o, i, j) {
        for (let w = 0; w < WINDMILL_TOWERS.length; w++) {
          const W = WINDMILL_TOWERS[w], px = W[0], base = W[1], h = W[2], cx = px < 0 ? A + px : px, top = base - h, dx = x - cx, hub = top - .015;
          if (onBlade(dx, y - hub, t * W[3], 4, h * .75, .018)) { const r = Math.hypot(dx, y - hub); o.t = wrap(r * 45, 1) > .35 ? 1 : 0; o.c = 0; o.v = .9; o.g = 4; return; }
          if (y > top && y < base) { const wd = h * (.12 + .1 * (y - top) / h); if (Math.abs(dx) < wd) { o.t = 1; o.c = dx > wd * .4 ? 2 : 1; if (Math.abs(dx) < wd * .25 && y > base - h * .2) o.c = 3; return; } }
          if (y > top - h * .1 && y <= top && Math.abs(dx) < h * .14 - (top - y) * 1.2) { o.t = 1; o.c = 3; return; }
        }
        if (y > .74) { const z = (y - .74) / .26, row = Math.floor(1 / (z + .1) * 2); if (Math.abs(y - .82 - .01 * Math.sin(x * 4)) < .008) { o.t = 1; o.c = 9; return; } o.t = 1; o.c = TULIP_BANDS[row % 6]; if (o.c !== 7 && o.c !== 8 && hash(i, j) > .7) { o.t = 0; o.g = 15; o.v = 1; } return; }
        if (y > .7 - .03 * Math.sin(x * 1.8)) { o.t = 1; o.c = 8; return; }
        for (let k = 0; k < 4; k++) { const s = .06 + .03 * hash(k, 3), cx = wrap(hash(k, 1) * A + t * .012, A + .4) - .2, cy = .1 + .3 * hash(k, 2); if (cumulus((x - cx) / s, (y - cy) / s, k + 3)) { o.t = 1; o.c = 0; return; } }
      } },
    island: { pal: ['#ffffff', '#3ac0d0', '#1a8ab0', '#f6e2a8', '#2a8a4a', '#5ab060', '#8a5a30', '#fff0a0', '#5a6a7a', '#7ad8e0'], ink: '#4a6a7a', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#7ccaf0'], [.57, '#c8ecf8'], [.58, '#5ad0dc'], [1, '#2aa0c0']]); glow(g, w - h * .3, h * .18, h * .3, '#fffbe0c0'); },
      pre(t, A) { for (let k = 0; k < 5; k++) { PX[k] = wrap(hash(k, 1) * A + t * (.02 + .02 * hash(k, 2)), A + .2) - .1; PY[k] = .15 + .25 * hash(k, 3) + .02 * Math.sin(t + k); PZ[k] = Math.sin(t * 5 + k * 2) > 0 ? 12 : 13; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 5; k++) if (Math.abs(x - PX[k]) < o.cw * .6 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = PZ[k]; o.c = 8; o.v = 1; return; }
        for (let isl = 0; isl < 2; isl++) {
          const cx = isl ? A - .14 : A * .16, cy = isl ? .63 : .66, rx = isl ? .12 : .22, palms = cx < A / 2 ? ISLAND_PALMS_L : ISLAND_PALMS_R;
          for (let q = 0; q < palms.length; q++) { const P = palms[q], p = palm(x, y, cx + P[0], cy - .01, P[1], P[2], t, P[3]); if (p) { o.t = 1; o.c = p === 1 ? 6 : p === 2 ? 4 : 5; return; } }
          const u = (x - cx) / rx, v = (y - cy) / .04; if (u * u + v * v < 1 && v > -1) { o.t = 1; o.c = 3; return; }
          if (u * u + v * v < 1.6 && y > cy) { o.v = .6 + .3 * Math.sin(t * 2 + x * 30); o.c = 0; o.g = 14; return; }
        }
        if (y > .58) { const z = (y - .58) / .42; if (Math.sin(x * (20 / (z + .2)) + t * .8 + y * 60) > .85 - z * .1) { o.v = .4 + .4 * z; o.c = z > .5 ? 9 : 0; o.g = 14; } return; }
        if (Math.hypot(x - (A - .3), y - .18) < .05) { o.t = 1; o.c = 7; return; }
        { const m = noise(x * 1.6 - t * .01, y * 7); if (y < .45 && m > .72) { o.v = .55; o.c = 0; o.g = 3; } }
      } },
    opart: { pal: ['#121212', '#444444', '#e23a3a'], ink: '#f6f6f2', inkA: .15,
      bg(g, w, h) { grad(g, w, h, [[0, '#f7f7f3'], [1, '#efefea']]); },
      f(x, y, t, A, o, i, j) {
        // Two sets of rings slide past each other; their interference makes the moire.
        const d1 = Math.hypot(x - A * (.22 + .03 * Math.sin(t * .1)), y - .5), d2 = Math.hypot(x - A * (.78 - .03 * Math.sin(t * .1)), y - .5);
        if (d1 < .015 || d2 < .015) { o.t = 1; o.c = 2; return; }
        const s = Math.sin(d1 * 70 - t * .6) + Math.sin(d2 * 70 + t * .6);
        if (s > .9) { o.t = 1; o.c = 0; return; } if (s > .3) { o.v = .7; o.c = 1; }
      } },
    zen: { pal: ['#f6efe4', '#d8ccb8', '#8a8478', '#625c50', '#5a8a4a', '#7aa860', '#e8a0b0', '#c4b8a2'], ink: '#6a6050', inkA: .3,
      bg(g, w, h) { grad(g, w, h, [[0, '#f4ece0'], [1, '#ece2d2']]); },
      pre(t, A) { for (let k = 0; k < 12; k++) { PX[k] = wrap(hash(k, 1) * A + t * .012 + .03 * Math.sin(t * .6 + k), A + .1) - .05; PY[k] = wrap(hash(k, 2) + t * (.012 + .01 * hash(k, 3)), 1.1) - .05; PZ[k] = Math.floor(t * 1.5 + k) % 4; } },
      f(x, y, t, A, o, i, j) {
        for (let k = 0; k < 12; k++) if (Math.abs(x - PX[k]) < o.cw * .55 && Math.abs(y - PY[k]) < o.ch * .5) { o.g = [20, 21, 17, 18][PZ[k]]; o.c = 6; o.v = 1; return; }
        let dmin = 9;
        for (let z = 0; z < ZEN_STONES.length; z++) {
          const S = ZEN_STONES[z], cx = S[0], cy = S[1], r = S[2], X = cx < 0 ? A + cx : cx, d = Math.hypot(x - X, (y - cy) * 1.4) - r;
          if (d < 0) { o.t = 1; o.c = fbm(x * 14, y * 14) > .55 + (y - cy) * 4 ? (noise(x * 30, y * 30) > .5 ? 5 : 4) : (x - X > r * .2 ? 3 : 2); return; }
          dmin = Math.min(dmin, d);
        }
        // Raked sand: rings around each stone, straight furrows everywhere else.
        const s = dmin < .16 ? Math.sin(dmin * 80) : Math.sin(y * 95 + .5 * Math.sin(x * 2));
        if (s > .55) { o.v = .55; o.c = s > .85 ? 7 : 1; o.g = dmin < .16 ? 14 : 3; }
      } }
  };

  const cache = new WeakMap(), atlases = new Map(), MAX_ATLASES = 32, o = { v: 0, c: 0, t: 0, g: -1, cw: 0, ch: 0, e: 0, p: 0 }, ALPHA = [.45, .65, .85, 1], DIM = [.22, .5, .66, 1], TG = [2, 2, 7, 7, 9, 10, 1, 8];
  function atlasFor(id, sc, theme, aw, ah, glyphs = 'ascii') {
    const ch = GLYPHS[glyphs] || CH, key = id + '|' + glyphs + '|' + aw + '|' + ah;
    let a = atlases.get(key);
    if (a) { atlases.delete(key); atlases.set(key, a); return a; }
    if (atlases.size >= MAX_ATLASES) atlases.delete(atlases.keys().next().value);
    a = document.createElement('canvas'); a.width = ch.length * aw; a.height = (sc.pal.length + 1) * ah;
    const g = a.getContext('2d'); g.font = `${Math.max(4, Math.round(ah * .74))}px "SF Mono", Menlo, Monaco, Consolas, "Cascadia Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...sc.pal, sc.ink || theme.glyph].forEach((color, r) => { g.fillStyle = color; for (let c = 1; c < ch.length; c++) g.fillText(ch[c], c * aw + aw / 2, r * ah + ah * .54); });
    atlases.set(key, a); return a;
  }
  function background(w, h, theme, sc, k, cw, ch) {
    const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
    const g = c.getContext('2d'); g.scale(k, k);
    if (sc.bg) sc.bg(g, w, h, theme); else grad(g, w, h, [[0, theme.sky], [1, theme.floor]]);
    // Side light bands from the reference, then its faint character grid, stronger toward the edges.
    const beam = (x, bw, a) => { const b = g.createLinearGradient(x, 0, x + bw, 0), hex = Math.round(a * 255).toString(16).padStart(2, '0'); b.addColorStop(0, theme.beam + '00'); b.addColorStop(.4, theme.beam + hex); b.addColorStop(.6, theme.beam + hex); b.addColorStop(1, theme.beam + '00'); g.fillStyle = b; g.fillRect(x, 0, bw, h); };
    const a = theme.light ? .3 : .16; beam(-w * .1, w * .28, a); beam(w * .82, w * .28, a);
    if (ch >= 8) {
      g.strokeStyle = theme.light ? '#ffffff' : theme.beam; g.lineWidth = 1 / k;
      for (let x = 0; x < w; x += cw) { g.globalAlpha = .025 + .06 * Math.min(1, Math.abs(x - w / 2) / (w / 2)) ** 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.globalAlpha = .022; for (let y = 0; y < h; y += ch) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    }
    return c;
  }
  const pocketAnimals = (() => {
    const TAU = Math.PI * 2;
    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
    const rand = (lo, hi) => lo + Math.random() * (hi - lo);
    const frac = (x) => x - Math.floor(x);
    const lerp = (a, b, t) => a + (b - a) * t;
    const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
    const angleDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
    const hash3 = (x, y, z) => {
      let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1442695041);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const INK_SCALE = 0, INK_DARK = 1, INK_SPOT = 2, INK_SHIMMER = 3, INK_GLASS = 4, INK_GLOW = 5, INK_BODY = 6, INK_LIT = 7;
    function setInk(out, r, g, b, kind = INK_SCALE, glyphs = null) {
      out.r = r; out.g = g; out.b = b; out.kind = kind; out.glyphs = glyphs;
      return true;
    }
    const SHARED_TUNING = {
      density: 1, corner: false, direction: 49, speed: 1, sway: 0.04, spread: 0.06, size: 1,
      farthest: 0.45, farBias: 1.6, grip: 2, separation: 300, hueShift: 0, shimmer: 0.3,
      sparkle: 0.12, fog: 0.75, trail: 1, trailFade: 1.3, grid: 1.05, detail: 1.3
    };
    const seg = { t: 0 };
    function toSegment(px, py, ax, ay, bx, by) {
      const sx = bx - ax, sy = by - ay;
      const t = clamp(((px - ax) * sx + (py - ay) * sy) / (sx * sx + sy * sy || 1), 0, 1);
      seg.t = t;
      return Math.hypot(px - ax - sx * t, py - ay - sy * t);
    }
    function inEllipse(u, v, cu, cv, a, b) {
      const x = (u - cu) / a, y = (v - cv) / b;
      return x * x + y * y <= 1;
    }
    function spotted(u, v, cell, radius, seed) {
      const gu = u / cell, gv = v / cell, cu = Math.floor(gu), cv = Math.floor(gv);
      const jx = 0.25 + 0.5 * hash3(cu, cv, seed), jy = 0.25 + 0.5 * hash3(cu, cv, seed + 11);
      const r = (radius / cell) * (0.6 + 0.6 * hash3(cu, cv, seed + 23));
      return (gu - cu - jx) ** 2 + (gv - cv - jy) ** 2 < r * r;
    }
    function lineGlyph(angle) {
      let a = angle % Math.PI;
      if (a < 0) a += Math.PI;
      return a < Math.PI / 8 || a >= (7 * Math.PI) / 8 ? '-' : a < (3 * Math.PI) / 8 ? '\\' : a < (5 * Math.PI) / 8 ? '|' : '/';
    }

    // 1. Koi
    const koi = (() => {
      const NODES = 14, PELLET_LIFE = 14;
      const WHITE = [244, 240, 230], RED = [222, 66, 40], BLACK = [34, 34, 40], GOLD = [238, 182, 64], ORANGE = [236, 124, 44], FIN = [236, 226, 214];
      const FOOD = [232, 178, 104], EYE = [14, 12, 16], GLINT = [255, 252, 246];
      const VARIETIES = ['kohaku', 'sanke', 'showa', 'ogon', 'chagoi'];
      const DEFAULTS = { ...SHARED_TUNING, fog: 0.64, density: 1.6, speed: 1.5, spread: 0, sway: 0, farthest: 0.33, farBias: 1.3, grip: 2.65, separation: 780, trail: 4, trailFade: 0.4, shimmer: 0.35, sparkle: 0.08, meander: 0.4, foodRange: 220, tailBeat: 1 };
      const halfWidth = (s) => s < 0.12 ? 0.1 * Math.pow(Math.sin(((s / 0.12) * Math.PI) / 2), 0.6) : s < 0.35 ? 0.1 + 0.016 * Math.sin(((s - 0.12) / 0.23) * (Math.PI / 2)) : s < 0.82 ? 0.116 - 0.088 * smoothstep(0.35, 0.82, s) : 0.028 + ((s - 0.82) / 0.18) * 0.1;
      const blotch = (s, a, seed) => Math.sin(s * 11 + seed) * Math.cos(a * 22 + seed * 1.3) + 0.6 * Math.sin(s * 23 + a * 15 + seed * 2.1) + 0.35 * Math.sin(s * 5 - seed * 0.7);
      const pantries = new WeakMap();
      const pantry = (fl) => { let f = pantries.get(fl); if (!f) pantries.set(fl, (f = [])); return f; };
      let pull = 0;
      function nearestFood(f, fl, range) {
        let best = null, bestD = range;
        for (const p of pantry(fl)) { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < bestD) { bestD = d; best = p; } }
        pull = best ? 1 - bestD / range : 0; return best;
      }
      function drawKoiFish(f, pen, flock) {
        const k = flock.tuning, L = f.span, n = f.nodes, out = pen.ink, variety = VARIETIES[f.variety], seed = f.id * 1.37;
        const white = pen.theme === 'light' ? [222, 217, 206] : WHITE, fin = pen.theme === 'light' ? [206, 196, 182] : FIN;
        const spine = new Float32Array(NODES * 2), arc = new Float32Array(NODES);
        for (let i = 0; i < NODES; i++) {
          const s = i / (NODES - 1), a = Math.max(0, i - 1), b = Math.min(NODES - 1, i + 1);
          let tx = n[a * 2] - n[b * 2], ty = n[a * 2 + 1] - n[b * 2 + 1];
          const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
          const off = L * 0.06 * Math.pow(s, 1.6) * Math.sin(f.phase - s * 4.5) * Math.min(1.5, k.tailBeat);
          spine[i * 2] = n[i * 2] - ty * off; spine[i * 2 + 1] = n[i * 2 + 1] + tx * off;
          if (i > 0) arc[i] = arc[i - 1] + Math.hypot(spine[i * 2] - spine[i * 2 - 2], spine[i * 2 + 1] - spine[i * 2 - 1]);
        }
        const total = arc[NODES - 1] || 1, mid = (NODES / 2) | 0;
        const pose = { x: spine[mid * 2], y: spine[mid * 2 + 1], heading: f.heading, span: L, depth: f.depth, id: f.id };
        const finBeat = 0.8 + 0.2 * Math.sin(f.phase * 0.7);
        pen.shape(pose, 0.72, (_u, _v, px, py) => {
          let best = Infinity, s = 0, a = 0, past = 0;
          for (let i = 0; i < NODES - 1; i++) {
            const ax = spine[i * 2], ay = spine[i * 2 + 1], sx = spine[i * 2 + 2] - ax, sy = spine[i * 2 + 3] - ay;
            const len2 = sx * sx + sy * sy || 1, raw = ((px - ax) * sx + (py - ay) * sy) / len2, q = clamp(raw, 0, 1), sl = Math.sqrt(len2);
            if (i === NODES - 2 && raw > 1) {
              const across = Math.abs(sx * (py - ay) - sy * (px - ax)) / sl;
              if (across * across < best) { best = across * across; s = 1; past = ((raw - 1) * sl) / L; a = (across / L) * (sx * (py - ay) - sy * (px - ax) >= 0 ? 1 : -1); }
              continue;
            }
            const d2 = (px - ax - sx * q) ** 2 + (py - ay - sy * q) ** 2;
            if (d2 < best) { best = d2; s = (arc[i] + q * sl) / total; a = (Math.sqrt(d2) / L) * (sx * (py - ay) - sy * (px - ax) >= 0 ? 1 : -1); past = 0; }
          }
          const aa = Math.abs(a), w = halfWidth(s);
          out.au = s; out.av = a;
          if (past > 0) return false;
          const pect = s > 0.17 && s < 0.34 && aa < w + 0.1 * finBeat * Math.sin(((s - 0.17) / 0.17) * Math.PI);
          const pelvic = s > 0.48 && s < 0.6 && aa < w + 0.05 * Math.sin(((s - 0.48) / 0.12) * Math.PI);
          if (aa > w) return (pect || pelvic) && setInk(out, fin[0], fin[1], fin[2], INK_GLASS, '-=');
          if (s > 0.82) {
            if (s > 0.93 && aa < ((s - 0.93) / 0.07) * 0.06) return false;
            return setInk(out, fin[0], fin[1], fin[2], INK_GLASS, s > 0.9 ? '/\\' : '=');
          }
          const patch = blotch(s, a, seed) > 0.25, across = aa / w;
          switch (variety) {
            case 'kohaku': return patch && s < 0.8 ? setInk(out, RED[0], RED[1], RED[2]) : setInk(out, white[0], white[1], white[2]);
            case 'sanke':
              if (hash3(Math.round(s * 30), Math.round(a * 60), f.id) > 0.9 && s > 0.15) return setInk(out, BLACK[0], BLACK[1], BLACK[2], INK_DARK);
              return patch && s < 0.8 ? setInk(out, RED[0], RED[1], RED[2]) : setInk(out, white[0], white[1], white[2]);
            case 'showa':
              if (blotch(s, a, seed + 4) > 0.55) return setInk(out, white[0], white[1], white[2]);
              return patch ? setInk(out, RED[0], RED[1], RED[2]) : setInk(out, BLACK[0], BLACK[1], BLACK[2], INK_DARK, '%#');
            case 'ogon': return setInk(out, GOLD[0], GOLD[1], GOLD[2], INK_SHIMMER);
            default: return setInk(out, ORANGE[0] * (1 - 0.15 * across), ORANGE[1] * (1 - 0.15 * across), ORANGE[2], INK_SHIMMER);
          }
        });
        const across = halfWidth(0.09) * 0.55 * L;
        if (2 * across >= pen.cw) {
          const along = 0.09 * total;
          let i = 0; while (i < NODES - 2 && arc[i + 1] < along) i++;
          const sl = arc[i + 1] - arc[i] || 1, q = (along - arc[i]) / sl;
          const dx = (spine[i * 2 + 2] - spine[i * 2]) / sl, dy = (spine[i * 2 + 3] - spine[i * 2 + 1]) / sl;
          const hx = spine[i * 2] + dx * q * sl, hy = spine[i * 2 + 1] + dy * q * sl;
          for (const side of [-1, 1]) pen.spot(hx - dy * across * side, hy + dx * across * side, '●', GLINT, EYE, f.depth);
        }
        pen.shed(spine[(NODES - 2) * 2], spine[(NODES - 2) * 2 + 1], 0.02 * f.depth);
      }
      return {
        defaults: DEFAULTS, area: 75000, scale: 1.15, speed: 50,
        trail: { light: [90, 140, 190], dark: [110, 170, 220] },
        create: c => ({ ...c, nodes: new Float32Array(NODES * 2), phase: rand(0, TAU), variety: Math.floor(hash3(c.id, 7, 3) * VARIETIES.length) }),
        enter(f) { const seg = f.span / (NODES - 1); for (let k = 0; k < NODES; k++) { f.nodes[k * 2] = f.x - Math.cos(f.heading) * seg * k; f.nodes[k * 2 + 1] = f.y - Math.sin(f.heading) * seg * k; } },
        prepare(flock, dt) {
          const food = pantry(flock);
          for (const p of food) { p.vx *= Math.exp(-dt * 0.8); p.vy *= Math.exp(-dt * 0.8); p.x += p.vx * dt; p.y += p.vy * dt; }
          const t = flock.time;
          for (let i = food.length - 1; i >= 0; i--) if (t - food[i].born > PELLET_LIFE) food.splice(i, 1);
        },
        tap(x, y, flock) {
          const food = pantry(flock), n = 7 + Math.floor(Math.random() * 5);
          for (let i = 0; i < n; i++) {
            const a = rand(0, TAU), r = 70 * Math.sqrt(Math.random());
            const p = { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * rand(4, 14), vy: Math.sin(a) * rand(4, 14), born: flock.time };
            food.push(p); flock.events.push({ x: p.x, y: p.y, radius: 1, amount: 0.5 });
          }
          if (food.length > 60) food.splice(0, food.length - 60);
        },
        update(f, flock, dt) {
          const k = flock.tuning, t = flock.time, meal = nearestFood(f, flock, k.foodRange), hunger = meal ? 0.25 + 0.75 * pull : 0;
          let want = meal ? Math.atan2(meal.y - f.y, meal.x - f.x) : flock.heading + f.bias * k.spread + k.meander * 0.6 * Math.sin(t * 0.35 + f.id * 1.7);
          const acc = flock.begin(); flock.separate(f, k.separation, 0.5);
          if (acc.x || acc.y) { const cr = flock.cruise(f); want = Math.atan2(Math.sin(want) * cr + acc.y * 0.3, Math.cos(want) * cr + acc.x * 0.3); }
          const turn = lerp(0.9 * k.grip, 2.6, hunger) * dt;
          f.heading += clamp(angleDiff(f.heading, want), -turn, turn);
          const spd = flock.cruise(f) * lerp(0.85 + 0.25 * Math.sin(t * 0.5 + f.id), 1.8, hunger);
          f.vx = Math.cos(f.heading) * spd; f.vy = Math.sin(f.heading) * spd; f.x += f.vx * dt; f.y += f.vy * dt;
          f.phase += dt * (2 + spd / 25) * k.tailBeat;
          const n = f.nodes, segLen = f.span / (NODES - 1); n[0] = f.x; n[1] = f.y; let prev = f.heading + Math.PI;
          for (let i = 1; i < NODES; i++) {
            let a = Math.atan2(n[i * 2 + 1] - n[i * 2 - 1], n[i * 2] - n[i * 2 - 2]);
            a = prev + clamp(angleDiff(prev, a), -0.22, 0.22);
            n[i * 2] = n[i * 2 - 2] + Math.cos(a) * segLen; n[i * 2 + 1] = n[i * 2 - 1] + Math.sin(a) * segLen; prev = a;
          }
          if (meal && Math.hypot(meal.x - f.x, meal.y - f.y) < f.span * 0.1 + 6) {
            const food = pantry(flock); food.splice(food.indexOf(meal), 1); flock.events.push({ x: meal.x, y: meal.y, radius: 1, amount: 0.7 });
          }
          if (flock.passed(f, f.span * 1.3)) flock.reenter(f);
        },
        drawAll(flock, pen) {
          const t = flock.time;
          for (const p of pantry(flock)) { const age = (t - p.born) / PELLET_LIFE; pen.dot(p.x, p.y, age < 0.7 ? 'o' : '.', FOOD, 1, Math.min(0.9, Math.max(0, age - 0.5) * 1.6)); }
          for (const f of flock.creatures) drawKoiFish(f, pen, flock);
        }
      };
    })();

    // 2. Butterflies
    const butterflies = (() => {
      const FORE = { from: -0.3, to: 1.0, reach: 0.56, peak: 0.55, round: 0.5, scallop: 0 };
      const HIND = { from: -1.45, to: 0.15, reach: 0.44, peak: 0.48, round: 0.42, scallop: 0.04 };
      const FORE_ROOT = 0.06, HIND_ROOT = -0.02, BODY = [30, 30, 42], FLAP_HZ = 2.6, GLIDE = 0.35, FLUTTER = 1.3;
      function lobeReach(l, phi, t = (phi - l.from) / (l.to - l.from)) {
        if (t <= 0 || t >= 1) return 0;
        const s = t < l.peak ? (t / l.peak) * 0.5 : 0.5 + ((t - l.peak) / (1 - l.peak)) * 0.5;
        const R = l.reach * Math.pow(Math.sin(Math.PI * s), l.round);
        return l.scallop ? R * (1 - l.scallop * (0.5 + 0.5 * Math.cos(t * Math.PI * 14))) : R;
      }
      function bodyHalfWidth(u) {
        if (u > 0.17 || u < -0.32) return 0;
        if (u > 0.11) return Math.sqrt(Math.max(0, 0.03 * 0.03 - (u - 0.14) ** 2));
        if (u > -0.04) return 0.034;
        return 0.03 * (1 - 0.6 * ((-0.04 - u) / 0.28));
      }
      const lobe = { t: 0, r: 0 };
      function inLobe(l, du, vw) {
        const phi = Math.atan2(du, vw), t = (phi - l.from) / (l.to - l.from), R = lobeReach(l, phi, t), r = Math.hypot(du, vw);
        if (r > R) return false;
        lobe.t = t; lobe.r = r / R; return true;
      }
      return {
        defaults: { ...SHARED_TUNING, density: 1.05, speed: 1.05, sway: 0, spread: 0, size: 1.25, farthest: 0.18, farBias: 1.7, grip: 5, separation: 700, trail: 1.55, trailFade: 0.15, flutter: 0, glide: 2.75, flapRate: 1 },
        area: 48000, scale: 1, speed: 90,
        trail: { light: [70, 118, 226], dark: [96, 156, 255] },
        create: c => ({ ...c, phase: rand(0, TAU), open: 1, glide: 0, glideUntil: 0, flutterX: 0, flutterY: 0 }),
        enter(b) { b.flutterX = 0; b.flutterY = 0; },
        update(b, flock, dt) {
          const k = flock.tuning, t = flock.time, cruise = flock.cruise(b), acc = flock.begin();
          flock.steer(b, flock.heading + b.bias * k.spread, cruise, k.grip);
          const kick = Math.sqrt(dt) * 520 * FLUTTER * k.flutter * (1 - 0.8 * b.glide) * (0.5 + 0.5 * b.depth);
          b.flutterX += -b.flutterX * 3 * dt + (Math.random() * 2 - 1) * kick;
          b.flutterY += -b.flutterY * 3 * dt + (Math.random() * 2 - 1) * kick;
          acc.x += b.flutterX; acc.y += b.flutterY;
          const down = Math.max(0, -Math.sin(b.phase)) * (1 - b.glide);
          acc.x += Math.cos(b.heading) * down * cruise * 1.4; acc.y += Math.sin(b.heading) * down * cruise * 1.4;
          flock.separate(b);
          const speed = flock.move(b, dt, cruise * 2.2);
          if (flock.passed(b)) flock.reenter(b);
          if (speed > 12) flock.face(b, dt);
          if (b.glide < 0.5 && t > b.glideUntil && speed > cruise * 0.5 && Math.random() < GLIDE * k.glide * dt) b.glideUntil = t + rand(0.5, 1.4);
          b.glide += ((t < b.glideUntil ? 1 : 0) - b.glide) * Math.min(1, dt * 6);
          const urgency = clamp(speed / (cruise * 2), 0, 1);
          b.phase += dt * TAU * FLAP_HZ * k.flapRate * (0.8 + 0.6 * urgency) * (1 - 0.9 * b.glide);
          const beat = Math.pow(0.5 + 0.5 * Math.cos(b.phase), 0.8);
          b.open = 0.1 + 0.9 * (beat * (1 - b.glide) + 0.96 * b.glide);
        },
        startle(b, dx, dy, strength, flock) {
          const k = strength * 420 * b.depth; b.vx += dx * k; b.vy += dy * k;
          b.startledUntil = flock.time + rand(0.6, 1.2); b.glideUntil = 0;
        },
        draw(b, pen) {
          const S = b.span, open = Math.max(0.08, b.open), ink$ = pen.ink;
          const pose = { x: b.x, y: b.y, heading: b.heading + 0.06 * Math.sin(b.phase), span: S, depth: b.depth, id: b.id };
          const minBody = pen.cw * 0.4;
          pen.shape(pose, 0.75, (u, v) => {
            const av = Math.abs(v), bw = bodyHalfWidth(u);
            if (bw > 0 && av * S <= Math.max(bw * S, minBody)) return setInk(ink$, BODY[0], BODY[1], BODY[2], INK_BODY);
            const vw = av / open; let part;
            if (inLobe(FORE, u - FORE_ROOT, vw)) part = 0;
            else if (inLobe(HIND, u - HIND_ROOT, vw)) part = 1;
            else return false;
            const { t, r } = lobe;
            if (r > 0.86) {
              if (part === 0 && r < 0.95 && Math.abs(frac(t * 5) - 0.5) < 0.14) setInk(ink$, 236, 240, 255, INK_SPOT);
              else setInk(ink$, 22, 28, 62, INK_DARK);
            } else if (r < 0.08) setInk(ink$, 26, 44, 110, INK_DARK);
            else if (part === 0 && t > 0.9) setInk(ink$, 30, 50, 120, INK_DARK);
            else setInk(ink$, 50 + 70 * r, 135 + 60 * r, 255, INK_SHIMMER);
            return true;
          }, { light: 0.6 + 0.4 * b.open, tilt: b.open * 3 });
          const sway = 0.012 * Math.sin(pen.t * 3 + b.id);
          for (const side of [-1, 1]) pen.lineBody(pose, 0.16, 0.012 * side, 0.37 + sway, (0.12 + sway) * side, pen.contrast, S > 120 ? 'o' : undefined);
          const stroke = Math.max(0, -Math.sin(b.phase)) * (1 - b.glide), phi = FORE.from + (FORE.to - FORE.from) * FORE.peak;
          const tipU = FORE_ROOT + Math.sin(phi) * FORE.reach * 0.95, tipV = Math.cos(phi) * FORE.reach * 0.95 * b.open, at = { x: 0, y: 0 };
          for (const side of [-1, 1]) { pen.toWorld(pose, tipU, tipV * side, at); pen.shed(at.x, at.y, (0.02 + 0.1 * stroke) * b.depth); }
        }
      };
    })();

    // 3. Jellyfish
    const jellyfish = (() => {
      const CROWN = [255, 168, 230], BODY = [232, 56, 182], RIM = [255, 200, 240], LOBES = [255, 214, 244], DOTS = [255, 240, 250];
      const FRILL = [255, 214, 240], CORE = [204, 56, 172], TENTACLE = [232, 100, 204], SNOW = [255, 170, 226];
      const SNOW_AREA = 6000, at = { x: 0, y: 0 }, bt = { x: 0, y: 0 };
      const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
      const pulseGlow = (j) => { const p = frac(j.phase / TAU); return p < 0.16 ? smoothstep(0, 0.16, p) : Math.exp(-(p - 0.16) * 4.5); };
      function drawJelly(j, pen, flock) {
        const k = flock.tuning, S = j.span, sq = j.squeeze, t = pen.t, pose = { x: j.x, y: j.y, heading: j.heading, span: S, depth: j.depth, id: j.id };
        const len = k.tentacles, base = pen.fogFor(j.depth), a = 0.32 * (1 + 0.14 * sq), b = 0.3 * (1 - 0.2 * sq), u0 = -0.04;
        const sway = clamp(-j.turn * 0.5, -0.5, 0.5), flash = pulseGlow(j) * k.pulseGlow;
        for (let n = 0; n < 8; n++) {
          const v0 = (n / 7 - 0.5) * 2 * b * 0.6; let pu = u0 - 0.02, pv = v0; const segs = 14, length = 1.5 * len * (0.75 + 0.35 * hash3(j.id, n, 4));
          for (let i = 1; i <= segs; i++) {
            const f = i / segs, u = u0 - 0.02 - f * length * (1 - 0.12 * sq), v = v0 * (1 - 0.3 * f) + 0.04 * Math.sin(j.phase - f * 3.5 + n * 1.3) * f + sway * f * f * 0.4;
            pen.toWorld(pose, pu, pv, at); pen.toWorld(pose, u, v, bt);
            pen.line(at.x, at.y, bt.x, bt.y, TENTACLE, j.depth, undefined, Math.min(0.95, base + 0.45 + 0.35 * f));
            pu = u; pv = v;
          }
        }
        for (let n = 0; n < 4; n++) {
          const v0 = (n / 3 - 0.5) * 0.11, segs = 26, length = 1.05 * len * (0.8 + 0.3 * hash3(j.id, n, 7));
          for (let i = 1; i <= segs; i++) {
            const f = i / segs, u = u0 - f * length, v = v0 * (1 - 0.4 * f) + 0.05 * Math.sin(j.phase * 0.9 - f * 4.5 + n * 1.7) * f + sway * f * 0.25;
            const w = 0.055 * (1 - 0.5 * f) * Math.cos(f * 9 + n * 1.3 + t * 0.6), fog = Math.min(0.95, base + 0.3 * f);
            pen.toWorld(pose, u, v, at); pen.dot(at.x, at.y, i % 3 ? ':' : '|', CORE, j.depth, Math.min(0.95, fog + 0.15));
            for (const side of [-1, 1]) { pen.toWorld(pose, u, v + w * side, at); pen.dot(at.x, at.y, '{}~§'[(i + n + (side > 0 ? 1 : 0)) % 4], FRILL, j.depth, fog); }
          }
          pen.toWorld(pose, u0 - length, v0, at); pen.shed(at.x, at.y, 0.015 * j.depth);
        }
        const out = pen.ink, h = 1.3 * (1 + 0.18 * flash);
        pen.shape(pose, 0.32 * h + 0.1, (u, v) => { const r = Math.hypot((u - u0) / (a * h), v / (b * h)); return r < 1 && u > u0 - 0.08 && setInk(out, RIM[0], RIM[1], RIM[2], INK_GLOW, '.'); }, { fog: clamp(base + 0.55 - 0.3 * flash, 0, 0.95) });
        pen.shape(pose, 0.42, (u, v) => {
          const du = (u - u0) / a, dv = v / b, r2 = du * du + dv * dv, margin = u0 - 0.04 * dv * dv;
          if (r2 > 1 || u < margin) {
            if (Math.abs(dv) > 1 || u > margin || u < margin - 0.04) return false;
            const l = 0.04 * Math.sin(frac((dv + 1) * 5.5) * Math.PI);
            return u > margin - l && setInk(out, LOBES[0], LOBES[1], LOBES[2], INK_LIT, 'o');
          }
          const r = Math.sqrt(r2);
          if (r > 0.88) return setInk(out, RIM[0], RIM[1], RIM[2], INK_LIT, ':;');
          const th = Math.atan2(dv, du);
          if (du > 0.3) {
            const gu = Math.round(du * 11), gv = Math.round(dv * 13);
            if (Math.hypot(du * 11 - gu, dv * 13 - gv) < 0.32 && hash3(gu, gv, j.id) > 0.45) return setInk(out, DOTS[0], DOTS[1], DOTS[2], INK_LIT, ".'");
          }
          if (r > 0.35 && frac((th / Math.PI) * 6) < 0.1) return setInk(out, RIM[0], RIM[1], RIM[2], INK_LIT, '|');
          const glow = 0.75 + 0.25 * Math.max(clamp(du, 0, 1), r * r), c = mix(BODY, CROWN, clamp(du, 0, 1) * 0.8);
          return setInk(out, c[0] * glow, c[1] * glow, c[2] * glow, INK_LIT, ' .');
        }, { light: (0.92 + 0.18 * sq) * (1 + 0.6 * flash) });
      }
      return {
        defaults: { ...SHARED_TUNING, speed: 1.05, sway: 0.04, spread: 0.08, farthest: 0.3, farBias: 1.4, grip: 1.4, trail: 0.8, trailFade: 0.6, sparkle: 0.1, pulseRate: 1, pulsePower: 1, pulseGlow: 1, tentacles: 1 },
        area: 95000, scale: 1.6, speed: 55,
        trail: { light: [200, 80, 170], dark: [255, 130, 214] },
        create: c => ({ ...c, phase: rand(0, TAU), squeeze: 0, turn: 0 }),
        update(j, flock, dt) {
          const k = flock.tuning;
          j.phase += dt * TAU * 0.6 * k.pulseRate * (0.9 + 0.2 * j.roll);
          const p = frac(j.phase / TAU);
          j.squeeze = p < 0.22 ? smoothstep(0, 0.22, p) : 1 - smoothstep(0.22, 1, p);
          const want = flock.heading + j.bias * k.spread, before = j.heading;
          j.heading += clamp(angleDiff(j.heading, want), -0.6 * k.grip * dt, 0.6 * k.grip * dt);
          j.turn += (angleDiff(before, j.heading) / dt - j.turn) * Math.min(1, dt * 3);
          const cruise = flock.cruise(j), acc = flock.begin(), thrust = p < 0.22 ? 6.2 * cruise * k.pulsePower : 0;
          acc.x += Math.cos(j.heading) * thrust - j.vx * 1.4; acc.y += Math.sin(j.heading) * thrust - j.vy * 1.4;
          flock.separate(j, k.separation, 0.5); flock.move(j, dt, cruise * 3);
          if (flock.passed(j, j.span * 1.4)) flock.reenter(j);
        },
        startle(j, _dx, _dy, strength, flock) {
          j.phase = Math.floor(j.phase / TAU) * TAU + TAU;
          const boost = 260 * strength * j.depth;
          j.vx += Math.cos(j.heading) * boost; j.vy += Math.sin(j.heading) * boost; j.startledUntil = flock.time + 0.8;
        },
        drawAll(flock, pen) {
          const { width: W, height: H } = flock, n = Math.round((W * H) / SNOW_AREA), t = pen.t;
          for (let i = 0; i < n; i++) {
            const rise = 3 + 9 * hash3(i, 3, 1), x = hash3(i, 1, 1) * W + Math.sin(t * 0.25 + i) * 6, y = (((hash3(i, 2, 1) * H - t * rise) % H) + H) % H;
            const twinkle = 0.5 + 0.5 * Math.sin(t * (0.8 + 1.6 * hash3(i, 4, 1)) + i), big = hash3(i, 5, 1) > 0.92;
            pen.dot(x, y, big ? '*' : '.', SNOW, 1, Math.min(0.95, 0.35 + 0.5 * (1 - twinkle) + (big ? 0 : 0.15)));
          }
          for (const j of flock.creatures) drawJelly(j, pen, flock);
        }
      };
    })();

    // 4. Dragonflies
    const dragonflies = (() => {
      const FORE = { u: 0.11, v: 0.02, angle: 0.08, length: 0.5, width: 0.062, broad: 0 };
      const HIND = { u: 0.06, v: 0.02, angle: -0.05, length: 0.48, width: 0.07, broad: 0.5 };
      const hit = { s: 0, x: 0 };
      function onWing(w, u, vw) {
        const du = u - w.u, dv = vw - w.v, sa = Math.sin(w.angle), ca = Math.cos(w.angle), s = (du * sa + dv * ca) / w.length;
        if (s < 0 || s > 1) return false;
        const across = du * ca - dv * sa, half = w.width * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * s)), 0.45) * (1 + w.broad * (1 - s) * (1 - s));
        if (Math.abs(across) > half) return false;
        hit.s = s; hit.x = across / half; return true;
      }
      const EMERALD = [50, 220, 120], EYE_WHITE = [240, 240, 232], PUPIL = [10, 10, 12], at = { x: 0, y: 0 };
      const THORAX = [96, 232, 130], THORAX_STRIPE = [28, 70, 44], LEGS = [40, 60, 44], ABDOMEN = [24, 72, 46];
      const JOINT = [200, 255, 220], TIP = [18, 40, 28], COSTA = [236, 168, 70], VEIN = [226, 236, 214], ROOT = [90, 220, 140], STIGMA = [176, 70, 40], GLINT = [255, 255, 255];
      function drawDragonfly(d, pen) {
        const S = d.span, pose = { x: d.x, y: d.y, heading: d.heading, span: S, depth: d.depth, id: d.id }, out = pen.ink;
        const openFore = 0.86 + 0.14 * Math.cos(d.phase), openHind = 0.86 + 0.14 * Math.cos(d.phase + 1.7), minBody = pen.cw * 0.38;
        const glintAt = frac(d.phase / TAU), tick = Math.floor(pen.t * 24);
        for (const side of [-1, 1]) { pen.lineBody(pose, 0.14, 0.03 * side, 0.2, 0.07 * side, LEGS); pen.lineBody(pose, 0.1, 0.03 * side, 0.12, 0.08 * side, LEGS); }
        pen.shape(pose, 0.74, (u, v) => {
          const av = Math.abs(v), tu = (u - 0.12) / 0.07, tv = av / 0.046;
          if (tu * tu + tv * tv <= 1) { const col = frac((u + av) * 22) < 0.5 ? THORAX : THORAX_STRIPE; return setInk(out, col[0], col[1], col[2], INK_LIT, '#8'); }
          if (u < 0.06 && u > -0.74) {
            const half = Math.max(0.017 - 0.006 * ((0.06 - u) / 0.8), minBody / S);
            if (av <= half) {
              if (u < -0.66) return setInk(out, TIP[0], TIP[1], TIP[2], INK_DARK);
              const s = frac(u * 20);
              if (s < 0.1) return setInk(out, JOINT[0], JOINT[1], JOINT[2], INK_LIT, '-');
              return s < 0.45 ? setInk(out, EMERALD[0], EMERALD[1], EMERALD[2], INK_LIT, '=') : setInk(out, ABDOMEN[0], ABDOMEN[1], ABDOMEN[2], INK_LIT, ':=');
            }
          }
          for (const [w, open] of [[FORE, openFore], [HIND, openHind]]) {
            if (!onWing(w, u, av / open)) continue;
            const side = v >= 0 ? 1 : -1;
            const along = lineGlyph(d.heading + Math.atan2(side * Math.cos(w.angle), Math.sin(w.angle)));
            const across = lineGlyph(d.heading + Math.atan2(-side * Math.sin(w.angle), Math.cos(w.angle)));
            const { s, x } = hit;
            if (s > 0.82 && s < 0.9 && x > 0.35) return setInk(out, STIGMA[0], STIGMA[1], STIGMA[2], INK_LIT, '#');
            if (x > 0.72) return setInk(out, COSTA[0], COSTA[1], COSTA[2], INK_GLOW, along);
            if (Math.abs(s - glintAt) < 0.05 && hash3(Math.round(u * 60), Math.round(v * 60), tick) > 0.45) return setInk(out, GLINT[0], GLINT[1], GLINT[2], INK_GLOW, '*+');
            const lengthwise = Math.abs(x + 0.15) < 0.09 || Math.abs(x - 0.35) < 0.07 || x < -0.85 || s > 0.97, cross = frac(s * 9) < 0.09;
            if (lengthwise) return setInk(out, VEIN[0], VEIN[1], VEIN[2], INK_GLOW, cross ? '+' : along);
            if (cross) return setInk(out, VEIN[0], VEIN[1], VEIN[2], INK_GLOW, across);
            if (s < 0.18) return setInk(out, ROOT[0], ROOT[1], ROOT[2], INK_GLASS, '.');
            return hash3(Math.round(u * 50), Math.round(v * 50), d.id) > 0.6 && setInk(out, VEIN[0], VEIN[1], VEIN[2], INK_GLOW, '.');
          }
          return false;
        }, { light: 0.92 + 0.08 * openFore });
        if (0.068 * S >= pen.cw) {
          for (const side of [-1, 1]) { pen.toWorld(pose, 0.2, 0.034 * side, at); pen.spot(at.x, at.y, '●', PUPIL, EYE_WHITE, d.depth); }
        }
        if (d.mode === 'dart') pen.shed(d.x, d.y, 0.06 * d.depth);
      }
      return {
        defaults: { ...SHARED_TUNING, fog: 0.26, density: 2.1, sway: 0, spread: 0, farthest: 0.32, farBias: 3, grip: 5, separation: 720, trail: 0.6, trailFade: 1.2, sparkle: 0.18, hover: 1.3, cruising: 0.5, dart: 1.5, wingbeat: 1 },
        area: 150000, scale: 2.1, speed: 70,
        trail: { light: [40, 160, 100], dark: [140, 255, 190] },
        create: c => ({ ...c, phase: rand(0, TAU), mode: 'hover', until: 0, aim: 0 }),
        enter(d, flock) { d.mode = 'hover'; d.until = flock.time + rand(0, 0.6); d.aim = flock.course; },
        update(d, flock, dt) {
          const k = flock.tuning, t = flock.time, cruise = flock.cruise(d);
          if (t >= d.until) {
            const from = d.mode, next = from === 'hover' ? 'dart' : from === 'dart' ? (Math.random() < k.cruising ? 'cruise' : 'hover') : Math.random() < 0.35 ? 'dart' : 'hover';
            d.mode = next;
            if (next === 'dart') { d.until = t + rand(0.15, 0.45); if (from === 'cruise') d.aim = d.heading + rand(-0.4, 0.4) * (k.spread + 0.2); }
            else if (next === 'cruise') { d.until = t + rand(1.2, 4.5); d.aim = flock.heading + d.bias * k.spread + rand(-0.5, 0.5) * k.spread; }
            else { d.until = t + Math.min(3, Math.max(0.15, -Math.log(1 - Math.random()) * 0.7)) * k.hover; d.aim = flock.heading + d.bias * k.spread * 0.5 + rand(-1, 1) * k.spread * 1.6; }
          }
          const acc = flock.begin();
          if (d.mode === 'dart') flock.steer(d, d.aim, cruise * 4 * k.dart, 10);
          else if (d.mode === 'cruise') { d.aim += rand(-1, 1) * dt * 1.2; d.aim += (flock.heading + d.bias * k.spread - d.aim) * Math.min(1, dt * 0.8); flock.steer(d, d.aim, cruise * 1.8, 3); }
          else { flock.steer(d, flock.heading, cruise * 0.25, 4 * k.grip); acc.x += Math.cos(t * 3 + d.id) * 40; acc.y += Math.sin(t * 4.3 + d.id * 2) * 40; }
          flock.separate(d); flock.move(d, dt, cruise * 4.5 * k.dart);
          if (flock.passed(d)) flock.reenter(d);
          if (d.mode === 'cruise') flock.face(d, dt, 4); else flock.face(d, dt, d.mode === 'dart' ? 14 : 2.5, d.aim);
          d.phase += dt * TAU * 7 * k.wingbeat;
        },
        startle(d, _dx, _dy, strength, flock) { d.mode = 'dart'; d.aim = flock.heading + d.bias * flock.tuning.spread; d.until = flock.time + 0.25 + 0.3 * strength; d.startledUntil = d.until; },
        draw: (d, pen) => drawDragonfly(d, pen)
      };
    })();

    // 5. Frogs
    const frogs = (() => {
      const SKIN = [104, 184, 76], LEG = [92, 164, 66], SPOT = [30, 70, 30], HALO = [190, 222, 130], RIDGE = [206, 226, 150];
      const BAND = [36, 80, 32], EYE_WHITE = [240, 240, 228], PUPIL = [16, 16, 12], LID = [20, 30, 16], WEB = [120, 190, 90];
      const HIND_REST = [[-0.16, 0.11], [0.0, 0.22], [-0.19, 0.25], [-0.04, 0.31]], HIND_KICK = [[-0.17, 0.09], [-0.38, 0.15], [-0.56, 0.13], [-0.68, 0.15]], HIND_RADII = [0.056, 0.04, 0.026];
      const FRONT_REST = [[0.06, 0.1], [0.09, 0.19], [0.18, 0.2]], FRONT_AIR = [[0.06, 0.1], [0.02, 0.16], [-0.06, 0.15]], FRONT_REACH = [[0.08, 0.11], [0.16, 0.19], [0.27, 0.19]], FRONT_RADII = [0.028, 0.022];
      const EYE = [0.18, 0.1], at = { x: 0, y: 0 }, STRAY = 0.35, LENGTHS = [1, 0.8, 1.2, 0.65, 1.35];
      const blend = (a, b, t) => a.map(([u, v], i) => [lerp(u, b[i][0], t), lerp(v, b[i][1], t)]);
      function halfWidth(u, breathe) {
        const trunk = 0.155 * Math.sqrt(Math.max(0, 1 - ((u + 0.1) / 0.18) ** 2));
        let head = 0.15 * breathe * Math.sqrt(Math.max(0, 1 - ((u - 0.12) / 0.18) ** 2));
        if (u > 0.18) head *= 1 - 0.5 * ((u - 0.18) / 0.12) ** 2;
        return Math.max(trunk, head);
      }
      function onLimb(joints, radii, u, v) {
        for (let i = 0; i < joints.length - 1; i++) {
          const [au, av] = joints[i], [bu, bv] = joints[i + 1];
          if (toSegment(u, v, au, av, bu, bv) <= radii[i] * (1 - 0.25 * seg.t)) { seg.t = (i + seg.t) / (joints.length - 1); return true; }
        }
        return false;
      }
      function leap(f, flock, dir, boost, onCourse = true) {
        const k = flock.tuning; if (onCourse) dir = flock.heading + clamp(angleDiff(flock.heading, dir), -STRAY, STRAY);
        const cos = Math.cos(dir), sin = Math.sin(dir), reach = f.span * rand(2.4, 3.6) * k.leap * k.speed * boost;
        let dist = reach;
        if (onCourse && k.separation > 0) {
          let best = -1;
          for (const m of LENGTHS) {
            const x = f.x + cos * reach * m, y = f.y + sin * reach * m; let clear = Infinity;
            for (const o of flock.creatures) {
              if (o === f || Math.abs(o.depth - f.depth) > 0.2) continue;
              const ox = o.leaping ? o.toX : o.x, oy = o.leaping ? o.toY : o.y;
              clear = Math.min(clear, Math.hypot(x - ox, y - oy) / (f.span + o.span));
            }
            if (clear > best) { best = clear; dist = reach * m; }
            if (clear >= 0.6 * (k.separation / 300)) break;
          }
        }
        f.leaping = true; f.s = 0; f.dur = rand(0.42, 0.55) * Math.sqrt(k.leap) * (boost > 1 ? 0.8 : 1);
        f.heading = dir; f.fromX = f.x; f.fromY = f.y; f.toX = f.x + cos * dist; f.toY = f.y + sin * dist;
        f.vx = (f.toX - f.fromX) / f.dur; f.vy = (f.toY - f.fromY) / f.dur;
      }
      function drawFrog(f, pen, flock) {
        const k = flock.tuning, s = f.leaping ? f.s : 0, h = 4 * s * (1 - s) * k.height, S = f.span * (1 + 0.35 * h);
        const pose = { x: f.x, y: f.y, heading: f.heading, span: S, depth: f.depth, id: f.id }, out = pen.ink;
        const kick = f.leaping ? smoothstep(0, 0.16, s) * (1 - smoothstep(0.72, 1, s)) : 0;
        const hind = blend(HIND_REST, HIND_KICK, kick);
        const front = f.leaping ? (s < 0.6 ? blend(FRONT_REST, FRONT_AIR, smoothstep(0, 0.2, s)) : blend(FRONT_AIR, FRONT_REACH, smoothstep(0.6, 0.95, s))) : FRONT_REST;
        const breathe = f.leaping ? 1 : 1 + 0.045 * Math.sin(pen.t * 6 + f.id), blinking = !f.leaping && frac(pen.t * 0.21 + f.id * 0.37) < 0.035;
        for (const side of [-1, 1]) {
          const toes = (from, to, n, len, fan) => {
            const dir = Math.atan2(to[1] - from[1], to[0] - from[0]);
            for (let i = 0; i < n; i++) { const a = dir + (i / (n - 1) - 0.5) * fan; pen.lineBody(pose, to[0], to[1] * side, to[0] + Math.cos(a) * len, (to[1] + Math.sin(a) * len) * side, WEB); }
          };
          toes(hind[2], hind[3], 4, 0.075, 1.2); toes(front[1], front[2], 3, 0.045, 1.1);
        }
        pen.shape(pose, 0.9, (u, v) => {
          const av = Math.abs(v), hw = halfWidth(u, breathe);
          if (av <= hw && u > -0.29 && u < 0.3) {
            if (Math.abs(av - 0.11) < 0.012 && u > -0.22 && u < 0.14) return setInk(out, RIDGE[0], RIDGE[1], RIDGE[2], INK_LIT);
            if (u < 0.1) {
              if (spotted(u, v, 0.085, 0.024, f.id)) return setInk(out, SPOT[0], SPOT[1], SPOT[2], INK_DARK);
              if (spotted(u, v, 0.085, 0.036, f.id)) return setInk(out, HALO[0], HALO[1], HALO[2], INK_LIT);
            }
            const g = 0.9 + 0.2 * (1 - av / Math.max(hw, 1e-3));
            return setInk(out, SKIN[0] * g, SKIN[1] * g, SKIN[2] * g, INK_LIT);
          }
          const [fu, fv] = hind[3], [au, av2] = hind[2], dir = Math.atan2(fv - av2, fu - au), off = Math.atan2(av - fv, u - fu) - dir;
          if (Math.hypot(u - fu, av - fv) < 0.06 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.5) return setInk(out, WEB[0], WEB[1], WEB[2], INK_GLASS, '.');
          if (onLimb(hind, HIND_RADII, u, av) || onLimb(front, FRONT_RADII, u, av)) return frac(seg.t * 4.5) < 0.3 ? setInk(out, BAND[0], BAND[1], BAND[2], INK_DARK) : setInk(out, LEG[0], LEG[1], LEG[2], INK_LIT);
          return false;
        }, { light: 1 + 0.15 * h });
        for (const side of [-1, 1]) {
          pen.toWorld(pose, EYE[0], EYE[1] * side, at);
          if (blinking) pen.spot(at.x, at.y, '-', LID, SKIN, f.depth);
          else pen.spot(at.x, at.y, '●', PUPIL, EYE_WHITE, f.depth);
        }
      }
      return {
        defaults: { ...SHARED_TUNING, fog: 0, size: 1.2, density: 1.3, sway: 0, spread: 0, farthest: 0.35, farBias: 1.4, separation: 450, trail: 3.45, trailFade: 0.4, shimmer: 0.15, sparkle: 0.05, hop: 1, leap: 0.45, height: 1 },
        area: 75000, scale: 0.95, speed: 80,
        trail: { light: [80, 150, 170], dark: [110, 200, 220] },
        create: c => ({ ...c, leaping: false, until: 0, aim: 0, s: 0, dur: 0.5, fromX: 0, fromY: 0, toX: 0, toY: 0 }),
        enter(f, flock) { f.leaping = false; f.s = 0; f.vx = 0; f.vy = 0; f.aim = flock.heading + f.bias * flock.tuning.spread; f.heading = f.aim; f.until = flock.time + rand(0, 1.5); },
        update(f, flock, dt) {
          const k = flock.tuning, t = flock.time;
          if (!f.leaping) { f.vx = 0; f.vy = 0; flock.face(f, dt, 2.5, f.aim); if (t >= f.until) leap(f, flock, f.aim, 1); return; }
          f.s += dt / f.dur;
          if (f.s >= 1) {
            f.leaping = false; f.x = f.toX; f.y = f.toY; f.vx = 0; f.vy = 0;
            f.until = t + rand(0.5, 2.2) / (k.hop * k.speed); f.aim = flock.heading + (f.bias + rand(-0.7, 0.7)) * k.spread;
            flock.events.push({ x: f.x, y: f.y, radius: 2, amount: 0.7 * f.depth * k.trail });
            if (flock.passed(f)) flock.reenter(f);
            return;
          }
          f.x = lerp(f.fromX, f.toX, f.s); f.y = lerp(f.fromY, f.toY, f.s);
        },
        startle(f, dx, dy, strength, flock) { if (f.leaping) return; leap(f, flock, Math.atan2(dy, dx), 1 + strength, false); f.startledUntil = flock.time + f.dur; },
        draw: (f, pen, flock) => drawFrog(f, pen, flock)
      };
    })();

    // 6. Cranes
    const cranes = (() => {
      const ROOT = 0.045, WRIST = 0.25, TIP = 0.5, WHITE = [236, 238, 242], BLACK = [32, 32, 38], NECK = [78, 78, 92];
      const CROWN = [226, 36, 36], EYE = [14, 12, 16], GLINT = [255, 252, 246], BILL = [196, 196, 150], LEGS = [60, 60, 66], at = { x: 0, y: 0 };
      const wing = { s: 0, q: 0 };
      function onWing(u, vw) {
        if (vw < ROOT || vw > TIP) return false;
        const s = (vw - ROOT) / (TIP - ROOT), le = 0.12 + 0.03 * s - 0.09 * s * s;
        let te0 = (-0.075 + 0.03 * s) * 1.2;
        if (s < 0.78) te0 += 0.012 * (0.5 + 0.5 * Math.cos(s * TAU * 9));
        const te = s > 0.72 ? lerp(te0, le - 0.015, Math.pow((s - 0.72) / 0.28, 1.4)) : te0;
        if (u > le || u < te) return false;
        const q = (u - te) / (le - te);
        if (s > 0.78 && q < 0.92 && frac(q * 6) < 0.24) return false;
        wing.s = s; wing.q = q; return true;
      }
      const stroke = { arm: 1, hand: 1, sweep: 0, lift: 0 };
      function evenStroke(c) {
        const beat = Math.pow(0.5 + 0.5 * Math.cos(c.phase), 0.8), open = Math.max(0.12, 0.25 + 0.75 * (beat * (1 - c.glide) + c.glide));
        stroke.arm = open; stroke.hand = open; stroke.sweep = 0; stroke.lift = 0;
      }
      const flat = { u: 0, v: 0 };
      function unfold(u, av) {
        const wristV = ROOT + (WRIST - ROOT) * stroke.arm, pu = 0.03, du = u - pu, dv = av - wristV, cs = Math.cos(stroke.sweep), sn = Math.sin(stroke.sweep), dv0 = -du * sn + dv * cs;
        if (av <= wristV || dv0 < 0) { flat.u = u; flat.v = ROOT + (av - ROOT) / stroke.arm; }
        else { flat.u = pu + du * cs + dv * sn; flat.v = WRIST + dv0 / stroke.hand; }
        return flat;
      }
      return {
        defaults: { ...SHARED_TUNING, detail: 1.7, density: 0.8, speed: 1.5, sway: 0, spread: 0, farthest: 0.35, farBias: 1.3, grip: 3, separation: 150, trail: 0, shimmer: 0.1, sparkle: 0.04, wingbeat: 1, glide: 1 },
        area: 55000, scale: 1.45, speed: 85,
        trail: { light: [150, 152, 170], dark: [200, 204, 226] },
        create: c => ({ ...c, phase: rand(0, TAU), pace: 0.8 + 0.4 * hash3(c.id, 5, 9), glide: 0, glideUntil: 0 }),
        update(c, flock, dt) {
          const k = flock.tuning, t = flock.time, cruise = flock.cruise(c), course = flock.heading + c.bias * k.spread;
          flock.begin(); flock.steer(c, course, cruise, k.grip); flock.separate(c, k.separation, 0.45); flock.move(c, dt, cruise * 1.6);
          if (flock.passed(c)) flock.reenter(c);
          flock.face(c, dt, 2, course);
          if (c.glide < 0.5 && t > c.glideUntil && Math.random() < 0.25 * k.glide * dt) c.glideUntil = t + rand(1, 2.5);
          c.glide += ((t < c.glideUntil ? 1 : 0) - c.glide) * Math.min(1, dt * 3);
          c.phase += dt * TAU * 1.25 * k.wingbeat * c.pace * (1 - 0.92 * c.glide);
        },
        draw(c, pen) {
          evenStroke(c);
          const S = c.span * (1 + 0.025 * stroke.lift), out = pen.ink, pose = { x: c.x, y: c.y, heading: c.heading, span: S, depth: c.depth, id: c.id };
          const neckW = Math.max(0.018, (pen.cw * 0.45) / S), headR = Math.max(0.032, (pen.cw * 0.6) / S);
          for (const side of [-1, 1]) pen.lineBody(pose, -0.2, 0.014 * side, -0.62, 0.022 * side, LEGS);
          pen.lineBody(pose, 0.47, 0, 0.6, 0, BILL);
          pen.shape(pose, 0.66, (u, v) => {
            const av = Math.abs(v);
            if (Math.hypot(u - 0.44, av) < headR) return setInk(out, BLACK[0], BLACK[1], BLACK[2], INK_DARK);
            if (u > 0.12 && u < 0.43 && av < neckW) return u > 0.28 ? setInk(out, NECK[0], NECK[1], NECK[2], INK_DARK) : setInk(out, WHITE[0], WHITE[1], WHITE[2]);
            if (inEllipse(u, av, -0.19, 0, 0.08, 0.045 + 0.4 * Math.max(0, -0.12 - u) ** 1.2)) return setInk(out, WHITE[0], WHITE[1], WHITE[2]);
            if (inEllipse(u, av, 0, 0, 0.16, 0.055)) return setInk(out, WHITE[0], WHITE[1], WHITE[2]);
            if (av <= ROOT) return false;
            const { u: fu, v: fv } = unfold(u, av);
            if (!onWing(fu, fv)) return false;
            if (wing.q < 0.42 && wing.s < 0.7) return setInk(out, BLACK[0], BLACK[1], BLACK[2], INK_DARK);
            const k = 0.9 + 0.1 * wing.q;
            return setInk(out, WHITE[0] * k, WHITE[1] * k, WHITE[2] * k, INK_SCALE);
          }, { light: 0.82 + 0.18 * stroke.arm });
          pen.toWorld(pose, 0.445, 0, at); pen.spot(at.x, at.y, '@', [255, 214, 200], CROWN, c.depth);
          if (0.064 * S >= pen.cw * 1.2) {
            const eyeV = Math.max(0.032, pen.cw / S);
            for (const side of [-1, 1]) { pen.toWorld(pose, 0.44, eyeV * side, at); pen.spot(at.x, at.y, '●', GLINT, EYE, c.depth); }
          }
        }
      };
    })();

    // 7. Crabs
    const crabs = (() => {
      const EYE = [14, 10, 10], GLINT = [255, 252, 246], SHELL = [204, 82, 52], PALE = [232, 132, 92], FLECK = [140, 46, 32], CLAW = [214, 92, 56], TIP = [60, 30, 30], LEG = [186, 72, 44];
      const HIPS = [0.07, -0.01, -0.08, -0.14];
      return {
        defaults: { ...SHARED_TUNING, detail: 1.7, fog: 0.12, density: 1.8, sway: 0, spread: 0, farthest: 0.25, farBias: 0.7, grip: 3, separation: 400, trail: 1.2, trailFade: 0.35, shimmer: 0.1, sparkle: 0.03, burst: 1, rest: 1, legSpeed: 1, scare: 0.55 },
        area: 70000, scale: 0.8, speed: 95,
        trail: { light: [176, 146, 104], dark: [206, 178, 136] },
        create: c => ({ ...c, running: true, until: 0, facing: Math.random() < 0.5 ? 1 : -1, gait: rand(0, TAU), alarm: 0, fleeDir: 0, fleeSpeed: 0, fleeFrom: 0 }),
        enter(c, flock) { c.running = true; c.until = flock.time + rand(0.3, 1.2); c.heading = flock.course - (c.facing * Math.PI) / 2; },
        update(c, flock, dt) {
          const k = flock.tuning, t = flock.time;
          if (t >= c.until) { c.running = !c.running || k.rest <= 0; c.until = t + (c.running ? rand(0.5, 1.6) * k.burst : rand(0.3, 1.4) * k.rest); }
          const cruise = flock.cruise(c), course = flock.heading + c.bias * k.spread, fleeing = t < c.startledUntil;
          const calm = fleeing ? (t - c.fleeFrom) / (c.startledUntil - c.fleeFrom) : 1, walk = fleeing ? c.fleeDir : course;
          flock.begin();
          if (fleeing) flock.steer(c, c.fleeDir, Math.max(cruise, c.fleeSpeed * (1 - calm * calm)), 8);
          else flock.steer(c, course, c.running ? cruise : 0, k.grip * 2);
          flock.separate(c);
          const speed = flock.move(c, dt, fleeing ? Math.max(cruise * 2, c.fleeSpeed) : cruise * 2);
          if (flock.passed(c)) flock.reenter(c);
          const side = fleeing && Math.abs(angleDiff(c.heading + (c.facing * Math.PI) / 2, walk)) > Math.PI / 2 ? -c.facing : c.facing;
          const want = walk - (side * Math.PI) / 2, turn = (fleeing ? 10 : 3) * dt;
          c.heading += Math.max(-turn, Math.min(turn, angleDiff(c.heading, want)));
          c.gait += (dt * speed * k.legSpeed) / Math.max(4, c.span * 0.09);
          c.alarm = Math.max(0, c.alarm - dt * 0.7);
        },
        startle(c, dx, dy, strength, flock) {
          const k = flock.tuning; if (k.scare <= 0) return;
          c.fleeDir = Math.atan2(dy, dx) + rand(-0.35, 0.35);
          c.fleeSpeed = flock.cruise(c) * (2.5 + 3 * strength) * k.scare;
          c.fleeFrom = flock.time; c.startledUntil = flock.time + (1 + 1.5 * strength) * Math.sqrt(k.scare);
          c.vx = Math.cos(c.fleeDir) * c.fleeSpeed; c.vy = Math.sin(c.fleeDir) * c.fleeSpeed;
          c.running = true; c.until = c.startledUntil + rand(0.3, 1); c.alarm = 1;
        },
        draw(c, pen) {
          const S = c.span, out = pen.ink, pose = { x: c.x, y: c.y, heading: c.heading, span: S, depth: c.depth, id: c.id }, at = { x: 0, y: 0 };
          for (const side of [-1, 1]) HIPS.forEach((hu, i) => {
            const ph = c.gait + i * Math.PI * 0.5 + (side > 0 ? Math.PI : 0), lift = Math.max(0, Math.sin(ph)), reach = 0.04 * Math.cos(ph), splay = (i - 1.5) * 0.06;
            const kneeU = hu + splay * 0.6, kneeV = (0.36 - 0.03 * lift) * side, tipU = hu + splay * 1.4 + reach, tipV = (0.52 + 0.03 * Math.cos(ph) - 0.06 * lift) * side;
            pen.lineBody(pose, hu, 0.22 * side, kneeU, kneeV, LEG); pen.lineBody(pose, kneeU, kneeV, tipU, tipV, LEG);
            if (lift < 0.05 && Math.cos(ph) > 0.9) { pen.toWorld(pose, tipU, tipV, at); pen.shed(at.x, at.y, 0.12 * c.depth); }
          });
          const raise = c.alarm;
          pen.shape(pose, 0.62, (u, v) => {
            const av = Math.abs(v), su = Math.abs(u / 0.17), sv = av / 0.27, teeth = u > 0.06 ? 0.06 * (0.5 + 0.5 * Math.cos(sv * Math.PI * 7)) : 0;
            if (Math.pow(su, 2.2) + Math.pow(sv, 2.4) <= 1 - teeth) {
              if (spotted(u, v, 0.05, 0.012, c.id)) return setInk(out, FLECK[0], FLECK[1], FLECK[2], INK_DARK);
              if (Math.abs(av - 0.08) < 0.01 && u > -0.08 && u < 0.05) return setInk(out, FLECK[0], FLECK[1], FLECK[2], INK_DARK, '|');
              return inEllipse(u, av, 0.01, 0, 0.1, 0.13) ? setInk(out, PALE[0], PALE[1], PALE[2]) : setInk(out, SHELL[0], SHELL[1], SHELL[2]);
            }
            const armU = 0.26 + 0.07 * raise, armV = 0.25 + 0.05 * raise;
            if (toSegment(u, av, 0.12, 0.17, armU, armV) < 0.034) return setInk(out, CLAW[0], CLAW[1], CLAW[2], INK_SCALE);
            const cu = 0.34 + 0.08 * raise, cv = 0.19 + 0.04 * raise, sz = 1 + 0.15 * raise, ang = 0.55;
            const lx = ((u - cu) * Math.cos(ang) - (av - cv) * Math.sin(ang)) / sz, ly = ((u - cu) * Math.sin(ang) + (av - cv) * Math.cos(ang)) / sz;
            if ((lx / 0.09) ** 2 + (ly / 0.055) ** 2 <= 1) {
              const gap = 0.15 + 0.55 * raise;
              if (lx > 0.02 && Math.abs(ly) < gap * (lx - 0.02)) return false;
              return lx > 0.06 ? setInk(out, TIP[0], TIP[1], TIP[2], INK_DARK) : setInk(out, CLAW[0], CLAW[1], CLAW[2], INK_SCALE);
            }
            return false;
          });
          const eyeV = Math.min(0.14, Math.max(0.06, (pen.cw * 0.55) / S));
          for (const side of [-1, 1]) { pen.toWorld(pose, 0.2, eyeV * side, at); pen.spot(at.x, at.y, '●', GLINT, EYE, c.depth); }
        }
      };
    })();

    const ANIMALS = { koi, butterfly: butterflies, jellyfish, dragonfly: dragonflies, frog: frogs, crane: cranes, crab: crabs };

    class Flock {
      constructor(animal, tuning, fixedCount) {
        this.animal = animal; this.tuning = tuning; this.fixedCount = fixedCount;
        this.width = 0; this.height = 0; this.time = 0; this.creatures = []; this.events = []; this.base = 120; this.acc = { x: 0, y: 0 }; this.nextId = 1;
      }
      resize(w, h) {
        const first = this.width === 0; this.width = w; this.height = h;
        this.base = clamp(Math.min(w, h) * 0.2, 80, 190) * this.animal.scale;
        if (first) this.populate(true);
      }
      get course() { const k = this.tuning; return k.corner ? Math.atan2(-this.height, this.width) : (-k.direction * Math.PI) / 180; }
      get heading() { const t = this.time; return this.course + this.tuning.sway * (Math.sin(t * 0.13) + 0.5 * Math.sin(t * 0.31 + 1.7)); }
      get target() {
        if (this.fixedCount) return this.fixedCount;
        const shrink = (this.base / this.animal.scale / 160) ** 2;
        return clamp(Math.round(((this.width * this.height) / (this.animal.area * shrink)) * this.tuning.density), 1, this.animal.max || 200);
      }
      depthOf(roll) { const k = this.tuning; return k.farthest + (1 - k.farthest) * Math.pow(roll, k.farBias); }
      cruise(c) { return this.animal.speed * (0.55 + 0.45 * c.depth) * this.tuning.speed; }
      startle(x, y) {
        if (this.animal.tap) { this.animal.tap(x, y, this); return; }
        this.events.push({ x, y, radius: 6, amount: 1.4 });
        for (const c of this.creatures) {
          const dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy) || 1;
          if (d > 240) continue;
          const strength = 1 - d / 240;
          if (this.animal.startle) this.animal.startle(c, dx / d, dy / d, strength, this);
          else { const k = strength * 420 * c.depth; c.vx += (dx / d) * k; c.vy += (dy / d) * k; c.startledUntil = this.time + rand(0.6, 1.2); }
        }
      }
      step(dt) {
        this.time += dt; this.populate(false);
        for (const c of this.creatures) { c.depth = this.depthOf(c.roll); c.span = this.base * c.depth * this.tuning.size; }
        this.animal.prepare?.(this, dt);
        for (const c of this.creatures) this.animal.update(c, this, dt);
      }
      populate(scatter) {
        const target = this.target;
        while (this.creatures.length > target) { const [c] = this.creatures.splice(Math.floor(Math.random() * this.creatures.length), 1); c.gone = true; }
        while (this.creatures.length < target) {
          const c = this.spawn();
          if (scatter || Math.random() < 0.5) { c.x = rand(0, this.width); c.y = rand(0, this.height); this.animal.enter?.(c, this); }
          this.insert(c);
        }
      }
      insert(c) { const at = this.creatures.findIndex(o => o.roll > c.roll); this.creatures.splice(at < 0 ? this.creatures.length : at, 0, c); }
      spawn() {
        const base = { id: this.nextId++, roll: Math.random(), depth: 1, span: 0, x: 0, y: 0, vx: 0, vy: 0, heading: 0, bias: 0, startledUntil: 0, gone: false };
        base.depth = this.depthOf(base.roll); base.span = this.base * base.depth * this.tuning.size;
        const c = this.animal.create(base, this); this.reenter(c); return c;
      }
      reenter(c) {
        const W = this.width, H = this.height, course = this.course, m = c.span * 0.6, cos = Math.cos(course), sin = Math.sin(course);
        const sideways = H * Math.abs(cos), vertical = W * Math.abs(sin);
        if (Math.random() * (sideways + vertical) < sideways) { c.x = cos >= 0 ? -m : W + m; c.y = rand(0, H); }
        else { c.x = rand(0, W); c.y = sin <= 0 ? H + m : -m; }
        const cr = this.cruise(c); c.heading = course; c.vx = cos * cr; c.vy = sin * cr; c.bias = rand(-1, 1);
        this.animal.enter?.(c, this);
      }
      passed(c, margin = c.span) {
        const W = this.width, H = this.height, cos = Math.cos(this.course), sin = Math.sin(this.course);
        return (cos > 0.05 && c.x > W + margin) || (cos < -0.05 && c.x < -margin) || (sin < -0.05 && c.y < -margin) || (sin > 0.05 && c.y > H + margin) ||
          c.x < -3 * margin || c.x > W + 3 * margin || c.y < -3 * margin || c.y > H + 3 * margin;
      }
      begin() { this.acc.x = 0; this.acc.y = 0; return this.acc; }
      steer(c, dir, speed, grip) { this.acc.x += (Math.cos(dir) * speed - c.vx) * grip; this.acc.y += (Math.sin(dir) * speed - c.vy) * grip; }
      separate(c, strength = this.tuning.separation, range = 0.42) {
        if (strength <= 0) return;
        for (const o of this.creatures) {
          if (o === c || Math.abs(o.depth - c.depth) > 0.18) continue;
          const ox = c.x - o.x, oy = c.y - o.y, d = Math.hypot(ox, oy), r = (c.span + o.span) * range;
          if (d < r && d > 1e-3) { const w = (1 - d / r) * strength; this.acc.x += (ox / d) * w; this.acc.y += (oy / d) * w; }
        }
      }
      move(c, dt, max) {
        c.vx += this.acc.x * dt; c.vy += this.acc.y * dt;
        let speed = Math.hypot(c.vx, c.vy);
        const cap = max + (this.time < c.startledUntil ? 300 : 0);
        if (speed > cap) { c.vx *= cap / speed; c.vy *= cap / speed; speed = cap; }
        c.x += c.vx * dt; c.y += c.vy * dt; return speed;
      }
      face(c, dt, rate = 7, angle = Math.atan2(c.vy, c.vx)) {
        const turn = rate * dt; c.heading += clamp(angleDiff(c.heading, angle), -turn, turn);
      }
    }

    const ALPHA_LEVELS = 6;
    const PALETTES = {
      light: { background: [246, 243, 236], grid: [30, 34, 60, 0.07], trailAlpha: 0.7, ink: [42, 42, 59] },
      dark: { background: [6, 7, 12], grid: [255, 255, 255, 0.055], trailAlpha: 0.85, ink: [150, 160, 200] }
    };
    const SCALE_RAMP = '.:;+=*%#', DARK_GLYPHS = '#%@', SPOT_GLYPHS = 'o*', BODY_GLYPHS = '8#@', GLOW_RAMP = '.:+*', EDGE_HEAVY = ':;', EDGE_LIGHT = ".,'`";
    const SPARKLES = [[255, 255, 255], [228, 246, 255], [200, 244, 255]];
    const CELL_NONE = 0, CELL_SOLID = 1, CELL_SOFT = 2;
    const SUBSAMPLES = [0.25, 0.3, 0.75, 0.3, 0.25, 0.72, 0.75, 0.72];
    const rgb = (r, g, b) => `rgb(${clamp(Math.round(r), 0, 255)},${clamp(Math.round(g), 0, 255)},${clamp(Math.round(b), 0, 255)})`;
    const pack = (r, g, b) => (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255);
    class Pen {
      constructor(r) { this.r = r; this.ink = { r: 0, g: 0, b: 0, kind: 0, glyphs: null, au: 0, av: 0 }; this.t = 0; this.theme = 'dark'; this.a = { x: 0, y: 0 }; this.b = { x: 0, y: 0 }; }
      get cw() { return this.r.cw; }
      get contrast() { return this.r.palette.ink; }
      toWorld(p, u, v, out) { const c = Math.cos(p.heading), s = Math.sin(p.heading); out.x = p.x + (u * c - v * s) * p.span; out.y = p.y + (u * s + v * c) * p.span; return out; }
      fogFor(depth) { return (1 - depth) * this.r.tuning.fog; }
      shape(p, reach, sample, opts = {}) { this.r.shape(p, reach, sample, opts); }
      line(x0, y0, x1, y1, color, depth, tip, fog = this.fogFor(depth)) { this.r.line(x0, y0, x1, y1, color, fog, tip); }
      lineBody(p, u0, v0, u1, v1, color, tip) { const a = this.toWorld(p, u0, v0, this.a), b = this.toWorld(p, u1, v1, this.b); this.r.line(a.x, a.y, b.x, b.y, color, this.fogFor(p.depth), tip); }
      dot(x, y, glyph, color, depth, fog = this.fogFor(depth)) { this.r.dot(x, y, glyph, color, fog); }
      spot(x, y, glyph, color, fill, depth) { this.r.spot(x, y, glyph, color, fill, this.fogFor(depth)); }
      shed(x, y, amount) { this.r.shed(x, y, amount); }
    }
    class AsciiRenderer {
      constructor(tuning) {
        this.tuning = tuning; this.cw = 12; this.ch = 18; this.cols = 0; this.rows = 0; this.dpr = 1; this.width = 0; this.height = 0;
        this.fontFamily = '"SF Mono", Menlo, Monaco, Consolas, "Cascadia Mono", monospace';
        this.theme = 'dark'; this.palette = PALETTES.dark; this.animal = null;
        this.energy = new Float32Array(0); this.energyTmp = new Float32Array(0); this.trailStyles = [];
        this.cellFlag = new Uint8Array(0); this.cellFill = new Uint32Array(0); this.cellColor = new Uint32Array(0); this.cellGlyph = new Uint16Array(0);
        this.pen = new Pen(this); this.bg = document.createElement('canvas'); this.restyle();
      }
      setTheme(theme) { this.theme = theme; this.pen.theme = theme; this.palette = PALETTES[theme] || PALETTES.dark; this.restyle(); }
      setAnimal(animal, tuning) { this.animal = animal; this.tuning = tuning; this.energy.fill(0); this.restyle(); }
      restyle() {
        const palette = this.palette, base = this.animal?.trail[this.theme] || palette.ink;
        this.trailStyles = [];
        for (let l = 0; l < ALPHA_LEVELS; l++) this.trailStyles.push(`rgba(${base[0]},${base[1]},${base[2]},${((palette.trailAlpha * (l + 1)) / ALPHA_LEVELS).toFixed(3)})`);
        this.paintBackground();
      }
      fade(r, g, b, f) { const bg = this.palette.background; return pack(r + (bg[0] - r) * f, g + (bg[1] - g) * f, b + (bg[2] - b) * f); }
      resize(width, height, dpr) {
        const prevCols = this.cols, prevRows = this.rows;
        this.width = width; this.height = height; this.dpr = dpr;
        this.cw = clamp(Math.round(width / 124 / this.tuning.detail), 4, 24);
        this.ch = Math.round(this.cw * 1.45);
        this.cols = Math.ceil(width / this.cw); this.rows = Math.ceil(height / this.ch);
        this.bg.width = Math.max(1, Math.round(width * dpr)); this.bg.height = Math.max(1, Math.round(height * dpr));
        const n = this.cols * this.rows;
        if (this.cols !== prevCols || this.rows !== prevRows) {
          this.energy = new Float32Array(n); this.energyTmp = new Float32Array(n);
          this.cellFlag = new Uint8Array(n); this.cellFill = new Uint32Array(n); this.cellColor = new Uint32Array(n); this.cellGlyph = new Uint16Array(n);
        }
        this.paintBackground();
      }
      paintBackground() {
        if (this.width < 1 || this.height < 1) return;
        const g = this.bg.getContext('2d'); if (!g) return;
        const W = this.width, H = this.height, dpr = this.dpr, cw = this.cw, ch = this.ch;
        if (g.setTransform) g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = rgb(...this.palette.background); g.fillRect(0, 0, W, H);
        if (ch >= 7 && this.tuning.grid > 0) {
          const gr = this.palette.grid;
          if (g.setTransform) g.setTransform(1, 0, 0, 1, 0, 0);
          g.strokeStyle = `rgba(${gr[0]},${gr[1]},${gr[2]},${(gr[3] * this.tuning.grid).toFixed(3)})`;
          g.lineWidth = 1; g.beginPath();
          for (let c = 0; c <= Math.ceil(W / cw); c++) { const x = Math.round(c * cw * dpr) + 0.5; g.moveTo(x, 0); g.lineTo(x, H * dpr); }
          for (let r = 0; r <= Math.ceil(H / ch); r++) { const y = Math.round(r * ch * dpr) + 0.5; g.moveTo(0, y); g.lineTo(W * dpr, y); }
          g.stroke();
        }
      }
      render(ctx, flock, dt, strength) {
        const dpr = this.dpr, cols = this.cols, ch = this.ch; if (cols === 0) return;
        this.pen.t = flock.time;
        for (const e of flock.events) this.stamp(e.x, e.y, e.radius, e.amount);
        flock.events.length = 0;
        this.diffuse(dt);
        this.cellFlag.fill(CELL_NONE);
        if (flock.animal.drawAll) flock.animal.drawAll(flock, this.pen);
        else if (flock.animal.draw) for (const c of flock.creatures) flock.animal.draw(c, this.pen, flock);
        ctx.save();
        if (ctx.setTransform) ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(this.bg, 0, 0);
        if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalAlpha = strength;
        this.drawTrail(ctx, flock.time);
        ctx.font = `600 ${Math.max(4, Math.round(ch * 0.74))}px ${this.fontFamily}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        this.drawCells(ctx);
        ctx.restore();
      }
      cellIndex(x, y) { const c = Math.floor(x / this.cw), r = Math.floor(y / this.ch); return (c < 0 || r < 0 || c >= this.cols || r >= this.rows) ? -1 : r * this.cols + c; }
      shed(x, y, amount) { const i = this.cellIndex(x, y); if (i >= 0) this.energy[i] = Math.min(1.6, this.energy[i] + amount * this.tuning.trail); }
      stamp(x, y, radius, amount) {
        const field = this.energy, c0 = Math.floor(x / this.cw), r0 = Math.floor(y / this.ch);
        for (let r = r0 - radius; r <= r0 + radius; r++) for (let c = c0 - radius; c <= c0 + radius; c++) {
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
          const d = Math.hypot(c - c0, (r - r0) * 1.4); if (d > radius + 0.5) continue;
          const i = r * this.cols + c; field[i] = Math.min(1.6, field[i] + amount * (1 - d / (radius + 1)));
        }
      }
      diffuse(dt) {
        const cols = this.cols, rows = this.rows, energy = this.energy, tmp = this.energyTmp, decay = Math.exp(-dt * this.tuning.trailFade);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const l = c > 0 ? energy[i - 1] : energy[i], rt = c < cols - 1 ? energy[i + 1] : energy[i], u = r > 0 ? energy[i - cols] : energy[i], d = r < rows - 1 ? energy[i + cols] : energy[i];
          tmp[i] = (energy[i] * 4 + l + rt + u + d) * 0.125 * decay;
        }
        this.energy = tmp; this.energyTmp = energy;
      }
      drawTrail(ctx, t) {
        const cols = this.cols, cw = this.cw, ch = this.ch, energy = this.energy, cellFlag = this.cellFlag, small = Math.max(2, Math.round(cw * 0.19));
        for (let level = 0; level < ALPHA_LEVELS; level++) {
          ctx.fillStyle = this.trailStyles[level];
          for (let i = 0; i < energy.length; i++) {
            const e = energy[i]; if (e < 0.12 || cellFlag[i] === CELL_SOLID) continue;
            const col = i % cols, row = (i / cols) | 0, twinkle = 0.75 + 0.25 * Math.sin(t * 5 + hash3(col, row, 3) * 40);
            if (clamp(Math.floor(e * twinkle * 4 * ALPHA_LEVELS) - 1, 0, ALPHA_LEVELS - 1) !== level) continue;
            const size = e > 0.6 ? small + 1 : small;
            ctx.fillRect(Math.round(col * cw + cw * 0.5 - size / 2), Math.round(row * ch + ch * 0.6 - size / 2), size, size);
          }
        }
      }
      probe(sample, p, hc, hs, px, py) {
        const inkObj = this.pen.ink, dx = px - p.x, dy = py - p.y, u = (dx * hc + dy * hs) / p.span, v = (dy * hc - dx * hs) / p.span;
        inkObj.glyphs = null; inkObj.au = u; inkObj.av = v; return sample(u, v, px, py);
      }
      shape(p, reach, sample, opts) {
        const light = opts.light ?? 1, tilt = opts.tilt ?? 0, fog = opts.fog ?? (1 - p.depth) * this.tuning.fog;
        const { cellFlag, cellFill, cellColor, cellGlyph, cw, ch, cols, rows } = this, inkObj = this.pen.ink, t = this.pen.t;
        const { shimmer, sparkle } = this.tuning, S = p.span, hc = Math.cos(p.heading), hs = Math.sin(p.heading), R = reach * S;
        const c0 = Math.max(0, Math.floor((p.x - R) / cw)), c1 = Math.min(cols - 1, Math.floor((p.x + R) / cw));
        const r0 = Math.max(0, Math.floor((p.y - R) / ch)), r1 = Math.min(rows - 1, Math.floor((p.y + R) / ch));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const x = c * cw, y = r * ch, center = this.probe(sample, p, hc, hs, x + cw / 2, y + ch / 2);
          let hits = center ? 1 : 0, ir = inkObj.r, ig = inkObj.g, ib = inkObj.b;
          const kind = inkObj.kind, glyphs = inkObj.glyphs, au = inkObj.au, av = inkObj.av;
          for (let k = 0; k < SUBSAMPLES.length; k += 2) {
            if (this.probe(sample, p, hc, hs, x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch)) {
              if (hits === 0) { ir = inkObj.r; ig = inkObj.g; ib = inkObj.b; }
              hits++;
            }
          }
          if (hits === 0) continue;
          const coverage = hits / 5, i = r * cols + c, solid = center && coverage >= 0.6;
          if (!solid && cellFlag[i] === CELL_SOLID) continue;
          let k = light * (1 + (hash3(c, r, Math.floor(t * 6)) - 0.5) * 0.06);
          if (solid && kind === INK_SHIMMER) k *= 1 - 0.4 * shimmer + shimmer * Math.sin(t * 2.2 + au * 9 + av * 6 + tilt + p.heading * 2);
          ir *= k; ig *= k; ib *= k;
          const key = (hash3(Math.round((au * S) / (cw * 0.9)), Math.round((av * S) / (cw * 0.9)), p.id) * 4294967295) >>> 0;
          if (!solid) {
            const set = coverage >= 0.5 ? EDGE_HEAVY : EDGE_LIGHT;
            cellFlag[i] = CELL_SOFT; cellColor[i] = this.fade(ir, ig, ib, Math.min(1, fog + 0.55 - 0.45 * coverage));
            cellGlyph[i] = set.charCodeAt((key >>> 8) % set.length); continue;
          }
          if (kind === INK_GLOW) {
            if (cellFlag[i] === CELL_SOLID) continue;
            const lum = (0.3 * ir + 0.59 * ig + 0.11 * ib) / 255, set = glyphs ?? GLOW_RAMP;
            cellFlag[i] = CELL_SOFT; cellColor[i] = this.fade(ir, ig, ib, fog);
            cellGlyph[i] = set.charCodeAt(glyphs ? (key >>> 8) % set.length : clamp(Math.floor(lum * set.length), 0, set.length - 1));
            continue;
          }
          cellFlag[i] = CELL_SOLID;
          const roll = hash3(key, Math.floor(t * 2.4 + (key % 997) / 97), 7);
          if (kind === INK_GLASS) {
            cellFill[i] = this.fade(ir, ig, ib, Math.min(1, 0.62 + fog * 0.38));
            const set = glyphs || SCALE_RAMP;
            cellColor[i] = roll < sparkle ? pack(...SPARKLES[key % SPARKLES.length]) : this.fade(ir, ig, ib, fog);
            cellGlyph[i] = set.charCodeAt((key >>> 8) % set.length); continue;
          }
          if (kind === INK_LIT) {
            cellFill[i] = this.fade(ir * 0.58, ig * 0.58, ib * 0.58, fog);
            const set = glyphs ?? '.:*';
            cellColor[i] = roll < sparkle ? pack(...SPARKLES[key % SPARKLES.length]) : this.fade(Math.min(255, ir * 1.05 + 50), Math.min(255, ig * 1.05 + 50), Math.min(255, ib * 1.05 + 50), fog);
            cellGlyph[i] = set.charCodeAt((key >>> 8) % set.length); continue;
          }
          const fill = this.fade(ir, ig, ib, fog); cellFill[i] = fill;
          const fr = fill >>> 16, fg = (fill >>> 8) & 255, fb = fill & 255;
          let set, gr, gg, gb;
          if (kind === INK_BODY) { set = glyphs || BODY_GLYPHS; [gr, gg, gb] = [fr * 1.6 + 44, fg * 1.6 + 40, fb * 1.6 + 36]; }
          else if (kind === INK_DARK) { set = glyphs || DARK_GLYPHS; [gr, gg, gb] = [fr * 1.7 + 34, fg * 1.7 + 30, fb * 1.7 + 30]; }
          else if (kind === INK_SPOT) { set = glyphs || SPOT_GLYPHS; [gr, gg, gb] = [fr * 0.4, fg * 0.4, fb * 0.4]; }
          else { set = glyphs || SCALE_RAMP; [gr, gg, gb] = [fr * 0.42, fg * 0.42, fb * 0.42]; }
          let glyph;
          if (glyphs || (kind !== INK_SCALE && kind !== INK_SHIMMER)) glyph = set.charCodeAt((key >>> 8) % set.length);
          else { const lum = (0.3 * fr + 0.59 * fg + 0.11 * fb) / 255, jitter = ((key >>> 4) % 3) - 1; glyph = set.charCodeAt(clamp(Math.floor((1 - lum) * (set.length - 0.01)) + jitter, 0, set.length - 1)); }
          cellGlyph[i] = glyph;
          const glints = kind === INK_SHIMMER ? sparkle : kind === INK_SCALE ? sparkle / 3 : 0;
          cellColor[i] = roll < glints ? pack(...SPARKLES[key % SPARKLES.length]) : pack(gr, gg, gb);
        }
      }
      line(x0, y0, x1, y1, color, fog, tip) {
        const { cellFlag, cellColor, cellGlyph, cw } = this, packed = this.fade(color[0], color[1], color[2], fog);
        const glyph = lineGlyph(Math.atan2(y1 - y0, x1 - x0)).charCodeAt(0), steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (cw * 0.5)));
        let last = -1;
        for (let s = 1; s <= steps; s++) {
          const i = this.cellIndex(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps);
          if (i < 0 || cellFlag[i] === CELL_SOLID) continue;
          cellFlag[i] = CELL_SOFT; cellColor[i] = packed; cellGlyph[i] = glyph; last = i;
        }
        if (tip && last >= 0) cellGlyph[last] = tip.charCodeAt(0);
      }
      dot(x, y, glyph, color, fog) {
        const i = this.cellIndex(x, y); if (i < 0 || this.cellFlag[i] === CELL_SOLID) return;
        this.cellFlag[i] = CELL_SOFT; this.cellColor[i] = this.fade(color[0], color[1], color[2], fog); this.cellGlyph[i] = glyph.charCodeAt(0);
      }
      spot(x, y, glyph, color, fill, fog) {
        const i = this.cellIndex(x, y); if (i < 0) return;
        this.cellFlag[i] = CELL_SOLID; this.cellFill[i] = this.fade(fill[0], fill[1], fill[2], fog);
        this.cellColor[i] = this.fade(color[0], color[1], color[2], fog); this.cellGlyph[i] = glyph.charCodeAt(0);
      }
      drawCells(ctx) {
        const { cols, rows, cw, ch, cellFlag, cellFill, cellColor, cellGlyph } = this, n = cols * rows;
        for (let i = 0; i < n; i++) {
          const flag = cellFlag[i]; if (!flag) continue;
          const x = (i % cols) * cw, y = ((i / cols) | 0) * ch;
          if (flag === CELL_SOLID) { const f = cellFill[i]; ctx.fillStyle = rgb(f >>> 16, (f >>> 8) & 255, f & 255); ctx.fillRect(x + 1, y + 1, cw - 1, ch - 1); }
          const g = cellColor[i]; ctx.fillStyle = rgb(g >>> 16, (g >>> 8) & 255, g & 255);
          ctx.fillText(String.fromCharCode(cellGlyph[i]), x + cw / 2, y + ch / 2 + 1);
        }
      }
    }

    const states = new WeakMap();
    let mainFlock = null;
    if (typeof window !== 'undefined') {
      window.__agyPocketAnimalTap = (x, y) => { if (mainFlock) mainFlock.startle(x, y); };
    }
    return function renderPocketAnimal(ctx, width, height, theme, seconds, strength, fx) {
      const animalKey = String(theme.id).replace(/-(ink|paper)$/, '');
      const animal = ANIMALS[animalKey];
      if (!animal) return;
      const isPreview = height <= 220;
      const dpr = isPreview ? 1 : (ctx.getTransform().a || 1);
      const baseDetail = animal.defaults.detail ?? 1.3;
      const scaleMul = fx?.scale === 'fine' ? 1.2 : fx?.scale === 'chunky' ? 0.72 : 1.0;
      const detail = isPreview ? 0.62 : clamp(baseDetail * scaleMul, 0.5, 2.0);
      let st = states.get(ctx);
      if (!st || st.animalKey !== animalKey) {
        const tuning = { ...animal.defaults, detail };
        const flock = new Flock(animal, tuning, isPreview ? 3 : undefined);
        const renderer = new AsciiRenderer(tuning);
        renderer.setAnimal(animal, tuning);
        st = { animalKey, animal, tuning, flock, renderer, lastSec: seconds, acc: 0, width: 0, height: 0, dpr: 0, detail, lastPulse: 0 };
        states.set(ctx, st);
      }
      if (!isPreview) mainFlock = st.flock;
      const mode = theme.light ? 'light' : 'dark';
      if (st.renderer.theme !== mode) st.renderer.setTheme(mode);
      if (st.width !== width || st.height !== height || st.dpr !== dpr || st.detail !== detail) {
        const first = st.width === 0;
        st.width = width; st.height = height; st.dpr = dpr; st.detail = detail; st.tuning.detail = detail;
        st.renderer.resize(width, height, dpr);
        st.flock.resize(width, height);
        if (first) for (let i = 0; i < 120; i++) st.flock.step(1 / 60);
      }
      const e = fx?.energy || 0;
      st.tuning.speed = st.animal.defaults.speed * (1 + 0.75 * e);
      const p = fx?.pulse || 0;
      if (!isPreview && p > 0.85 && st.lastPulse <= 0.85) st.flock.startle(width * 0.5, height * 0.8);
      st.lastPulse = p;
      let dt = seconds - st.lastSec;
      st.lastSec = seconds;
      if (dt < 0 || dt > 0.25) dt = 1 / 60;
      st.acc += dt;
      let steps = 0;
      while (st.acc >= 1 / 60 && steps < 4) { st.flock.step(1 / 60); st.acc -= 1 / 60; steps++; }
      if (steps === 4) st.acc = 0;
      st.renderer.render(ctx, st.flock, dt || (1 / 60), strength);
    };
  })();

  // Cells are whole device pixels and live on a persistent layer; only cells whose glyph, colour or tile changed are repainted.
  // calm: optional {l, r} in CSS px, the live conversation column; without it the centre third is kept calm.
  // fx: optional {energy, pulse} in 0..1. energy brightens the character field while agents run; pulse drives a
  // ripple that spreads out from the composer when an agent finishes.
  return function draw(ctx, width, height, theme, seconds, strength = 1, calm, fx) {
    if (!(width > 0 && height > 0)) return;
    if (theme && (theme.id?.endsWith('-ink') || theme.id?.endsWith('-paper'))) {
      pocketAnimals(ctx, width, height, theme, seconds, strength, fx);
      return;
    }
    const glyphs = fx?.glyphs && GLYPHS[fx.glyphs] ? fx.glyphs : 'ascii';
    const sc = SCENES[theme.id] || SCENES.clouds, k = ctx.getTransform().a || 1, base = height > 220 ? (SCALES[fx?.scale] || 14) : Math.max(3.5, height / 24);
    const ah = Math.max(3, Math.round(base * k)), aw = Math.max(2, Math.round(base * .66 * k)), cw = aw / k, ch = ah / k;
    const cols = Math.ceil(width / cw), rows = Math.ceil(height / ch), n = cols * rows, A = width / height, half = A / 2, gap = aw >= 6 ? 1 : 0;
    let st = cache.get(ctx); if (!st) { st = {}; cache.set(ctx, st); }
    const key = width + '|' + height + '|' + theme.id + '|' + k + '|' + glyphs + '|' + base;
    if (st.key !== key) {
      st.key = key; st.frameKey = ''; st.bg = background(width, height, theme, sc, k, cw, ch); st.K = new Int32Array(n).fill(-1); st.V = new Float32Array(n); st.C = new Uint8Array(n); st.T = new Uint8Array(n); st.G = new Int8Array(n);
      st.layer = st.layer || document.createElement('canvas'); st.layer.width = cols * aw; st.layer.height = rows * ah; st.lg = st.layer.getContext('2d'); st.atlas = atlasFor(theme.id, sc, theme, aw, ah, glyphs);
    }
    const frameKey = seconds + '|' + (calm ? calm.l + ',' + calm.r + ',' + (calm.t ?? '') : '') + '|' + (fx?.energy || 0) + '|' + (fx?.pulse || 0);
    if (st.frameKey !== frameKey) {
      st.frameKey = frameKey;
      const K = st.K, lg = st.lg, atlas = st.atlas, pal = sc.pal, inkRow = pal.length, phase = Math.floor(seconds * 2.2);
      o.cw = cw / height; o.ch = ch / height; o.e = fx?.energy || 0; o.p = fx?.pulse || 0; sc.pre?.(seconds, A, o);
      const cl = calm ? calm.l / height : -1, cr = calm ? calm.r / height : -1;
      const topH = calm?.t != null ? (calm.t / height) : (height > 220 ? 38 / height : 0);
      const glowUp = 1 + .35 * (fx?.energy || 0), fp = fx?.pulse || 0, rx = cl >= 0 && cr > cl ? (cl + cr) / 2 : half, ry = .92;
      const rr = (1 - fp * fp) * Math.hypot(Math.max(rx, A - rx), ry) * 1.05, band = .07, amp = .45 + .75 * fp;
      const V = st.V, C = st.C, T = st.T, G = st.G;
      // Pass 1: ask the scene for every cell, so pass 2 can compare neighbours.
      for (let j = 0, p = 0; j < rows; j++) {
        const y = (j + .5) * ch / height;
        for (let i = 0; i < cols; i++, p++) {
          const x = (i + .5) * cw / height;
          o.v = 0; o.c = 0; o.t = 0; o.g = -1; sc.f(x, y, seconds, A, o, i, j);
          // Finish ripple: a bright ring with a fainter echo behind it, drawn over everything except solid subjects.
          if (fp > 0 && !o.t) {
            const d = Math.hypot(x - rx, y - ry), q = Math.max(1 - Math.abs(d - rr) / band, .55 * (1 - Math.abs(d - rr * .72) / band));
            if (q > 0) { const rv = q * amp; if (rv > o.v) { if (o.v < .06) o.c = 0; o.v = rv; o.g = -1; } }
          }
          V[p] = o.v; C[p] = o.c; T[p] = o.t ? 1 : 0; G[p] = o.g;
        }
      }
      // What a cell shows, for outline purposes: a solid colour, a bright glyph colour, or nothing.
      const cls = q => T[q] ? C[q] : V[q] * glowUp > .3 ? 32 + C[q] : -1;
      // Pass 2: outside the chat column draw normally; behind it the scene becomes a line sketch of the same shapes.
      for (let j = 0, p = 0; j < rows; j++) {
        const y = (j + .5) * ch / height;
        const ey = topH > 0 ? sm(0, .035, y - topH) : 1;
        for (let i = 0; i < cols; i++, p++) {
          const x = (i + .5) * cw / height;
          const ex = cl < 0 ? sm(A * .17, A * .33, Math.abs(x - half)) : sm(-.01, .1, Math.max(cl - x, x - cr));
          // Dithered handover, so the picture breaks up into the sketch rather than ending at a line.
          const sketch = ex < 1 && hash(i * 7 + 3, j * 11 + 5) >= ex;
          let tile = T[p], c = C[p], g = 0, b = 3, dl = 3;
          if (sketch) {
            tile = 0; const me = cls(p);
            if (me >= 0) {
              const up = j > 0 && cls(p - cols) !== me, dn = j < rows - 1 && cls(p + cols) !== me, lf = i > 0 && cls(p - 1) !== me, rt = i < cols - 1 && cls(p + 1) !== me;
              c = me & 31;
              const sides = up + dn + lf + rt;
              // Cells exposed on three or four sides are specks too small to outline: keep them as a dot.
              if (sides > 2) { g = 1; dl = 1; }
              else if (sides) { g = (up && lf) || (dn && rt) ? 17 : (up && rt) || (dn && lf) ? 18 : up || dn ? 3 : 16; dl = 1; }
              // Insides of solid shapes get a sparse stipple so fills still read.
              else if (me < 32 && (i + 2 * j) % 4 === 0) { g = 1; b = 2; dl = 0; }
            }
            if (ey < 1 && hash(i, j * 3) > ey) g = 0;
          } else {
            // Solid subjects thin out into a dither where they dissolve into the titlebar.
            if (tile && hash(i * 3 + 1, j * 5 + 2) > ey * 1.8) { tile = 0; V[p] = .5; G[p] = hash(i, j) > .45 ? 2 : 1; }
            if (tile) g = G[p] >= 0 ? G[p] : TG[Math.floor(hash(i + (hash(i, j + phase * 31) > .88 ? phase : 0), j) * TG.length)];
            else { const v = V[p] * glowUp * ey; g = v < .06 ? 0 : G[p] >= 0 ? (v > .12 ? G[p] : 0) : Math.min(11, 1 + Math.floor(v * 11)); b = v > .7 ? 3 : v > .45 ? 2 : v > .25 ? 1 : 0; }
          }
          if (ey <= 0) { g = 0; tile = 0; }
          const shade = tile && ((p * 2654435761) >>> 0) % 3 === 0 ? 1 : 0;
          const kk = g ? g | c << 5 | tile << 9 | b << 10 | shade << 12 | dl << 13 : 0;
          if (kk === K[p]) continue; K[p] = kk;
          const X = i * aw, Y = j * ah, D = DIM[dl]; lg.clearRect(X, Y, aw, ah); if (!g) continue;
          if (tile) { lg.globalAlpha = shade ? .78 : .94; lg.fillStyle = pal[c]; lg.fillRect(X + gap, Y + gap, aw - gap, ah - gap); lg.globalAlpha = sc.inkA || .5; lg.drawImage(atlas, g * aw, inkRow * ah, aw, ah, X, Y, aw, ah); }
          else { lg.globalAlpha = ALPHA[b] * D; lg.drawImage(atlas, g * aw, c * ah, aw, ah, X, Y, aw, ah); }
        }
      }
    }
    ctx.save(); ctx.globalAlpha = 1; ctx.drawImage(st.bg, 0, 0, width, height);
    ctx.globalAlpha = strength; ctx.drawImage(st.layer, 0, 0, cols * cw, rows * ch); ctx.restore();
  };
})();
