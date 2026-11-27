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
      const ASAGI_BLUE = [108, 148, 182], SAKURA_PINK = [244, 172, 194], HI_ORANGE = [242, 92, 36];
      const VARIETIES = ['kohaku', 'sanke', 'showa', 'ogon', 'chagoi', 'asagi', 'hiutsuri', 'sakuraogon', 'tancho'];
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
          const scaleShade = 1 + 0.08 * Math.sin(s * 68 + a * 44) * (1 - 0.3 * across);
          switch (VARIETIES[f.id % VARIETIES.length]) {
            case 'kohaku': return patch && s < 0.8 ? setInk(out, RED[0] * scaleShade, RED[1] * scaleShade, RED[2]) : setInk(out, white[0] * scaleShade, white[1] * scaleShade, white[2]);
            case 'sanke':
              if (hash3(Math.round(s * 30), Math.round(a * 60), f.id) > 0.88 && s > 0.15) return setInk(out, BLACK[0], BLACK[1], BLACK[2], INK_DARK);
              return patch && s < 0.8 ? setInk(out, RED[0] * scaleShade, RED[1] * scaleShade, RED[2]) : setInk(out, white[0] * scaleShade, white[1] * scaleShade, white[2]);
            case 'showa':
              if (blotch(s, a, seed + 4) > 0.52) return setInk(out, white[0] * scaleShade, white[1] * scaleShade, white[2]);
              return patch ? setInk(out, RED[0] * scaleShade, RED[1] * scaleShade, RED[2]) : setInk(out, BLACK[0], BLACK[1], BLACK[2], INK_DARK, '%#');
            case 'ogon': return setInk(out, GOLD[0] * scaleShade, GOLD[1] * scaleShade, GOLD[2] * scaleShade, INK_SHIMMER);
            case 'asagi':
              if (across > 0.72 && s > 0.15 && s < 0.78) return setInk(out, RED[0], RED[1], RED[2], INK_SCALE);
              return setInk(out, ASAGI_BLUE[0] * scaleShade, ASAGI_BLUE[1] * scaleShade, ASAGI_BLUE[2] * scaleShade, INK_SHIMMER, '.:~');
            case 'hiutsuri':
              return blotch(s, a, seed + 2.5) > 0.15 ? setInk(out, HI_ORANGE[0] * scaleShade, HI_ORANGE[1] * scaleShade, HI_ORANGE[2], INK_SCALE) : setInk(out, BLACK[0], BLACK[1], BLACK[2], INK_DARK, '%#');
            case 'sakuraogon':
              return blotch(s, a, seed + 7) > 0.2 ? setInk(out, SAKURA_PINK[0] * scaleShade, SAKURA_PINK[1] * scaleShade, SAKURA_PINK[2], INK_SHIMMER) : setInk(out, white[0] * scaleShade, white[1] * scaleShade, white[2], INK_SHIMMER);
            case 'tancho':
              if (s > 0.05 && s < 0.19 && aa < w * 0.65) return setInk(out, RED[0], RED[1], RED[2], INK_SCALE);
              return setInk(out, white[0] * scaleShade, white[1] * scaleShade, white[2], INK_SHIMMER);
            default: return setInk(out, ORANGE[0] * (1 - 0.15 * across) * scaleShade, ORANGE[1] * (1 - 0.15 * across) * scaleShade, ORANGE[2], INK_SHIMMER);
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

    const koiSakura = {
      ...koi,
      trail: { dark: [244, 172, 194], light: [198, 72, 114] },
      drawAll(fl, pen) {
        koi.drawAll(fl, pen);
        const t = pen.t, count = Math.max(8, Math.round((fl.width * fl.height) / 48000));
        const pCol = pen.theme === 'light' ? [214, 88, 128] : [255, 192, 214];
        const glyphs = ['*', '.', ',', '~'];
        for (let i = 0; i < count; i++) {
          const px = ((hash3(i, 1, 9) * fl.width + t * (16 + (i % 5) * 3) + Math.sin(t * 0.9 + i) * 24) % fl.width + fl.width) % fl.width;
          const py = ((hash3(i, 2, 9) * fl.height + t * (10 + (i % 3) * 4)) % fl.height + fl.height) % fl.height;
          pen.dot(px, py, glyphs[i % glyphs.length], pCol, 0.72 + (i % 3) * 0.1);
        }
      }
    };
    const manta = {
      defaults: { ...SHARED_TUNING, fog: 0.6, density: 1.4, size: 1.35, speed: 1.25, spread: 0.1, sway: 0.25, farthest: 0.35, farBias: 1.2, grip: 2.2, separation: 900, trail: 5.5, trailFade: 0.35, shimmer: 0.45, sparkle: 0.12, meander: 0.35 },
      trail: { dark: [92, 206, 255], light: [42, 84, 124] },
      create(base, fl) { return { ...base, phase: rand(0, Math.PI * 2), span: rand(140, 220), x: rand(0, fl.width || 800), y: rand(0, fl.height || 600), heading: rand(0, Math.PI * 2) }; },
      update(c, fl, dt) {
        if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) { c.x = rand(0, fl.width); c.y = rand(0, fl.height); }
        if (!Number.isFinite(c.heading)) c.heading = rand(0, Math.PI * 2);
        c.phase += dt * 2.2;
        const speed = fl.tuning.speed * 42;
        c.heading += Math.sin(fl.time * 0.4 + c.id * 1.9) * 0.45 * dt;
        c.x += Math.cos(c.heading) * speed * dt;
        c.y += Math.sin(c.heading) * speed * dt;
        const pad = c.span * 0.9;
        if (c.x < -pad) c.x = fl.width + pad; if (c.x > fl.width + pad) c.x = -pad;
        if (c.y < -pad) c.y = fl.height + pad; if (c.y > fl.height + pad) c.y = -pad;
      },
      draw(c, pen) {
        if (!Number.isFinite(c.span) || c.span < 10) c.span = 160 * (c.depth || 1);
        const out = pen.ink, t = pen.t, flap = Math.sin(c.phase);
        const body = pen.theme === 'light' ? [48, 58, 72] : [36, 48, 74];
        const rim = pen.theme === 'light' ? [196, 204, 214] : [132, 216, 255];
        const spot = pen.theme === 'light' ? [220, 224, 230] : [224, 246, 255];
        pen.shape(c, 0.72, (u, v) => {
          const av = Math.abs(v);
          const wingSpan = 0.56 * (1 - 0.14 * flap * av);
          if (u > -0.35 && u < 0.32) {
            const halfW = u > 0 ? (0.32 - u) * 1.45 : (u + 0.35) * 1.55;
            if (av > Math.min(wingSpan, halfW)) return false;
            if (av > Math.min(wingSpan, halfW) - 0.045) return setInk(out, rim[0], rim[1], rim[2], INK_SHIMMER, '~.');
            if (av < 0.14 && Math.sin(u * 26 + t * 2) > 0.65) return setInk(out, spot[0], spot[1], spot[2], INK_GLOW, 'o.');
            return setInk(out, body[0], body[1], body[2], INK_SHIMMER);
          }
          if (u <= -0.35 && u > -0.68 && av < 0.025) return setInk(out, rim[0], rim[1], rim[2], INK_DARK, '-');
          return false;
        });
        pen.shed(c.x, c.y, 0.35);
      }
    };
    const whale = {
      defaults: { ...SHARED_TUNING, fog: 0.62, density: 1.1, size: 1.6, speed: 0.9, spread: 0.05, sway: 0.15, farthest: 0.38, farBias: 1.1, grip: 2.0, separation: 1100, trail: 4.5, trailFade: 0.3, shimmer: 0.35, sparkle: 0.1, meander: 0.25 },
      trail: { dark: [128, 198, 255], light: [52, 74, 102] },
      create(base, fl) { return { ...base, phase: rand(0, Math.PI * 2), span: rand(190, 280), x: rand(0, fl.width || 800), y: rand(0, fl.height || 600), heading: rand(0, Math.PI * 2) }; },
      update(c, fl, dt) {
        if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) { c.x = rand(0, fl.width); c.y = rand(0, fl.height); }
        if (!Number.isFinite(c.heading)) c.heading = rand(0, Math.PI * 2);
        c.phase += dt * 1.4;
        const speed = fl.tuning.speed * 32;
        c.heading += Math.sin(fl.time * 0.25 + c.id * 2.1) * 0.22 * dt;
        c.x += Math.cos(c.heading) * speed * dt;
        c.y += Math.sin(c.heading) * speed * dt;
        const pad = c.span * 0.95;
        if (c.x < -pad) c.x = fl.width + pad; if (c.x > fl.width + pad) c.x = -pad;
        if (c.y < -pad) c.y = fl.height + pad; if (c.y > fl.height + pad) c.y = -pad;
      },
      draw(c, pen) {
        if (!Number.isFinite(c.span) || c.span < 10) c.span = 220 * (c.depth || 1);
        const out = pen.ink, t = pen.t;
        const back = pen.theme === 'light' ? [52, 62, 78] : [42, 62, 96];
        const belly = pen.theme === 'light' ? [182, 192, 204] : [168, 206, 242];
        pen.shape(c, 0.78, (u, v) => {
          const av = Math.abs(v + 0.03 * Math.sin(c.phase - u * 4));
          if (u > 0.12 && u < 0.38 && av < 0.42 && av > 0.12 && Math.abs(u - 0.25 + av * 0.25) < 0.06) {
            return setInk(out, belly[0], belly[1], belly[2], INK_GLASS, '/\\');
          }
          const w = u > 0.35 ? 0.14 * Math.sqrt(Math.max(0, 1 - ((u - 0.35) / 0.15) ** 2))
            : u > -0.35 ? 0.14 - 0.09 * ((0.35 - u) / 0.7)
            : u > -0.58 ? 0.05 + ((-0.35 - u) / 0.23) * 0.18 : 0;
          if (u < -0.58 || u > 0.5 || av > w) return false;
          if (u > 0.05 && Math.sin(v * 70) > 0.55) return setInk(out, belly[0], belly[1], belly[2], INK_SHIMMER, '=');
          if (hash3(Math.round(u * 40), Math.round(v * 40), c.id) > 0.93) return setInk(out, belly[0], belly[1], belly[2], INK_SPOT, 'o');
          return setInk(out, back[0], back[1], back[2], INK_SHIMMER);
        });
        pen.shed(c.x, c.y, 0.25);
      }
    };
    const lotus = {
      ...frogs,
      trail: { dark: [158, 242, 118], light: [64, 132, 52] },
      drawAll(fl, pen) {
        if (frogs.drawAll) frogs.drawAll(fl, pen);
        else for (const c of fl.creatures) frogs.draw(c, pen, fl);
        const t = pen.t, count = Math.max(10, Math.round((fl.width * fl.height) / 42000));
        const glowCol = pen.theme === 'light' ? [124, 168, 42] : [214, 244, 132];
        for (let i = 0; i < count; i++) {
          const px = ((hash3(i, 3, 5) * fl.width + Math.sin(t * 0.6 + i * 1.7) * 45) % fl.width + fl.width) % fl.width;
          const py = ((hash3(i, 7, 5) * fl.height + Math.cos(t * 0.5 + i * 1.3) * 35) % fl.height + fl.height) % fl.height;
          if (Math.sin(t * 2.4 + i * 2.1) > -0.2) pen.dot(px, py, i % 2 === 0 ? '*' : '+', glowCol, 0.85);
        }
      }
    };
    const crow = {
      ...cranes,
      trail: { dark: [148, 158, 182], light: [52, 56, 66] },
      draw(c, pen) {
        const out = pen.ink, flap = Math.sin(c.phase * 1.15);
        const body = pen.theme === 'light' ? [34, 36, 42] : [48, 54, 68];
        const edge = pen.theme === 'light' ? [82, 86, 98] : [132, 144, 174];
        pen.shape(c, 0.68, (u, v) => {
          const av = Math.abs(v);
          if (av < 0.045 && u > -0.32 && u < 0.32) return setInk(out, body[0], body[1], body[2], INK_DARK, '#%');
          if (u > -0.08 && u < 0.16 && av < 0.44 * (0.75 + 0.25 * flap)) {
            const sweep = u + av * 0.35;
            if (sweep > -0.14 && sweep < 0.14) return setInk(out, av > 0.34 ? edge[0] : body[0], av > 0.34 ? edge[1] : body[1], av > 0.34 ? edge[2] : body[2], INK_DARK, av > 0.34 ? '/\\' : '%');
          }
          return false;
        });
      }
    };
    const ANIMALS = { koi, 'koi-sakura': koiSakura, butterfly: butterflies, jellyfish, dragonfly: dragonflies, frog: frogs, crane: cranes, crab: crabs, manta, whale, lotus, crow };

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
        const fixed = isPreview ? 3 : (animalKey === 'manta' ? 5 : animalKey === 'whale' ? 3 : undefined);
        const flock = new Flock(animal, tuning, fixed);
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
"use strict";
const sharkScene = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/index.ts
  var index_exports = {};
  __export(index_exports, {
    AsciiRenderer: () => AsciiRenderer,
    GLIDER: () => GLIDER,
    LWSS: () => LWSS,
    Life: () => Life,
    OceanEngine: () => OceanEngine,
    World: () => World,
    flipH: () => flipH,
    flipV: () => flipV,
    paintGrid: () => paintGrid
  });

  // src/life.ts
  var GLIDER = [".O.", "..O", "OOO"];
  var LWSS = [".O..O", "O....", "O...O", "OOOO."];
  var flipH = (p) => p.map((row) => [...row].reverse().join(""));
  var flipV = (p) => [...p].reverse();
  var Life = class {
    cols = 0;
    rows = 0;
    cells = new Uint8Array(0);
    /** Generations alive, capped at 255. */
    age = new Uint8Array(0);
    next = new Uint8Array(0);
    /** Generations per second. */
    rate = 12;
    /** Birth cells where the wake field is above `sowAbove`. */
    sowing = false;
    sowAbove = 0.6;
    sowChance = 0.05;
    generation = 0;
    acc = 0;
    seed;
    constructor(seed = () => {
    }) {
      this.seed = seed;
    }
    resize(cols, rows) {
      this.cols = cols;
      this.rows = rows;
      this.cells = new Uint8Array(cols * rows);
      this.age = new Uint8Array(cols * rows);
      this.next = new Uint8Array(cols * rows);
      this.reset();
    }
    reset() {
      this.cells.fill(0);
      this.age.fill(0);
      this.generation = 0;
      this.acc = 0;
      this.seed(this);
    }
    set(c, r) {
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return;
      this.cells[r * this.cols + c] = 1;
      this.age[r * this.cols + c] = 0;
    }
    put(pattern, col, row) {
      for (let r = 0; r < pattern.length; r++) {
        for (let c = 0; c < pattern[r].length; c++) {
          if (pattern[r][c] === "O") this.set(col + c, row + r);
        }
      }
    }
    /** Random cells in a box; `density` is the fraction alive. */
    soup(c0, r0, c1, r1, density) {
      for (let r = Math.floor(r0); r < r1; r++) {
        for (let c = Math.floor(c0); c < c1; c++) {
          if (Math.random() < density) this.set(c, r);
        }
      }
    }
    population() {
      let n = 0;
      for (let i = 0; i < this.cells.length; i++) n += this.cells[i];
      return n;
    }
    /** Advance by wall time. `occupied` marks cells under sharks; `field` is the wake. */
    step(dt, occupied, field) {
      this.acc += dt;
      const period = 1 / this.rate;
      if (this.acc < period) return;
      this.acc = Math.min(this.acc - period, period);
      const { cols, rows, cells, next, age } = this;
      for (let r = 0; r < rows; r++) {
        const up = r > 0;
        const down = r < rows - 1;
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const left = c > 0;
          const right = c < cols - 1;
          let n = 0;
          if (up) {
            n += cells[i - cols];
            if (left) n += cells[i - cols - 1];
            if (right) n += cells[i - cols + 1];
          }
          if (left) n += cells[i - 1];
          if (right) n += cells[i + 1];
          if (down) {
            n += cells[i + cols];
            if (left) n += cells[i + cols - 1];
            if (right) n += cells[i + cols + 1];
          }
          next[i] = n === 3 || n === 2 && cells[i] === 1 ? 1 : 0;
        }
      }
      if (occupied) {
        for (let i = 0; i < next.length; i++) if (occupied[i]) next[i] = 0;
      }
      if (this.sowing && field) {
        for (let i = 0; i < next.length; i++) {
          if (!next[i] && field[i] > this.sowAbove && !(occupied && occupied[i]) && Math.random() < this.sowChance) {
            next[i] = 1;
            cells[i] = 0;
          }
        }
      }
      for (let i = 0; i < next.length; i++) age[i] = next[i] ? cells[i] ? Math.min(255, age[i] + 1) : 0 : 0;
      this.cells = next;
      this.next = cells;
      this.generation++;
    }
  };

  // src/math.ts
  var TAU = Math.PI * 2;
  var clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  var rand = (lo, hi) => lo + Math.random() * (hi - lo);
  var randInt = (lo, hi) => Math.floor(rand(lo, hi + 1));
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function angleDiff(a, b) {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }
  function hash3(x, y, z) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1442695041);
    h = Math.imul(h ^ h >>> 13, 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  var K1 = 1 / 260;
  var K2 = 1 / 310;
  var K3 = 1 / 190;
  var CURRENT_SCALE = 3400;
  function current(x, y, t, out) {
    const a = x * K1 + t * 0.07;
    const b = y * K2 - t * 0.05;
    const c = (x + y) * K3 + t * 0.11;
    out.x = (-K2 * Math.sin(a) * Math.sin(b) + 0.5 * K3 * Math.cos(c)) * CURRENT_SCALE;
    out.y = (-K1 * Math.cos(a) * Math.cos(b) - 0.5 * K3 * Math.cos(c)) * CURRENT_SCALE;
    return out;
  }

  // src/species.ts
  var SPECIES = [
    {
      name: "sardine",
      cruise: 36,
      maxSpeed: 64,
      minSpeed: 18,
      weight: 3,
      schoolSize: [18, 28],
      spacing: [1.8, 1.1],
      align: 1.6,
      cohesion: 1.6,
      jitter: 40,
      mill: 70,
      verticalDrag: 0.5
    },
    {
      name: "anchovy",
      cruise: 46,
      maxSpeed: 78,
      minSpeed: 22,
      weight: 3,
      schoolSize: [20, 32],
      spacing: [1.5, 1],
      align: 3.2,
      cohesion: 0.45,
      jitter: 30,
      mill: 0,
      verticalDrag: 1.4
    },
    {
      name: "silverside",
      cruise: 40,
      maxSpeed: 70,
      minSpeed: 20,
      weight: 3,
      schoolSize: [12, 20],
      spacing: [2, 1.1],
      align: 2.4,
      cohesion: 1.1,
      jitter: 35,
      mill: 0,
      verticalDrag: 1.6
    },
    {
      name: "mackerel",
      cruise: 32,
      maxSpeed: 60,
      minSpeed: 16,
      weight: 2,
      schoolSize: [5, 9],
      spacing: [2.6, 1.3],
      align: 2,
      cohesion: 0.9,
      jitter: 25,
      mill: 0,
      verticalDrag: 2
    },
    {
      name: "goby",
      cruise: 26,
      maxSpeed: 56,
      minSpeed: 10,
      weight: 1,
      schoolSize: [8, 12],
      spacing: [1.4, 1.1],
      align: 0.35,
      cohesion: 1.4,
      jitter: 110,
      mill: 0,
      verticalDrag: 0.3
    }
  ];
  var TOTAL_WEIGHT = SPECIES.reduce((sum, s) => sum + s.weight, 0);
  function pickSpecies() {
    let r = Math.random() * TOTAL_WEIGHT;
    for (let i = 0; i < SPECIES.length; i++) {
      r -= SPECIES[i].weight;
      if (r <= 0) return i;
    }
    return 0;
  }

  // src/world.ts
  var SHARK_NODES = 20;
  var DEFAULT_SHARKS = [
    { kind: "classic", size: 1 },
    { kind: "classic", size: 0.7 },
    { kind: "classic", size: 0.84 },
    { kind: "classic", size: 0.77 }
  ];
  var FISH_SEPARATION_K = 420;
  var FISH_ALIGN_K = 1.4;
  var FISH_COHESION_K = 1;
  var FISH_FLEE_K = 1100;
  var BLIND_COS = -0.6;
  var World = class {
    /**
     * fishCount overrides the area-based population (the sidebar wants a single small school).
     * clearCentre keeps a soft ellipse in the middle free for a headline; off for a plain tank.
     * contain keeps every shark wholly in frame instead of letting bodies dip off the edges.
     */
    constructor(sharkSpecs = DEFAULT_SHARKS, fishCount, clearCentre = true, contain = false) {
      this.sharkSpecs = sharkSpecs;
      this.fishCount = fishCount;
      this.clearCentre = clearCentre;
      this.contain = contain;
    }
    sharkSpecs;
    fishCount;
    clearCentre;
    contain;
    width = 0;
    height = 0;
    time = 0;
    fish = [];
    sharks = [];
    events = [];
    pointer = { x: 0, y: 0, active: false };
    /** Fish neighbourhood radius; the spatial hash bucket size matches it. */
    perception = 60;
    /** Per-species personal space in px (x, y). */
    sepX = [];
    sepY = [];
    foreignSep = 40;
    bucketCols = 0;
    bucketRows = 0;
    bucketHead = new Int32Array(0);
    bucketCount = new Uint16Array(0);
    bucketNext = new Int32Array(0);
    lastSpawn = 0;
    tmp = { x: 0, y: 0 };
    /** How far every part of a contained shark keeps from the frame: fins and tail lobes reach about this far out. */
    insetFor(length) {
      return length * 0.3;
    }
    /** Slide a spine so none of it lies within `inset` of the frame. */
    fitInFrame(nodes, inset) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let k = 0; k < SHARK_NODES; k++) {
        const x = nodes[k * 2];
        const y = nodes[k * 2 + 1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const sx = minX < inset ? inset - minX : maxX > this.width - inset ? this.width - inset - maxX : 0;
      const sy = minY < inset ? inset - minY : maxY > this.height - inset ? this.height - inset - maxY : 0;
      if (sx === 0 && sy === 0) return;
      for (let k = 0; k < SHARK_NODES; k++) {
        nodes[k * 2] += sx;
        nodes[k * 2 + 1] += sy;
      }
    }
    resize(width, height, cellW, cellH) {
      const first = this.width === 0;
      this.width = width;
      this.height = height;
      this.sepX = SPECIES.map((sp) => sp.spacing[0] * cellW);
      this.sepY = SPECIES.map((sp) => sp.spacing[1] * cellH);
      this.perception = Math.max(cellH * 3, cellW * 5.5);
      this.foreignSep = cellW * 3;
      if (first || this.fish.length === 0) {
        this.seed();
        return;
      }
      for (const f of this.fish) {
        f.x = clamp(f.x, 0, width);
        f.y = clamp(f.y, 0, height);
      }
    }
    seed() {
      const { width: W, height: H } = this;
      const minSide = Math.min(W, H);
      const baseLength = clamp(minSide * 0.44, 170, 430);
      const sharkCount = this.sharkSpecs.length;
      this.sharks = [];
      for (let i = 0; i < sharkCount; i++) {
        const { kind, size } = this.sharkSpecs[i];
        const length = baseLength * size;
        const inset = this.insetFor(length);
        const orbitRadius = this.contain ? Math.max(minSide * 0.1, Math.min(minSide * rand(0.28, 0.4), H / 2 - inset - length * 0.1, (W / 2 - inset) / (W / minSide * 0.9))) : minSide * rand(0.28, 0.4);
        const a = i / sharkCount * TAU + rand(-0.4, 0.4);
        const orbitDir = i % 2 === 0 ? 1 : -1;
        const x = W / 2 + Math.cos(a) * orbitRadius * (W / minSide) * 0.9;
        const y = H / 2 + Math.sin(a) * orbitRadius;
        const heading = a + orbitDir * Math.PI / 2;
        const nodes = new Float32Array(SHARK_NODES * 2);
        const seg = length / (SHARK_NODES - 1);
        for (let n = 0; n < SHARK_NODES; n++) {
          nodes[n * 2] = x - Math.cos(heading) * seg * n;
          nodes[n * 2 + 1] = y - Math.sin(heading) * seg * n;
        }
        if (this.contain) this.fitInFrame(nodes, inset);
        this.sharks.push({
          id: i + 1,
          kind,
          length,
          nodes,
          heading,
          speed: 30,
          phase: rand(0, TAU),
          turn: 0,
          hunger: rand(0.25, 0.75),
          wander: 0,
          orbitDir,
          orbitRadius,
          target: null,
          retargetAt: 0,
          depth: clamp(size, 0, 1)
        });
      }
      this.sharks.sort((a, b) => a.length - b.length);
      const total = this.fishCount ?? clamp(Math.round(W * H / 4400), 85, 340);
      this.fish = [];
      while (this.fish.length < total) {
        const species = pickSpecies();
        const sp = SPECIES[species];
        const size = Math.min(randInt(sp.schoolSize[0], sp.schoolSize[1]), total - this.fish.length);
        const millDir = Math.random() < 0.5 ? 1 : -1;
        const cx = rand(W * 0.06, W * 0.94);
        const cy = rand(H * 0.08, H * 0.92);
        const dir = (Math.random() < 0.5 ? 0 : Math.PI) + rand(-0.5, 0.5);
        for (let k = 0; k < size; k++) {
          this.fish.push({
            x: cx + rand(-1, 1) * this.sepX[species] * Math.sqrt(size),
            y: cy + rand(-1, 1) * this.sepY[species] * Math.sqrt(size) * 0.6,
            vx: Math.cos(dir) * sp.cruise,
            vy: Math.sin(dir) * sp.cruise,
            species,
            alarm: 0,
            alive: true,
            respawnAt: 0,
            phase: rand(0, TAU),
            turn: 0,
            depth: rand(0.55, 1),
            millDir
          });
        }
      }
      this.bucketNext = new Int32Array(this.fish.length);
    }
    splash(x, y) {
      this.events.push({ kind: "splash", x, y });
      const r = 240;
      for (const f of this.fish) {
        if (!f.alive) continue;
        const dx = f.x - x;
        const dy = f.y - y;
        const d = Math.hypot(dx, dy);
        if (d > r || d < 1e-3) continue;
        const k = (1 - d / r) * 260;
        f.vx += dx / d * k;
        f.vy += dy / d * k;
        f.alarm = 1;
      }
    }
    step(dt) {
      this.time += dt;
      this.rebuildHash();
      this.stepFish(dt);
      this.stepSharks(dt);
      this.respawn();
    }
    rebuildHash() {
      const size = this.perception;
      const pad = 2;
      this.bucketCols = Math.ceil(this.width / size) + pad * 2;
      this.bucketRows = Math.ceil(this.height / size) + pad * 2;
      const n = this.bucketCols * this.bucketRows;
      if (this.bucketHead.length !== n) {
        this.bucketHead = new Int32Array(n);
        this.bucketCount = new Uint16Array(n);
      }
      this.bucketHead.fill(-1);
      this.bucketCount.fill(0);
      if (this.bucketNext.length !== this.fish.length) {
        this.bucketNext = new Int32Array(this.fish.length);
      }
      for (let i = 0; i < this.fish.length; i++) {
        const f = this.fish[i];
        if (!f.alive) continue;
        const b = this.bucketOf(f.x, f.y);
        this.bucketNext[i] = this.bucketHead[b];
        this.bucketHead[b] = i;
        this.bucketCount[b]++;
      }
    }
    bucketOf(x, y) {
      const size = this.perception;
      const c = clamp(Math.floor(x / size) + 2, 0, this.bucketCols - 1);
      const r = clamp(Math.floor(y / size) + 2, 0, this.bucketRows - 1);
      return r * this.bucketCols + c;
    }
    stepFish(dt) {
      const { fish, sharks, pointer, width: W, height: H, time } = this;
      const R = this.perception;
      const R2 = R * R;
      const foreignSep = this.foreignSep;
      const size = this.perception;
      const cols = this.bucketCols;
      const rows = this.bucketRows;
      const head = this.bucketHead;
      const next = this.bucketNext;
      const cur = this.tmp;
      const calmDecay = Math.exp(-dt * 0.7);
      const contagion = Math.min(1, dt * 6);
      for (let i = 0; i < fish.length; i++) {
        const f = fish[i];
        if (!f.alive) continue;
        const sp = SPECIES[f.species];
        const spread = 1 + 1.8 * f.alarm;
        const sepX = this.sepX[f.species] * spread;
        const sepY = this.sepY[f.species] * spread;
        const speed = Math.hypot(f.vx, f.vy) || 1;
        const hx = f.vx / speed;
        const hy = f.vy / speed;
        let ax = 0;
        let ay = 0;
        let sx = 0;
        let sy = 0;
        let avx = 0;
        let avy = 0;
        let cx = 0;
        let cy = 0;
        let n = 0;
        let neighbourAlarm = 0;
        const bc = clamp(Math.floor(f.x / size) + 2, 0, cols - 1);
        const br = clamp(Math.floor(f.y / size) + 2, 0, rows - 1);
        for (let r = Math.max(0, br - 1); r <= Math.min(rows - 1, br + 1); r++) {
          for (let c = Math.max(0, bc - 1); c <= Math.min(cols - 1, bc + 1); c++) {
            let j = head[r * cols + c];
            while (j !== -1) {
              if (j !== i) {
                const o = fish[j];
                const dx = o.x - f.x;
                const dy = o.y - f.y;
                const d2 = dx * dx + dy * dy;
                if (d2 < R2 && d2 > 1e-6) {
                  const d = Math.sqrt(d2);
                  if ((dx * hx + dy * hy) / d > BLIND_COS) {
                    const qx = dx / sepX;
                    const qy = dy / sepY;
                    const q2 = qx * qx + qy * qy;
                    if (q2 < 1) {
                      const q = Math.sqrt(q2) || 1e-3;
                      const k = (1 - q) / q;
                      sx -= qx * k;
                      sy -= qy * k;
                    }
                    if (o.species === f.species) {
                      avx += o.vx;
                      avy += o.vy;
                      cx += dx;
                      cy += dy;
                      n++;
                    } else if (d < foreignSep) {
                      const k = (1 - d / foreignSep) / d * 0.6;
                      sx -= dx * k;
                      sy -= dy * k;
                    }
                    if (o.alarm > neighbourAlarm) neighbourAlarm = o.alarm;
                  }
                }
              }
              j = next[j];
            }
          }
        }
        ax += sx * FISH_SEPARATION_K;
        ay += sy * FISH_SEPARATION_K;
        if (n > 0) {
          const alignK = FISH_ALIGN_K * sp.align;
          const cohesionK = FISH_COHESION_K * sp.cohesion * (1 - 0.8 * f.alarm);
          ax += (avx / n - f.vx) * alignK + cx / n * cohesionK;
          ay += (avy / n - f.vy) * alignK + cy / n * cohesionK;
          if (sp.mill > 0) {
            const cl = Math.hypot(cx, cy) || 1;
            ax += -cy / cl * f.millDir * sp.mill * (1 - f.alarm);
            ay += cx / cl * f.millDir * sp.mill * (1 - f.alarm);
          }
        }
        let fear = 0;
        for (const sh of sharks) {
          const fearR = sh.length * 0.6 + 60;
          let best = Infinity;
          let bx = 0;
          let by = 0;
          for (let k = 0; k <= 12; k += 3) {
            const nx = sh.nodes[k * 2];
            const ny = sh.nodes[k * 2 + 1];
            const d2 = (f.x - nx) ** 2 + (f.y - ny) ** 2;
            if (d2 < best) {
              best = d2;
              bx = nx;
              by = ny;
            }
          }
          const d = Math.sqrt(best);
          if (d >= fearR || d < 1e-3) continue;
          let w = 1 - d / fearR;
          w *= w;
          const awayX = (f.x - bx) / d;
          const awayY = (f.y - by) / d;
          const shx = Math.cos(sh.heading);
          const shy = Math.sin(sh.heading);
          const side = shx * (f.y - sh.nodes[1]) - shy * (f.x - sh.nodes[0]) >= 0 ? 1 : -1;
          ax += (awayX * 0.7 - shy * side * 0.9) * FISH_FLEE_K * w;
          ay += (awayY * 0.7 + shx * side * 0.9) * FISH_FLEE_K * w;
          fear = Math.max(fear, Math.sqrt(w));
        }
        if (pointer.active) {
          const pr = 130;
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d < pr && d > 1e-3) {
            const w = (1 - d / pr) ** 2;
            ax += dx / d * FISH_FLEE_K * w;
            ay += dy / d * FISH_FLEE_K * w;
            fear = Math.max(fear, Math.sqrt(w) * 0.8);
          }
        }
        let alarm = Math.max(f.alarm * calmDecay, fear);
        const relayed = neighbourAlarm * 0.86;
        if (relayed > alarm) alarm += (relayed - alarm) * contagion;
        f.alarm = alarm;
        const m = 36;
        if (f.x < m) ax += (m - f.x) * 7;
        else if (f.x > W - m) ax -= (f.x - (W - m)) * 7;
        if (f.y < m) ay += (m - f.y) * 7;
        else if (f.y > H - m) ay -= (f.y - (H - m)) * 7;
        current(f.x, f.y, time, cur);
        ax += cur.x * 0.5 + (Math.random() - 0.5) * sp.jitter;
        ay += cur.y * 0.5 + (Math.random() - 0.5) * sp.jitter;
        ay -= f.vy * sp.verticalDrag * (1 - 0.7 * f.alarm);
        const preferred = sp.cruise * (1 + 1.3 * f.alarm);
        ax += (preferred - speed) * hx * 1.6;
        ay += (preferred - speed) * hy * 1.6;
        const before = Math.atan2(f.vy, f.vx);
        f.vx += ax * dt;
        f.vy += ay * dt;
        const maxSpeed = sp.maxSpeed * (1 + 1.8 * f.alarm);
        const s = Math.hypot(f.vx, f.vy);
        if (s > maxSpeed) {
          f.vx *= maxSpeed / s;
          f.vy *= maxSpeed / s;
        } else if (s < sp.minSpeed && s > 1e-3) {
          f.vx *= sp.minSpeed / s;
          f.vy *= sp.minSpeed / s;
        }
        f.turn += (angleDiff(before, Math.atan2(f.vy, f.vx)) / dt - f.turn) * Math.min(1, dt * 8);
        f.phase += dt * (7 + Math.hypot(f.vx, f.vy) * 0.12);
        f.x = clamp(f.x + f.vx * dt, -60, W + 60);
        f.y = clamp(f.y + f.vy * dt, -60, H + 60);
      }
    }
    stepSharks(dt) {
      const { sharks, width: W, height: H, time } = this;
      const minSide = Math.min(W, H);
      const cxW = W / 2;
      const cyW = H / 2;
      for (const sh of sharks) {
        const L = sh.length;
        const nodes = sh.nodes;
        const hx = nodes[0];
        const hy = nodes[1];
        sh.hunger = Math.min(1, sh.hunger + dt * 0.03);
        let dx = Math.cos(sh.heading);
        let dy = Math.sin(sh.heading);
        sh.wander = clamp(sh.wander + (Math.random() - 0.5) * dt * 3.2, -1.1, 1.1);
        dx += Math.cos(sh.heading + sh.wander) * 0.45;
        dy += Math.sin(sh.heading + sh.wander) * 0.45;
        if (time >= sh.retargetAt) {
          sh.target = this.findPrey(sh);
          sh.retargetAt = time + 0.45;
        }
        const t = sh.target;
        let hunting = false;
        let closing = 0;
        if (t && t.alive && sh.hunger > 0.3) {
          const tx = t.x + t.vx * 0.35 - hx;
          const ty = t.y + t.vy * 0.35 - hy;
          const d = Math.hypot(tx, ty) || 1;
          const w = 1.4 + 2.6 * sh.hunger;
          dx += tx / d * w;
          dy += ty / d * w;
          hunting = true;
          closing = clamp(1 - d / (L * 0.9), 0, 1);
        } else {
          const rx = (hx - cxW) / (W / minSide);
          const ry = hy - cyW;
          const r = Math.hypot(rx, ry) || 1;
          const radius = sh.orbitRadius * (1 + 0.15 * Math.sin(time * 0.05 + sh.id));
          const radial = clamp((radius - r) / radius, -1, 1);
          dx += (-ry / r * sh.orbitDir + rx / r * radial * 0.9) * 0.55;
          dy += (rx / r * sh.orbitDir + ry / r * radial * 0.9) * 0.55;
        }
        for (const other of sharks) {
          if (other === sh) continue;
          for (let k = 0; k < SHARK_NODES; k += 4) {
            const ox = hx - other.nodes[k * 2];
            const oy = hy - other.nodes[k * 2 + 1];
            const d = Math.hypot(ox, oy);
            const range = (L + other.length) * 0.45;
            if (d < range && d > 1e-3) {
              const w = (1 - d / range) * 3;
              dx += ox / d * w;
              dy += oy / d * w;
            }
          }
        }
        const ex = (hx - cxW) / (W * 0.3);
        const ey = (hy - cyW) / (H * 0.16);
        const e2 = ex * ex + ey * ey;
        if (this.clearCentre && e2 < 1) {
          const e = Math.sqrt(e2) || 1e-3;
          const w = (1 - e) * (hunting ? 1 : 2.5);
          dx += ex / e * w;
          dy += ey / e * w;
        }
        const inset = this.insetFor(L);
        if (this.contain) {
          const band = L * 0.65;
          let minX = hx;
          let maxX = hx;
          let minY = hy;
          let maxY = hy;
          for (let k = 1; k < SHARK_NODES; k++) {
            const x = nodes[k * 2];
            const y = nodes[k * 2 + 1];
            if (x < minX) minX = x;
            else if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            else if (y > maxY) maxY = y;
          }
          let px = 0;
          let py = 0;
          if (minX - inset < band) px += 1 - (minX - inset) / band;
          if (W - inset - maxX < band) px -= 1 - (W - inset - maxX) / band;
          if (minY - inset < band) py += 1 - (minY - inset) / band;
          if (H - inset - maxY < band) py -= 1 - (H - inset - maxY) / band;
          const m = Math.hypot(px, py);
          if (m > 1e-3) {
            const w = Math.sqrt(Math.min(1, m)) * 8;
            dx += px / m * w;
            dy += py / m * w;
          }
        } else {
          const over = Math.max(-hx, hx - W, -hy, hy - H);
          if (over > -L * 0.05) {
            const w = clamp((over + L * 0.05) / (L * 0.35), 0, 1) * 3.5;
            const toX = cxW - hx;
            const toY = cyW - hy;
            const d = Math.hypot(toX, toY) || 1;
            dx += toX / d * w;
            dy += toY / d * w;
          }
        }
        const desired = Math.atan2(dy, dx);
        const agility = Math.min(hunting ? 1.7 + closing : 0.8, sh.speed / (L * 0.22));
        const maxTurn = agility * dt;
        const turned = clamp(angleDiff(sh.heading, desired), -maxTurn, maxTurn);
        sh.heading += turned;
        sh.turn += (turned / dt - sh.turn) * Math.min(1, dt * 3);
        const cruise = 30 + L * 0.04;
        const targetSpeed = hunting ? cruise * (1.45 + closing * 1.5) : cruise;
        sh.speed += (targetSpeed - sh.speed) * Math.min(1, dt * 1.1);
        sh.phase += dt * (2 + sh.speed / 24);
        nodes[0] += Math.cos(sh.heading) * sh.speed * dt;
        nodes[1] += Math.sin(sh.heading) * sh.speed * dt;
        if (this.contain) {
          nodes[0] = clamp(nodes[0], inset, W - inset);
          nodes[1] = clamp(nodes[1], inset, H - inset);
        }
        const seg = L / (SHARK_NODES - 1);
        const maxBend = 0.16;
        let prevAngle = sh.heading + Math.PI;
        for (let k = 1; k < SHARK_NODES; k++) {
          const px = nodes[(k - 1) * 2];
          const py = nodes[(k - 1) * 2 + 1];
          let angle = Math.atan2(nodes[k * 2 + 1] - py, nodes[k * 2] - px);
          angle = prevAngle + clamp(angleDiff(prevAngle, angle), -maxBend, maxBend);
          nodes[k * 2] = px + Math.cos(angle) * seg;
          nodes[k * 2 + 1] = py + Math.sin(angle) * seg;
          prevAngle = angle;
        }
        if (this.contain) this.fitInFrame(nodes, inset);
        if (sh.hunger > 0.15) {
          const mouthR = L * 0.05 + 8;
          const mx = nodes[0];
          const my = nodes[1];
          for (const f of this.fish) {
            if (!f.alive) continue;
            if ((f.x - mx) ** 2 + (f.y - my) ** 2 < mouthR * mouthR) {
              f.alive = false;
              f.respawnAt = time + rand(3, 8);
              sh.hunger = Math.max(0, sh.hunger - 0.16);
              this.events.push({ kind: "eat", x: f.x, y: f.y });
            }
          }
        }
      }
    }
    /**
     * Pick prey in the shark's forward cone, preferring close fish in sparse
     * buckets (stragglers) over fish buried in a dense school.
     */
    findPrey(sh) {
      const range = sh.length * 0.9 + 160;
      const hx = sh.nodes[0];
      const hy = sh.nodes[1];
      const fx = Math.cos(sh.heading);
      const fy = Math.sin(sh.heading);
      const inset = this.contain ? this.insetFor(sh.length) : 0;
      let best = null;
      let bestScore = Infinity;
      let currentScore = Infinity;
      for (const f of this.fish) {
        if (!f.alive) continue;
        if (inset && (f.x < inset || f.x > this.width - inset || f.y < inset || f.y > this.height - inset)) continue;
        const dx = f.x - hx;
        const dy = f.y - hy;
        const d = Math.hypot(dx, dy);
        if (d > range || d < 1e-3) continue;
        const cos = (dx * fx + dy * fy) / d;
        if (cos < 0.2) continue;
        const crowd = this.bucketCount[this.bucketOf(f.x, f.y)];
        const score = d * (1 + (1 - cos) * 0.8) * (1 + crowd * 0.07);
        if (score < bestScore) {
          bestScore = score;
          best = f;
        }
        if (f === sh.target) currentScore = score;
      }
      if (sh.target && currentScore < bestScore * 1.3) return sh.target;
      return best;
    }
    respawn() {
      const { time, width: W, height: H } = this;
      const due = [];
      for (const f of this.fish) if (!f.alive && f.respawnAt <= time) due.push(f);
      if (due.length === 0) return;
      if (due.length < 6 && time - this.lastSpawn < 9) return;
      this.lastSpawn = time;
      const side = randInt(0, 3);
      const along = rand(0.15, 0.85);
      const x = side === 0 ? -20 : side === 1 ? W + 20 : along * W;
      const y = side === 2 ? -20 : side === 3 ? H + 20 : along * H;
      const inward = Math.atan2(H / 2 - y, W / 2 - x) + rand(-0.5, 0.5);
      const species = pickSpecies();
      const sp = SPECIES[species];
      const millDir = Math.random() < 0.5 ? 1 : -1;
      for (const f of due.slice(0, sp.schoolSize[1])) {
        f.alive = true;
        f.species = species;
        f.alarm = 0;
        f.turn = 0;
        f.millDir = millDir;
        f.x = x + rand(-1, 1) * this.perception;
        f.y = y + rand(-1, 1) * this.perception;
        f.vx = Math.cos(inward) * sp.cruise * 1.4;
        f.vy = Math.sin(inward) * sp.cruise * 1.4;
      }
    }
  };

  // src/renderer.ts
  var ALPHA_LEVELS = 6;
  var FISH_ALPHAS = [0.28, 0.42, 0.58, 0.74, 0.9];
  var DOT_RGB = [
    [48, 52, 235],
    [52, 205, 60],
    [228, 50, 44],
    [190, 212, 255],
    [110, 230, 255]
  ];
  var DOT_BASE_ALPHA = [1, 1, 1, 1, 1];
  var WAKE = DOT_RGB.length - 1;
  var ACCENTS = ["#e0892c", "#e03a32", "#b44ae0", "#33c8cc", "#3cb54a", "#3150e8", "#d9c14a"];
  var PAPER = [247, 246, 243];
  var INK = [35, 35, 35];
  var PALETTES = {
    dark: {
      bg: "#000",
      grid: "rgba(255,255,255,0.055)",
      fish: [230, 238, 255],
      wake: [110, 230, 255],
      wakeAlpha: 1,
      heatHot: [255, 120, 60],
      heatCool: [220, 40, 40],
      glyphLit: "#0e0f13",
      glyphShadow: "#1b1d24",
      eye: "#9aa0ad",
      fleck: "#ffffff",
      spot: "#f2f6ff",
      mouth: "#c9d2e6",
      accents: ACCENTS,
      tone: (level, tr, tg, tb) => `rgb(${Math.min(255, Math.round(level * tr))},${Math.min(255, Math.round(level * tg))},${Math.min(255, Math.round(level * tb + 4))})`,
      line: "rgba(235,230,219,0.75)"
    },
    // Graphite on paper: lit skin fades toward the paper, shadow sinks toward the ink.
    // Species tints are applied at half strength so it still reads as a drawing.
    light: {
      bg: "#f7f6f3",
      grid: "rgba(35,35,35,0.08)",
      fish: [35, 35, 35],
      wake: [35, 35, 35],
      wakeAlpha: 0.45,
      heatHot: [35, 35, 35],
      heatCool: [35, 35, 35],
      glyphLit: "#232323",
      glyphShadow: "#161616",
      eye: "#f7f6f3",
      fleck: "#f7f6f3",
      spot: "#f7f6f3",
      mouth: "#f7f6f3",
      accents: [],
      tone: (level, tr, tg, tb) => {
        const k = clamp(level / 255, 0, 1);
        const ch = (i, t) => Math.max(0, Math.min(PAPER[i], Math.round((INK[i] + (PAPER[i] - INK[i]) * k) * (1 + (t - 1) * 0.5))));
        return `rgb(${ch(0, tr)},${ch(1, tg)},${ch(2, tb)})`;
      },
      line: "rgba(35,35,35,0.75)"
    }
  };
  var SKIN_RAMP = ":;t%SX8#@";
  var FIN_GLYPHS = "%;tS:";
  var RIDGE_GLYPHS = "@8%";
  var EDGE_HEAVY = ":;";
  var EDGE_LIGHT = ".',`";
  var FLAG_BODY = 1;
  var FLAG_EDGE = 2;
  var FLAG_FIN = 3;
  var FLAG_RIDGE = 4;
  var FLAG_EYE = 5;
  var FLAG_MARK = 6;
  var MARK_GLYPHS = "#%@";
  var FLAG_SPOT = 7;
  var FLAG_FLECK = 8;
  var FLAG_MOUTH = 9;
  var SPOT_GLYPHS = "oo\xB0";
  var FLECK_GLYPHS = "\xB7\xB0\xB7";
  var SUBSAMPLES = [0.25, 0.3, 0.75, 0.3, 0.25, 0.72, 0.75, 0.72];
  function classicHalfWidth(s) {
    if (s < 0.13) return 0.09 * Math.pow(Math.sin(s / 0.13 * Math.PI / 2), 0.95);
    if (s < 0.3) return 0.09 + 0.016 * smoothstep(0.13, 0.3, s);
    if (s < 0.84) return 0.019 + 0.087 * Math.pow(1 - (s - 0.3) / 0.54, 1.25);
    const k = (s - 0.84) / 0.16;
    return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
  }
  var WHALE_OUTLINE = [
    [0, 0.074],
    [0.025, 0.1],
    [0.06, 0.115],
    [0.12, 0.125],
    [0.22, 0.128],
    [0.35, 0.118],
    [0.5, 0.096],
    [0.62, 0.074],
    [0.74, 0.05],
    [0.82, 0.032],
    [0.88, 0.024],
    [1, 0.012]
  ];
  function whaleHalfWidth(s) {
    for (let i = 1; i < WHALE_OUTLINE.length; i++) {
      const [s1, w1] = WHALE_OUTLINE[i];
      if (s > s1) continue;
      const [s0, w0] = WHALE_OUTLINE[i - 1];
      return w0 + (w1 - w0) * smoothstep(s0, s1, s);
    }
    return WHALE_OUTLINE[WHALE_OUTLINE.length - 1][1];
  }
  function inLobe(s, r, lobe) {
    if (r < 0 || r > lobe.tipR) return false;
    const k = r / lobe.tipR;
    const lead = lobe.lead + (lobe.tipS - lobe.lead) * k;
    const trail = lobe.trail + (lobe.tipS - lobe.trail) * k * k;
    return s >= lead && s <= trail;
  }
  var SHAPES = {
    classic: {
      halfWidth: classicHalfWidth,
      pectoral: [0.15, 0.43, 0.55, 0.26],
      falcate: true,
      pelvic: [0.57, 0.65, 0.69, 0.085],
      caudal: 0.085,
      dorsal: [0.33, 0.47],
      secondDorsal: [0.71, 0.76],
      eye: [0.1, 0.14],
      gills: [0.19, 0.29],
      tint: [0.92, 0.97, 1.05]
    },
    // Slim neck under a wide, swept-back cephalofoil (drawn in sampleShark),
    // tall first dorsal, long upper tail lobe. Blue-grey.
    hammerhead: {
      halfWidth: (s) => {
        if (s < 0.06) return 0.045;
        if (s < 0.3) return 0.045 + 0.061 * smoothstep(0.06, 0.3, s);
        return classicHalfWidth(s) * 0.92;
      },
      head: { span: 0.17, sweep: 0.035, depth: 0.09, notch: 0 },
      pectoral: [0.17, 0.4, 0.5, 0.22],
      falcate: true,
      pelvic: [0.56, 0.63, 0.67, 0.075],
      caudal: 0.11,
      dorsal: [0.28, 0.44],
      secondDorsal: [0.7, 0.74],
      eye: null,
      gills: [0.16, 0.26],
      tint: [0.8, 0.9, 1.16]
    },
    // Blunt, square snout on a heavy body; barred back. Warm grey-brown.
    tiger: {
      halfWidth: (s) => {
        if (s < 0.13) return 0.1 * Math.pow(Math.sin(s / 0.13 * Math.PI / 2), 0.45);
        if (s < 0.3) return 0.1 + 0.014 * smoothstep(0.13, 0.3, s);
        if (s < 0.84) return 0.019 + 0.095 * Math.pow(1 - (s - 0.3) / 0.54, 1.2);
        const k = (s - 0.84) / 0.16;
        return 0.019 * (1 - k) + 0.012 * Math.sin(k * Math.PI);
      },
      pectoral: [0.15, 0.42, 0.53, 0.25],
      falcate: true,
      pelvic: [0.57, 0.65, 0.69, 0.085],
      caudal: 0.095,
      dorsal: [0.33, 0.46],
      secondDorsal: [0.71, 0.75],
      eye: [0.08, 0.12],
      gills: [0.19, 0.28],
      tint: [1.02, 0.95, 0.84]
    },
    // Short rounded head, body done by half-length, then a long ribbon of a
    // tail fin. Broad rounded pectorals, spotted sandy skin.
    zebra: {
      halfWidth: (s) => {
        if (s < 0.1) return 0.075 * Math.pow(Math.sin(s / 0.1 * Math.PI / 2), 0.7);
        if (s < 0.28) return 0.075 + 0.025 * smoothstep(0.1, 0.28, s);
        if (s < 0.55) return 0.022 + 0.078 * Math.pow(1 - (s - 0.28) / 0.27, 1.1);
        const k = (s - 0.55) / 0.45;
        return 0.022 * (1 - k * k) + 0.012 * Math.sin(k * Math.PI);
      },
      pectoral: [0.12, 0.3, 0.36, 0.19],
      falcate: false,
      pelvic: [0.42, 0.48, 0.51, 0.065],
      caudal: 0,
      dorsal: [0.36, 0.44],
      secondDorsal: [0.49, 0.53],
      eye: [0.06, 0.09],
      gills: [0.13, 0.2],
      tint: [1.08, 0.97, 0.74]
    },
    // Great hammerhead: a broader, nearly straight-edged cephalofoil with a notch at the centre,
    // a towering sickle first dorsal (drawn long and bright from above), and a cooler slate skin.
    greathammer: {
      halfWidth: (s) => {
        if (s < 0.05) return 0.04;
        if (s < 0.3) return 0.04 + 0.07 * smoothstep(0.05, 0.3, s);
        return classicHalfWidth(s) * 0.95;
      },
      head: { span: 0.21, sweep: 6e-3, depth: 0.085, notch: 0.014 },
      pectoral: [0.16, 0.38, 0.49, 0.24],
      falcate: true,
      pelvic: [0.55, 0.62, 0.67, 0.085],
      caudal: 0.13,
      dorsal: [0.24, 0.45],
      secondDorsal: [0.68, 0.74],
      eye: null,
      gills: [0.15, 0.25],
      tint: [0.86, 0.93, 1.02]
    },
    // Shortfin mako: a long conical snout, a torpedo body that narrows hard to the tail stalk,
    // and a tall crescent tail. Metallic indigo back.
    mako: {
      halfWidth: (s) => {
        if (s < 0.17) return 0.088 * Math.pow(Math.sin(s / 0.17 * Math.PI / 2), 1.5);
        if (s < 0.32) return 0.088 + 0.012 * smoothstep(0.17, 0.32, s);
        if (s < 0.86) return 0.014 + 0.086 * Math.pow(1 - (s - 0.32) / 0.54, 1.45);
        const k = (s - 0.86) / 0.14;
        return 0.014 * (1 - k) + 0.01 * Math.sin(k * Math.PI);
      },
      pectoral: [0.18, 0.4, 0.5, 0.21],
      falcate: true,
      pelvic: [0.58, 0.64, 0.68, 0.06],
      caudal: 0.13,
      dorsal: [0.34, 0.45],
      secondDorsal: [0.76, 0.79],
      eye: [0.11, 0.15],
      gills: [0.2, 0.3],
      tint: [0.78, 0.9, 1.2]
    },
    // Thresher: a compact body over the front half, then the upper tail lobe as a long whip
    // that's as long as the shark itself. Big eyes, long sickle pectorals, bronze-violet skin.
    thresher: {
      halfWidth: (s) => {
        if (s < 0.08) return 0.07 * Math.pow(Math.sin(s / 0.08 * Math.PI / 2), 0.75);
        if (s < 0.2) return 0.07 + 0.02 * smoothstep(0.08, 0.2, s);
        if (s < 0.48) return 0.012 + 0.078 * Math.pow(1 - (s - 0.2) / 0.28, 1.3);
        const k = (s - 0.48) / 0.52;
        return 0.012 * (1 - k) + 6e-3 * Math.sin(k * Math.PI * 0.9) + 2e-3;
      },
      pectoral: [0.12, 0.27, 0.36, 0.2],
      falcate: true,
      pelvic: [0.37, 0.41, 0.44, 0.045],
      caudal: 0,
      dorsal: [0.24, 0.32],
      secondDorsal: [0.45, 0.47],
      eye: [0.05, 0.1],
      gills: [0.11, 0.18],
      tint: [1, 0.9, 1.08]
    },
    // Nurse shark: a blunt, broad head, a heavy flattened body with both dorsals set far back,
    // rounded paddle pectorals, and a long low tail with no lower lobe. Tawny brown.
    nurse: {
      halfWidth: (s) => {
        if (s < 0.08) return 0.085 * Math.pow(Math.sin(s / 0.08 * Math.PI / 2), 0.4);
        if (s < 0.3) return 0.085 + 0.02 * smoothstep(0.08, 0.3, s);
        if (s < 0.72) return 0.022 + 0.083 * Math.pow(1 - (s - 0.3) / 0.42, 1.1);
        const k = (s - 0.72) / 0.28;
        return 0.022 * (1 - k * k) + 0.014 * Math.sin(k * Math.PI);
      },
      pectoral: [0.16, 0.34, 0.4, 0.17],
      falcate: false,
      pelvic: [0.45, 0.52, 0.55, 0.075],
      caudal: 0,
      dorsal: [0.5, 0.58],
      secondDorsal: [0.63, 0.69],
      eye: [0.05, 0.075],
      gills: [0.14, 0.22],
      tint: [1.1, 0.96, 0.76]
    },
    // Whale shark: a broad flat wedge cut straight across at the mouth, ridges down the back, pale spots on a
    // lattice, long swept pectorals and a crescent tail. Cool blue-grey from above. Ported from haj's whale.ts.
    whale: {
      halfWidth: whaleHalfWidth,
      flatHead: true,
      mouth: 0.024,
      pectoral: [0.17, 0.36, 0.52, 0.3],
      falcate: false,
      pelvic: [0.6, 0.68, 0.74, 0.07],
      caudal: 0,
      lobes: {
        upper: { tipS: 0.99, tipR: 0.27, lead: 0.85, trail: 0.965 },
        lower: { tipS: 0.985, tipR: 0.17, lead: 0.865, trail: 0.96 }
      },
      dorsal: [0.47, 0.57],
      dorsalAcross: 0.16,
      secondDorsal: [0.74, 0.77],
      eye: [0.035, 0.062],
      eyeAcross: 0.8,
      gills: [0.11, 0.2],
      ridges: true,
      spots: true,
      tint: [0.8, 0.92, 1.12]
    }
  };
  var KINDS = Object.keys(SHAPES);
  function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
    const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    const neg = d1 < 0 || d2 < 0 || d3 < 0;
    const pos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(neg && pos);
  }
  function paintGrid(g, W, H, cw, ch, dpr, stroke = "rgba(255,255,255,0.055)") {
    g.setTransform && g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = stroke;
    g.lineWidth = 1;
    g.beginPath();
    for (let c = 0; c <= Math.ceil(W / cw); c++) {
      const x = Math.round(c * cw * dpr) + 0.5;
      g.moveTo(x, 0);
      g.lineTo(x, H * dpr);
    }
    for (let r = 0; r <= Math.ceil(H / ch); r++) {
      const y = Math.round(r * ch * dpr) + 0.5;
      g.moveTo(0, y);
      g.lineTo(W * dpr, y);
    }
    g.stroke();
  }
  var AsciiRenderer = class {
    constructor(canvas) {
      this.canvas = canvas;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("2D canvas unavailable");
      this.ctx = ctx;
      this.bg = document.createElement("canvas");
      this.setTheme("dark");
    }
    canvas;
    ctx;
    bg;
    dpr = 1;
    width = 0;
    height = 0;
    cw = 12;
    ch = 18;
    cols = 0;
    rows = 0;
    fontFamily = "ui-monospace, Menlo, monospace";
    palette = PALETTES.dark;
    /** How much of each shark to draw. */
    stage = "full";
    /** Fade for the sharks; at 0 they are neither drawn nor rasterised. */
    sharkOpacity = 1;
    /** A Game of Life on the same cells, drawn under the fish. Set before the first resize. */
    life = null;
    lifeOpacity = 1;
    dotKind = new Uint8Array(0);
    // 0 none, 1 blue, 2 green, 3 red, 4 pale
    dotPhase = new Float32Array(0);
    dotFreq = new Float32Array(0);
    energy = new Float32Array(0);
    energyTmp = new Float32Array(0);
    heat = new Float32Array(0);
    bucketOf = new Uint8Array(0);
    bucketOrder = new Int32Array(0);
    bucketCounts = new Int32Array(DOT_RGB.length * ALPHA_LEVELS + 1);
    dotStyles = [];
    sharkFlag = new Uint8Array(0);
    sharkShade = new Float32Array(0);
    sharkKey = new Uint32Array(0);
    sharkDepth = new Float32Array(0);
    sharkKind = new Uint8Array(0);
    /** Cells darkened by a shark's shadow on the seabed. */
    sharkShadow = new Uint8Array(0);
    spine = new Float32Array(SHARK_NODES * 2);
    arc = new Float32Array(SHARK_NODES);
    arcTotal = 1;
    shape = SHAPES.classic;
    sharkId = 0;
    finTipLeft = 0;
    finTipRight = 0;
    // Scratch outputs of sampleShark(), to avoid allocating per sample.
    hitFlag = 0;
    hitShade = 0;
    hitS = 0;
    hitV = 0;
    hitDist = 0;
    /** Cells holding a fish this frame (frame stamp); dots skip them. */
    fishStamp = new Uint32Array(0);
    frameId = 0;
    /** Fish cells bucketed by brightness, so each bucket is one fillStyle. */
    fishBuckets = FISH_ALPHAS.map(() => []);
    fishStyles = [];
    /** Black stage (the original) or paper (graphite on off-white). */
    setTheme(theme) {
      const p = this.palette = PALETTES[theme];
      this.dotStyles = [];
      for (let c = 0; c < DOT_RGB.length; c++) {
        const [r, g, b] = c === WAKE ? p.wake : DOT_RGB[c];
        const base = c === WAKE ? p.wakeAlpha : DOT_BASE_ALPHA[c];
        for (let l = 0; l < ALPHA_LEVELS; l++) {
          const a = base * (l + 1) / ALPHA_LEVELS;
          this.dotStyles.push(`rgba(${r},${g},${b},${a.toFixed(3)})`);
        }
      }
      const [fr, fg, fb] = p.fish;
      this.fishStyles = FISH_ALPHAS.map((a) => `rgba(${fr},${fg},${fb},${a})`);
      if (this.cols > 0) this.paintBackground();
    }
    get cellWidth() {
      return this.cw;
    }
    get cellHeight() {
      return this.ch;
    }
    setFontFamily(family) {
      if (family) this.fontFamily = family;
    }
    resize(width, height, dpr) {
      const prevCols = this.cols;
      const prevRows = this.rows;
      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.cw = clamp(Math.round(width / 124), 8, 13);
      this.ch = Math.round(this.cw * 1.45);
      this.cols = Math.ceil(width / this.cw);
      this.rows = Math.ceil(height / this.ch);
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.bg.width = this.canvas.width;
      this.bg.height = this.canvas.height;
      const n = this.cols * this.rows;
      if (this.cols !== prevCols || this.rows !== prevRows) {
        this.dotKind = new Uint8Array(n);
        this.dotPhase = new Float32Array(n);
        this.dotFreq = new Float32Array(n);
        this.energy = new Float32Array(n);
        this.energyTmp = new Float32Array(n);
        this.heat = new Float32Array(n);
        this.bucketOf = new Uint8Array(n);
        this.bucketOrder = new Int32Array(n);
        this.sharkFlag = new Uint8Array(n);
        this.sharkShade = new Float32Array(n);
        this.sharkKey = new Uint32Array(n);
        this.sharkDepth = new Float32Array(n);
        this.sharkKind = new Uint8Array(n);
        this.sharkShadow = new Uint8Array(n);
        this.fishStamp = new Uint32Array(n);
      }
      if (this.life && (this.cols !== prevCols || this.rows !== prevRows)) this.life.resize(this.cols, this.rows);
      for (let i = 0; i < n; i++) {
        const col = i % this.cols;
        const row = i / this.cols | 0;
        this.dotKind[i] = 0;
        this.dotPhase[i] = hash3(col, row, 23) * Math.PI * 2;
        this.dotFreq[i] = 0.3 + hash3(col, row, 37) * 1.1;
      }
      this.paintBackground();
    }
    paintBackground() {
      const g = this.bg.getContext("2d");
      if (!g) return;
      const { width: W, height: H, dpr, cw, ch } = this;
      g.setTransform && g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = this.palette.bg;
      g.fillRect(0, 0, W, H);
      paintGrid(g, W, H, cw, ch, dpr, this.palette.grid);
    }
    render(world, dt) {
      const { ctx, dpr, cols, ch } = this;
      if (cols === 0) return;
      const t = world.time;
      this.consumeEvents(world);
      if (this.stage === "spine" || this.sharkOpacity <= 0) {
        this.sharkFlag.fill(0);
        this.sharkShadow.fill(0);
      } else {
        this.rasterizeSharks(world.sharks, t);
      }
      this.depositWake(world);
      this.diffuse(dt);
      this.life?.step(dt, this.sharkOpacity > 0.5 ? this.sharkFlag : null, this.energy);
      ctx.setTransform && ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.bg, 0, 0);
      ctx.setTransform && ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.markFish(world);
      this.drawDots(t);
      ctx.font = `600 ${Math.round(ch * 0.74)}px ${this.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      this.drawLife();
      this.drawHeat();
      this.drawFish();
      if (this.sharkOpacity > 0) {
        ctx.globalAlpha = this.sharkOpacity;
        if (this.stage === "spine") this.drawSpines(world);
        else this.drawSharks(t);
        ctx.globalAlpha = 1;
      }
    }
    /** Live cells as plain blocks. Movers and oscillators stay bright; still lifes fade to ash. */
    drawLife() {
      const { ctx, life, cols, cw, ch, palette } = this;
      if (!life || this.lifeOpacity <= 0) return;
      const { cells, age } = life;
      ctx.globalAlpha = this.lifeOpacity;
      for (let i = 0; i < cells.length; i++) {
        if (!cells[i]) continue;
        const a = age[i];
        const level = a < 2 ? 228 : 228 - 128 * Math.min(1, (a - 2) / 36);
        ctx.fillStyle = palette.tone(level, 1, 1, 1);
        ctx.fillRect(i % cols * cw + 1, (i / cols | 0) * ch + 1, cw - 1, ch - 1);
      }
      ctx.globalAlpha = 1;
    }
    // ── simulation → field ──────────────────────────────────────────────
    cellIndex(x, y) {
      const c = Math.floor(x / this.cw);
      const r = Math.floor(y / this.ch);
      if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
      return r * this.cols + c;
    }
    stamp(field, x, y, radius, amount) {
      const c0 = Math.floor(x / this.cw);
      const r0 = Math.floor(y / this.ch);
      for (let r = r0 - radius; r <= r0 + radius; r++) {
        for (let c = c0 - radius; c <= c0 + radius; c++) {
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
          const d = Math.hypot(c - c0, (r - r0) * 1.4);
          if (d > radius + 0.5) continue;
          const i = r * this.cols + c;
          field[i] = Math.min(1.6, field[i] + amount * (1 - d / (radius + 1)));
        }
      }
    }
    consumeEvents(world) {
      for (const e of world.events) {
        if (e.kind === "eat") {
          this.stamp(this.heat, e.x, e.y, 2, 1);
          this.stamp(this.energy, e.x, e.y, 3, 0.9);
        } else {
          this.stamp(this.energy, e.x, e.y, 6, 1.4);
        }
      }
      world.events.length = 0;
    }
    depositWake(world) {
      const { energy } = this;
      for (const f of world.fish) {
        if (!f.alive) continue;
        const i = this.cellIndex(f.x, f.y);
        if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.012 + f.alarm * 0.03);
      }
      for (const sh of world.sharks) {
        for (let k = SHARK_NODES - 6; k < SHARK_NODES; k++) {
          const i = this.cellIndex(sh.nodes[k * 2], sh.nodes[k * 2 + 1]);
          if (i >= 0) energy[i] = Math.min(1.6, energy[i] + 0.05 + sh.speed * 12e-4);
        }
      }
      if (world.pointer.active) {
        this.stamp(energy, world.pointer.x, world.pointer.y, 1, 0.08);
      }
    }
    /** Blur + decay so wakes spread out like ripples and fade. */
    diffuse(dt) {
      const { cols, rows, energy, energyTmp: tmp, heat } = this;
      const decay = Math.exp(-dt * 1.5);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const l = c > 0 ? energy[i - 1] : energy[i];
          const rt = c < cols - 1 ? energy[i + 1] : energy[i];
          const u = r > 0 ? energy[i - cols] : energy[i];
          const d = r < rows - 1 ? energy[i + cols] : energy[i];
          tmp[i] = (energy[i] * 4 + l + rt + u + d) * 0.125 * decay;
        }
      }
      this.energy = tmp;
      this.energyTmp = energy;
      const heatDecay = Math.exp(-dt * 2.2);
      for (let i = 0; i < heat.length; i++) heat[i] *= heatDecay;
    }
    // ── sharks ──────────────────────────────────────────────────────────
    /**
     * Classify one point against the current shark (spine/arc already built).
     * Body coordinates: s along the spine (0 snout → 1 tail), v across it.
     * Writes hit* fields and returns whether the point is on the shark.
     */
    sampleShark(px, py, L) {
      const { spine, arc } = this;
      const N = SHARK_NODES;
      let best = Infinity;
      let bestS = 0;
      let bestSign = 1;
      let bestNx = 0;
      let bestNy = 0;
      let ahead = false;
      for (let k = 0; k < N - 1; k++) {
        const ax = spine[k * 2];
        const ay = spine[k * 2 + 1];
        const sx = spine[(k + 1) * 2] - ax;
        const sy = spine[(k + 1) * 2 + 1] - ay;
        const len2 = sx * sx + sy * sy || 1;
        const raw = ((px - ax) * sx + (py - ay) * sy) / len2;
        const u2 = clamp(raw, 0, 1);
        const qx = ax + sx * u2;
        const qy = ay + sy * u2;
        const d2 = (px - qx) ** 2 + (py - qy) ** 2;
        if (d2 < best) {
          best = d2;
          const len = Math.sqrt(len2);
          bestS = (arc[k] + u2 * len) / this.arcTotal;
          bestSign = sx * (py - ay) - sy * (px - ax) >= 0 ? 1 : -1;
          bestNx = -sy / len * bestSign;
          bestNy = sx / len * bestSign;
          ahead = k === 0 && raw < 0;
        }
      }
      const a = Math.sqrt(best);
      const s = bestS;
      const u = s * L;
      const shape = this.shape;
      const w = shape.halfWidth(s) * L;
      this.hitDist = a;
      this.hitS = s;
      this.hitV = a * bestSign;
      if (shape.flatHead && ahead) return false;
      const head = this.shape.head;
      if (head && u < L * (head.sweep + head.depth + head.notch)) {
        const span = L * head.span;
        const r = a / span;
        const front = L * head.sweep * r * r + L * head.notch * Math.max(0, 1 - r / 0.14);
        const depth = L * head.depth * (1 - 0.2 * r * r * r * r);
        if (r <= 1 && u >= front && u <= front + depth) {
          this.hitFlag = r > 0.84 ? FLAG_EYE : FLAG_BODY;
          this.hitShade = r > 0.84 ? 0 : 0.62 - 0.2 * r + (u < front + L * 0.012 ? 0.1 : 0);
          return true;
        }
      }
      if (a <= w) {
        const across = a / (w || 1);
        const facing = (bestNx * -0.6 + bestNy * -0.8) * across;
        let shade = 0.58 - across * across * 0.42 + facing * 0.26;
        let flag = FLAG_BODY;
        const spot = shape.spots ? this.spotted(s, a * bestSign, L) : 0;
        if (shape.mouth && s < shape.mouth && across < 0.86) {
          flag = FLAG_MOUTH;
          shade = 0;
        } else if (s > shape.dorsal[0] && s < shape.dorsal[1] && across < (shape.dorsalAcross ?? 0.3)) {
          flag = FLAG_RIDGE;
          shade = 1;
        } else if (s > shape.secondDorsal[0] && s < shape.secondDorsal[1] && across < 0.4) {
          shade = Math.max(shade, 0.82);
        } else if (shape.eye && s > shape.eye[0] && s < shape.eye[1] && across > (shape.eyeAcross ?? 0.6)) {
          flag = FLAG_EYE;
          shade = 0;
        } else if (s > shape.gills[0] && s < shape.gills[1] && across > 0.58) {
          if (Math.floor((s - shape.gills[0]) / (shape.gills[1] - shape.gills[0]) * 5) % 2 === 0) shade *= 0.45;
        } else if (spot) {
          flag = spot;
        } else if (!shape.flatHead && s < 0.05) {
          shade = Math.max(shade, 0.7);
        } else if (shape === SHAPES.zebra && s > 0.08 && s < 0.55 && (across < 0.1 || Math.abs(across - 0.6) < 0.08)) {
          shade = Math.max(shade, 0.8);
        } else if (shape.ridges && s > 0.2 && s < 0.8 && (across < 0.09 || Math.abs(across - 0.5) < 0.07)) {
          shade = Math.min(1, shade + 0.14);
        } else if (this.marked(s, a * bestSign, L, across)) {
          flag = FLAG_MARK;
        }
        this.hitFlag = flag;
        this.hitShade = shade;
        return true;
      }
      const tip = bestSign > 0 ? this.finTipRight : this.finTipLeft;
      const [p0, p1, p2] = shape.pectoral;
      if (inTriangle(u, a, L * p0, 0, L * p1, 0, L * p2, tip) && // Falcate (sickle) fins get a concave trailing edge.
      !(shape.falcate && inTriangle(u, a, L * p1, 0, L * (p1 + (p2 - p1) * 0.33), tip * 0.55, L * p2, tip))) {
        this.hitFlag = shape.spots ? this.spotted(s, a * bestSign, L) || FLAG_FIN : this.marked(s, a * bestSign, L, 0) ? FLAG_MARK : FLAG_FIN;
        this.hitShade = 0.38 + 0.22 * (1 - clamp(a / tip, 0, 1));
        return true;
      }
      const [v0, v1, v2, vr] = shape.pelvic;
      if (inTriangle(u, a, L * v0, 0, L * v1, 0, L * v2, L * vr) || // Forked caudal fin.
      shape.caudal > 0 && inTriangle(u, a, L * 0.86, 0, L * 0.95, 0, L, L * shape.caudal)) {
        this.hitFlag = FLAG_FIN;
        this.hitShade = 0.36;
        return true;
      }
      if (shape.lobes) {
        const lobe = bestSign > 0 ? shape.lobes.upper : shape.lobes.lower;
        if (inLobe(s, a / L, lobe)) {
          this.hitFlag = FLAG_FIN;
          this.hitShade = 0.3 + 0.2 * (1 - a / (L * lobe.tipR));
          return true;
        }
      }
      return false;
    }
    /**
     * The whale shark's pale spots: rows of them down the body and over the pectorals, finer and denser on
     * the head. The lattice is sized to the raster so each spot takes one cell and reads as a dot.
     */
    spotted(s, v, L) {
      if (s < 0.03 || s > 0.84) return 0;
      const head = s < 0.2;
      const pu = this.cw * (head ? 1.5 : 1.9);
      const pv = this.ch * (head ? 1.15 : 1.45);
      const gu = s * L / pu;
      const gv = v / pv;
      const cu = Math.floor(gu);
      const cv = Math.floor(gv);
      if (hash3(cu, cv, 29) < 0.14) return 0;
      const du = (gu - cu - 0.25 - 0.5 * hash3(cu, cv, 5)) * pu;
      const dv = (gv - cv - 0.25 - 0.5 * hash3(cu, cv, 17)) * pv;
      const r = head ? 3.2 : 4.1;
      if (du * du + dv * dv >= r * r) return 0;
      return head ? FLAG_FLECK : FLAG_SPOT;
    }
    /** Whether a body point (s along, v across) falls on a dark marking. */
    marked(s, v, L, across) {
      if (this.shape === SHAPES.tiger) {
        if (s < 0.2 || s > 0.9 || across > 0.85) return false;
        const wobble = 0.35 * Math.sin(v / L * 25 + s * 5);
        const bar = Math.sin(s * Math.PI * 2 * 9 + wobble);
        return bar > 0.65 - 0.5 * smoothstep(0.2, 0.42, s) + 0.4 * smoothstep(0.8, 0.9, s);
      }
      if (this.shape === SHAPES.zebra) {
        if (s < 0.07) return false;
        const gu = s * L / (L * 0.06);
        const gv = v / (L * 0.045);
        const cu = Math.floor(gu);
        const cv = Math.floor(gv);
        const jx = hash3(cu, cv, this.sharkId) * 0.5 + 0.25;
        const jy = hash3(cu, cv, this.sharkId + 11) * 0.5 + 0.25;
        return (gu - cu - jx) ** 2 + (gv - cv - jy) ** 2 < 0.08;
      }
      return false;
    }
    /**
     * Build a smooth, undulating render spine from the sim spine, then
     * supersample every cell in the shark's bounding box against the shape.
     * Fully covered cells become solid skin; partial cells become edge glyphs.
     */
    rasterizeSharks(sharks, t) {
      const { sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, sharkShadow, spine, arc, cw, ch, cols, rows } = this;
      sharkFlag.fill(0);
      sharkShadow.fill(0);
      for (const sh of sharks) {
        const L = sh.length;
        const N = SHARK_NODES;
        const n = sh.nodes;
        const swim = clamp(sh.speed / 60, 0.4, 1.4);
        this.shape = SHAPES[sh.kind];
        this.sharkId = sh.id;
        const kindIndex = KINDS.indexOf(sh.kind);
        for (let k = 0; k < N; k++) {
          const s = k / (N - 1);
          const a = Math.max(0, k - 1);
          const b = Math.min(N - 1, k + 1);
          let tx = n[a * 2] - n[b * 2];
          let ty = n[a * 2 + 1] - n[b * 2 + 1];
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl;
          ty /= tl;
          const amp = L * 0.05 * (0.1 + 0.9 * Math.pow(s, 1.8)) * swim;
          const off = amp * Math.sin(sh.phase - s * 5.2);
          spine[k * 2] = n[k * 2] - ty * off;
          spine[k * 2 + 1] = n[k * 2 + 1] + tx * off;
        }
        arc[0] = 0;
        for (let k = 1; k < N; k++) {
          arc[k] = arc[k - 1] + Math.hypot(spine[k * 2] - spine[(k - 1) * 2], spine[k * 2 + 1] - spine[(k - 1) * 2 + 1]);
        }
        this.arcTotal = arc[N - 1] || 1;
        const bank = clamp(sh.turn * 0.45, -0.35, 0.35);
        const flex = 1 + 0.06 * Math.sin(sh.phase * 0.5);
        const reachFin = this.shape.pectoral[3];
        this.finTipRight = L * reachFin * flex * (1 - bank);
        this.finTipLeft = L * reachFin * flex * (1 + bank);
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let k = 0; k < N; k++) {
          minX = Math.min(minX, spine[k * 2]);
          maxX = Math.max(maxX, spine[k * 2]);
          minY = Math.min(minY, spine[k * 2 + 1]);
          maxY = Math.max(maxY, spine[k * 2 + 1]);
        }
        const reach = L * 0.36;
        const c0 = Math.max(0, Math.floor((minX - reach) / cw));
        const c1 = Math.min(cols - 1, Math.floor((maxX + reach) / cw));
        const r0 = Math.max(0, Math.floor((minY - reach) / ch));
        const r1 = Math.min(rows - 1, Math.floor((maxY + reach) / ch));
        if (c0 > c1 || r0 > r1) continue;
        const skipBeyond = reach + Math.hypot(cw, ch);
        const shadowDc = Math.round(L * 0.035 / cw) + 1;
        const shadowDr = Math.round(L * 0.02 / ch) + 1;
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const x = c * cw;
            const y = r * ch;
            const centerHit = this.sampleShark(x + cw / 2, y + ch / 2, L);
            if (!centerHit && this.hitDist > skipBeyond) continue;
            const flag = this.hitFlag;
            const shade = this.hitShade;
            const s = this.hitS;
            const v = this.hitV;
            let hits = centerHit ? 1 : 0;
            for (let k = 0; k < SUBSAMPLES.length; k += 2) {
              if (this.sampleShark(x + SUBSAMPLES[k] * cw, y + SUBSAMPLES[k + 1] * ch, L)) hits++;
            }
            if (hits === 0) continue;
            const coverage = hits / 5;
            const i = r * cols + c;
            const key = hash3(Math.round(s * 52), Math.round(v / (cw * 0.9)), sh.id) * 4294967295 >>> 0;
            sharkKey[i] = key;
            sharkDepth[i] = sh.depth;
            sharkKind[i] = kindIndex;
            if (centerHit && coverage >= 0.6) {
              sharkFlag[i] = flag;
              const flicker = (hash3(c, r, Math.floor(t * 6)) - 0.5) * 0.06;
              sharkShade[i] = clamp(shade + flicker, 0, 1);
              const sc = c + shadowDc;
              const sr = r + shadowDr;
              if (sc < cols && sr < rows) sharkShadow[sr * cols + sc] = 1;
            } else {
              sharkFlag[i] = FLAG_EDGE;
              sharkShade[i] = coverage;
            }
          }
        }
      }
    }
    drawSharks(t) {
      const { ctx, cols, rows, cw, ch, sharkFlag, sharkShade, sharkKey, sharkDepth, sharkKind, palette, stage } = this;
      const n = cols * rows;
      for (let i = 0; i < n; i++) {
        const flag = sharkFlag[i];
        if (!flag) continue;
        const col = i % cols;
        const row = i / cols | 0;
        const x = col * cw;
        const y = row * ch;
        const key = sharkKey[i];
        const shade = sharkShade[i];
        const dim = 0.7 + 0.3 * sharkDepth[i];
        const [tr, tg, tb] = SHAPES[KINDS[sharkKind[i]]].tint;
        const tick = Math.floor(t * 2.4 + key % 997 / 97);
        const roll = hash3(key, tick, 7);
        if (flag === FLAG_EDGE) {
          const set = shade >= 0.5 ? EDGE_HEAVY : EDGE_LIGHT;
          const g = (70 + shade * 80) * dim;
          ctx.fillStyle = stage === "full" && palette.accents.length && roll < 0.07 ? palette.accents[key % palette.accents.length] : palette.tone(g, tr, tg, tb);
          ctx.fillText(set[(key >>> 8) % set.length], x + cw / 2, y + ch / 2 + 1);
          continue;
        }
        let level;
        let glyph;
        if (flag === FLAG_RIDGE) {
          level = 226;
          glyph = RIDGE_GLYPHS[(key >>> 8) % RIDGE_GLYPHS.length];
        } else if (flag === FLAG_EYE) {
          level = 12;
          glyph = "o";
        } else if (flag === FLAG_MARK) {
          level = 24 + shade * 22;
          glyph = MARK_GLYPHS[(key >>> 8) % MARK_GLYPHS.length];
        } else if (flag === FLAG_SPOT || flag === FLAG_FLECK) {
          level = 40 + shade * 130;
          glyph = flag === FLAG_SPOT ? SPOT_GLYPHS[(key >>> 8) % SPOT_GLYPHS.length] : FLECK_GLYPHS[(key >>> 8) % FLECK_GLYPHS.length];
        } else if (flag === FLAG_MOUTH) {
          level = 72;
          glyph = "=";
        } else if (flag === FLAG_FIN) {
          level = 40 + shade * 120;
          glyph = FIN_GLYPHS[(key >>> 8) % FIN_GLYPHS.length];
        } else {
          level = 46 + shade * 160;
          const jitter = (key >>> 4) % 3 - 1;
          glyph = SKIN_RAMP[clamp(Math.floor((1 - shade) * 8.99) + jitter, 0, SKIN_RAMP.length - 1)];
        }
        if (stage === "silhouette") level = 150;
        level *= dim;
        ctx.fillStyle = palette.tone(level, tr, tg, tb);
        ctx.fillRect(x + 1, y + 1, cw - 1, ch - 1);
        if (stage !== "full") continue;
        let color;
        if (flag === FLAG_EYE) color = palette.eye;
        else if (flag === FLAG_MARK) color = palette.tone(70, tr, tg, tb);
        else if (flag === FLAG_SPOT || flag === FLAG_FLECK) color = palette.spot;
        else if (flag === FLAG_MOUTH) color = palette.mouth;
        else if (palette.accents.length && roll < 0.09) color = palette.accents[key % palette.accents.length];
        else if (roll < 0.13) color = palette.fleck;
        else color = shade > 0.55 ? palette.glyphLit : palette.glyphShadow;
        ctx.fillStyle = color;
        ctx.fillText(glyph, x + cw / 2, y + ch / 2 + 1);
      }
    }
    /** Spine stage: the simulation skeleton alone, twenty points following the snout. */
    drawSpines(world) {
      const { ctx, palette } = this;
      ctx.strokeStyle = palette.line;
      ctx.fillStyle = palette.line;
      ctx.lineWidth = 1;
      for (const sh of world.sharks) {
        const n = sh.nodes;
        ctx.beginPath();
        ctx.moveTo(n[0], n[1]);
        for (let k = 1; k < SHARK_NODES; k++) ctx.lineTo(n[k * 2], n[k * 2 + 1]);
        ctx.stroke();
        for (let k = 0; k < SHARK_NODES; k++) ctx.fillText(k === 0 ? "o" : "+", n[k * 2], n[k * 2 + 1]);
      }
    }
    // ── fish, dots, heat ────────────────────────────────────────────────
    /**
     * Snap each fish to a cell and bucket it by brightness: far fish are dim,
     * near fish brighter, and turning or panicking fish glint. Nearer fish
     * claim a cell first when two land in the same one.
     */
    markFish(world) {
      const { fishStamp, fishBuckets, sharkFlag } = this;
      const frame = ++this.frameId;
      for (const bucket of fishBuckets) bucket.length = 0;
      for (let pass = 0; pass < 2; pass++) {
        for (const f of world.fish) {
          if (!f.alive || (f.depth > 0.78 ? 0 : 1) !== pass) continue;
          const i = this.cellIndex(f.x, f.y);
          if (i < 0 || fishStamp[i] === frame || sharkFlag[i]) continue;
          fishStamp[i] = frame;
          const glint = clamp(Math.abs(f.turn) / 3.5, 0, 1);
          const v = 0.3 + 0.4 * (f.depth - 0.55) / 0.45 + 0.3 * Math.max(glint, f.alarm);
          fishBuckets[clamp(Math.floor(v * FISH_ALPHAS.length), 0, FISH_ALPHAS.length - 1)].push(i);
        }
      }
    }
    drawFish() {
      const { ctx, cw, ch, cols, fishBuckets } = this;
      for (let b = 0; b < fishBuckets.length; b++) {
        const bucket = fishBuckets[b];
        if (!bucket.length) continue;
        ctx.fillStyle = this.fishStyles[b];
        for (const i of bucket) {
          ctx.fillText("-", i % cols * cw + cw / 2, (i / cols | 0) * ch + ch / 2 + 1);
        }
      }
    }
    drawHeat() {
      const { ctx, heat, cols, cw, ch, palette } = this;
      for (let i = 0; i < heat.length; i++) {
        const h = heat[i];
        if (h < 0.08) continue;
        const col = i % cols;
        const row = i / cols | 0;
        const [r, g, b] = h > 0.5 ? palette.heatHot : palette.heatCool;
        ctx.fillStyle = `rgba(${r},${g},${b},${(h > 0.5 ? h : h * 1.6).toFixed(2)})`;
        ctx.fillText(h > 0.6 ? "*" : "\xB7", col * cw + cw / 2, row * ch + ch / 2 + 1);
      }
    }
    /**
     * Every cell's dot twinkles on its own clock, is modulated by slow
     * caustic light bands, and flares cyan where the wake field is strong.
     * Dots are bucketed by colour/alpha so each bucket is one fillStyle.
     */
    drawDots(t) {
      const { ctx, cols, rows, cw, ch, dotKind, dotPhase, dotFreq, energy, sharkFlag, sharkShadow, fishStamp, frameId } = this;
      const { bucketOf, bucketOrder, bucketCounts } = this;
      const n = cols * rows;
      const SKIP = bucketCounts.length - 1;
      bucketCounts.fill(0);
      for (let i = 0; i < n; i++) {
        const e = energy[i];
        const kind = dotKind[i];
        if (sharkFlag[i] || fishStamp[i] === frameId || kind === 0 && e < 0.45) {
          bucketOf[i] = SKIP;
          continue;
        }
        let bucket;
        if (e > 0.45) {
          const level = clamp(Math.floor((e - 0.45) * 5), 0, ALPHA_LEVELS - 1);
          bucket = WAKE * ALPHA_LEVELS + level;
        } else {
          const col = i % cols;
          const row = i / cols | 0;
          const twinkle = 0.5 + 0.5 * Math.sin(t * dotFreq[i] + dotPhase[i]);
          const caustic = 0.85 + 0.15 * Math.sin(col * 0.11 + t * 0.35) * Math.sin(row * 0.17 - t * 0.27);
          let v = clamp((0.55 + 0.45 * twinkle) * caustic + e * 2, 0, 1);
          if (sharkShadow[i]) v *= 0.2;
          bucket = (kind - 1) * ALPHA_LEVELS + clamp(Math.floor(v * ALPHA_LEVELS), 0, ALPHA_LEVELS - 1);
        }
        bucketOf[i] = bucket;
        bucketCounts[bucket]++;
      }
      const starts = new Int32Array(bucketCounts.length);
      for (let b = 1; b < bucketCounts.length; b++) starts[b] = starts[b - 1] + bucketCounts[b - 1];
      const cursor = starts.slice();
      for (let i = 0; i < n; i++) {
        const b = bucketOf[i];
        if (b !== SKIP) bucketOrder[cursor[b]++] = i;
      }
      const small = Math.max(2, Math.round(cw * 0.19));
      const large = small + 1;
      for (let b = 0; b < SKIP; b++) {
        const count = bucketCounts[b];
        if (!count) continue;
        ctx.fillStyle = this.dotStyles[b];
        const size = b >= WAKE * ALPHA_LEVELS ? large : small;
        const start = starts[b];
        for (let k = start; k < start + count; k++) {
          const i = bucketOrder[k];
          const col = i % cols;
          const row = i / cols | 0;
          ctx.fillRect(Math.round(col * cw + cw * 0.66 - size / 2), Math.round(row * ch + ch * 0.64 - size / 2), size, size);
        }
      }
    }
  };

  // src/engine.ts
  var STEP = 1 / 60;
  var MAX_STEPS = 4;
  var OceanEngine = class {
    constructor(canvas, sharks, options = {}) {
      this.canvas = canvas;
      this.world = new World(sharks, options.fish, options.clearCentre ?? true, options.contain ?? false);
      this.renderer = new AsciiRenderer(canvas);
      this.renderer.setFontFamily(getComputedStyle(canvas).fontFamily);
      this.renderer.setTheme(options.theme ?? "dark");
      this.renderer.stage = options.stage ?? "full";
      if (options.life) this.renderer.life = new Life(options.life);
      this.still = options.still ?? false;
      this.pointer = options.pointer ?? true;
      this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
      this.intersectionObserver = new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting;
        this.schedule();
      });
      this.intersectionObserver.observe(canvas);
      this.reducedMotion.addEventListener("change", this.onMotionPreference);
      if (this.pointer) {
        window.addEventListener("pointermove", this.onPointerMove, { passive: true });
        window.addEventListener("pointerdown", this.onPointerDown, { passive: true });
        document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
        window.addEventListener("blur", this.onPointerLeave);
      }
      this.resize();
      document.fonts?.load(`600 16px ${getComputedStyle(canvas).fontFamily}`).then(() => {
        if (!this.disposed && this.frozen) this.drawStill();
      });
      this.schedule();
    }
    canvas;
    world;
    renderer;
    raf = 0;
    last = 0;
    acc = 0;
    visible = true;
    still;
    pointer;
    reducedMotion;
    resizeObserver;
    intersectionObserver;
    disposed = false;
    destroy() {
      this.disposed = true;
      cancelAnimationFrame(this.raf);
      this.resizeObserver.disconnect();
      this.intersectionObserver.disconnect();
      this.reducedMotion.removeEventListener("change", this.onMotionPreference);
      window.removeEventListener("pointermove", this.onPointerMove);
      window.removeEventListener("pointerdown", this.onPointerDown);
      document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
      window.removeEventListener("blur", this.onPointerLeave);
    }
    /** A single frame instead of a loop: asked for, or the user's motion preference. */
    get frozen() {
      return this.still || this.reducedMotion.matches;
    }
    resize() {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.renderer.resize(rect.width, rect.height, dpr);
      this.world.resize(rect.width, rect.height, this.renderer.cellWidth, this.renderer.cellHeight);
      if (this.frozen) this.drawStill();
    }
    schedule() {
      cancelAnimationFrame(this.raf);
      if (this.disposed || !this.visible || this.frozen) return;
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
    frame = (now) => {
      const dt = Math.min(0.1, (now - this.last) / 1e3);
      this.last = now;
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < MAX_STEPS) {
        this.world.step(STEP);
        this.acc -= STEP;
        steps++;
      }
      if (steps === MAX_STEPS) this.acc = 0;
      this.renderer.render(this.world, dt);
      this.raf = requestAnimationFrame(this.frame);
    };
    /** Let the ecosystem settle, then show a single frame. */
    drawStill() {
      if (this.world.time < 4) {
        for (let i = 0; i < 240; i++) this.world.step(STEP);
      }
      this.renderer.render(this.world, STEP);
    }
    onMotionPreference = () => {
      if (this.frozen) {
        cancelAnimationFrame(this.raf);
        this.drawStill();
      } else {
        this.schedule();
      }
    };
    toLocal(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      return { x, y, inside };
    }
    onPointerMove = (e) => {
      const { x, y, inside } = this.toLocal(e);
      const p = this.world.pointer;
      p.x = x;
      p.y = y;
      p.active = inside && e.pointerType !== "touch";
    };
    onPointerDown = (e) => {
      const { x, y, inside } = this.toLocal(e);
      if (inside && !this.frozen) this.world.splash(x, y);
    };
    onPointerLeave = () => {
      this.world.pointer.active = false;
    };
  };
  
    const states = new WeakMap();
    let mainWorld = null;
    if (typeof window !== 'undefined') {
      const prevTap = window.__agyPocketAnimalTap;
      window.__agyPocketAnimalTap = (x, y) => {
        if (mainWorld) mainWorld.splash(x, y);
        if (prevTap) prevTap(x, y);
      };
    }
    return function renderShark(ctx, width, height, theme, seconds, strength, fx) {
      const isPreview = height <= 220;
      const dpr = isPreview ? 1 : (ctx.getTransform().a || 1);
      let st = states.get(ctx);
      if (!st) {
        const fakeCanvas = { width: 0, height: 0, getContext: () => ctx };
        const world = new World(undefined, isPreview ? 18 : undefined, !isPreview, isPreview);
        const renderer = new AsciiRenderer(fakeCanvas);
        st = { world, renderer, lastSec: seconds, acc: 0, width: 0, height: 0, dpr: 0 };
        states.set(ctx, st);
      }
      st.renderer.ctx = ctx;
      if (!isPreview) mainWorld = st.world;
      const mode = theme.light ? 'light' : 'dark';
      if (st.renderer.palette !== (mode === 'light' ? PALETTES.light : PALETTES.dark)) {
        st.renderer.setTheme(mode);
      }
      if (st.width !== width || st.height !== height || st.dpr !== dpr) {
        const first = st.width === 0;
        st.width = width; st.height = height; st.dpr = dpr;
        st.renderer.resize(width, height, dpr);
        st.world.resize(width, height, st.renderer.cellWidth, st.renderer.cellHeight);
        if (first) for (let i = 0; i < 120; i++) st.world.step(1 / 60);
      }
      let dt = seconds - st.lastSec;
      st.lastSec = seconds;
      if (dt < 0 || dt > 0.25) dt = 1 / 60;
      st.acc += dt;
      let steps = 0;
      while (st.acc >= 1 / 60 && steps < 4) { st.world.step(1 / 60); st.acc -= 1 / 60; steps++; }
      if (steps === 4) st.acc = 0;
      ctx.save();
      ctx.globalAlpha = strength;
      st.renderer.render(st.world, dt || (1 / 60));
      ctx.restore();
    };
  })();

  return function draw(ctx, width, height, theme, seconds, strength = 1, calm, fx) {
    if (!(width > 0 && height > 0)) return;
    if (theme && (theme.id === 'shark-ink' || theme.id === 'shark-paper')) {
      sharkScene(ctx, width, height, theme, seconds, strength, fx);
      return;
    }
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
