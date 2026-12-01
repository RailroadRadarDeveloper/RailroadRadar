/* Rebuild the Fitchburg Line railway file the live map reads instead of Overpass.
   Run: node tools/bake-fitchburg-osm.js
   An existing file is resumed, cell by cell. Delete it first to fetch again.
   Check an existing file without the network: node tools/bake-fitchburg-osm.js --check
   After a rebuild, set the ?v= hash in assets/js/rr-osm-railway.js to the
   file's sha256 sliced to 10 hex characters, then the same for that script in map/index.html.

   One request per 0.05° cell (under the Worker's 0.06° cap). The public Overpass
   server is often down from Cloudflare, so this tries a mirror and writes
   assets/data/fitchburg-osm-railways.json. Re-run when the corridor or speed
   tags change. The site serves that file; the Worker Overpass route stays a
   fallback for cells that are not in it. This script does not write KV. */
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'assets', 'data', 'fitchburg-osm-railways.json');
const CELL = 0.05;
const MIRRORS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];
/* Station order west to east is not required. These are the public stops. */
const STATIONS = [
  [42.36558, -71.06129], [42.38840, -71.11915], [42.39590, -71.17619], [42.38760, -71.19074],
  [42.37430, -71.23561], [42.36190, -71.26006], [42.37897, -71.28241], [42.39563, -71.30236],
  [42.41364, -71.32551], [42.45656, -71.35768], [42.45704, -71.39289], [42.46037, -71.45774],
  [42.51924, -71.50264], [42.55907, -71.58848], [42.54509, -71.64800], [42.53902, -71.73919],
  [42.58072, -71.79261], [42.55348, -71.84849]
];

function cellFor(lat, lng) {
  const south = Math.floor(lat / CELL) * CELL;
  const west = Math.floor(lng / CELL) * CELL;
  return {
    south: south, west: west, north: south + CELL, east: west + CELL,
    key: [south, west].map(function (n) { return n.toFixed(2); }).join(':')
  };
}
function bboxOf(cell) {
  return [cell.south, cell.west, cell.north, cell.east].map(function (n) { return Number(n.toFixed(3)); });
}
function corridorCells() {
  const keys = Object.create(null);
  function cover(lat, lon) {
    const dLat = 0.008, dLon = 0.011;
    [lat - dLat, lat, lat + dLat].forEach(function (la) {
      [lon - dLon, lon, lon + dLon].forEach(function (lo) {
        const cell = cellFor(la, lo);
        keys[cell.key] = cell;
      });
    });
  }
  for (let i = 1; i < STATIONS.length; i++) {
    const a = STATIONS[i - 1], b = STATIONS[i];
    const steps = 80;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      cover(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    }
  }
  return Object.keys(keys).sort().map(function (k) { return keys[k]; });
}
function round5(n) { return Math.round(n * 1e5) / 1e5; }
function clipRuns(geom, box) {
  const s = box[0], w = box[1], n = box[2], e = box[3];
  const pad = 0.003;
  function inside(p) { return p && p.lat >= s - pad && p.lat <= n + pad && p.lon >= w - pad && p.lon <= e + pad; }
  const runs = [];
  let cur = [];
  function flush() { if (cur.length >= 2) runs.push(cur); cur = []; }
  for (let i = 0; i < geom.length; i++) {
    const p = geom[i];
    if (inside(p)) {
      if (!cur.length && i > 0) cur.push(geom[i - 1]);
      cur.push(p);
    } else if (cur.length) {
      cur.push(p);
      flush();
    }
  }
  flush();
  return runs.map(function (run) {
    return run.map(function (p) { return { lat: round5(p.lat), lon: round5(p.lon) }; });
  });
}
function slim(elements, box) {
  const out = [];
  (elements || []).forEach(function (way) {
    const tags = way && way.tags || {};
    if (tags.railway !== 'rail' || !Array.isArray(way.geometry)) return;
    const keep = { railway: 'rail' };
    if (tags.maxspeed) keep.maxspeed = tags.maxspeed;
    if (tags['maxspeed:passenger']) keep['maxspeed:passenger'] = tags['maxspeed:passenger'];
    clipRuns(way.geometry, box).forEach(function (geometry, idx) {
      out.push({ id: way.id, part: idx, tags: keep, geometry: geometry });
    });
  });
  return out;
}
async function queryCell(cell) {
  const box = bboxOf(cell);
  const query = '[out:json][timeout:40];way["railway"="rail"]["service"!~"^(yard|siding|spur|crossover)$"](' +
    box.join(',') + ');out tags geom;';
  let last = 'no mirror';
  for (let round = 1; round <= 4; round++) {
    for (const mirror of MIRRORS) {
      try {
        const res = await fetch(mirror, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json',
            'User-Agent': 'RailroadRadar/osm-bake (https://railroadradar.com)'
          },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(45000)
        });
        if (!res.ok) { last = mirror + ' HTTP ' + res.status; continue; }
        const json = await res.json();
        if (!json || !Array.isArray(json.elements)) { last = mirror + ' bad json'; continue; }
        return slim(json.elements, box);
      } catch (err) {
        last = mirror + ' ' + (err && err.name || err);
      }
    }
    await sleep(4000 * round);
  }
  throw new Error(cell.key + ' ' + last);
}
function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

function speedMph(raw) {
  const s = String(raw || '').trim().toLowerCase();
  const m = /^(\d+(?:\.\d+)?)\s*(mph|mi\/h|km\/h|kph)?$/.exec(s);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === 'km/h' || m[2] === 'kph' ? n * 0.621371 : n;
}
function project(p, a, b) {
  const cos = Math.cos(p.lat * Math.PI / 180), mx = 111320 * cos, my = 110540;
  const ax = a.lon * mx, ay = a.lat * my, bx = b.lon * mx, by = b.lat * my;
  const px = p.lng * mx, py = p.lat * my, dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function nearest(lat, lng, elements) {
  let best = Infinity;
  (elements || []).forEach(function (way) {
    const g = way.geometry || [];
    for (let i = 1; i < g.length; i++) {
      const d = project({ lat: lat, lng: lng }, g[i - 1], g[i]);
      if (d < best) best = d;
    }
  });
  return best;
}
function checkFile(file) {
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const cells = json.cells || {};
  const probes = [
    ['Waltham', 42.37430, -71.23561],
    ['Concord', 42.45656, -71.35768],
    ['Fitchburg', 42.58072, -71.79261]
  ];
  let ways = 0, speeds = 0;
  Object.keys(cells).forEach(function (key) {
    (cells[key] || []).forEach(function (way) {
      ways++;
      if (way.tags && (way.tags.maxspeed || way.tags['maxspeed:passenger'])) speeds++;
    });
  });
  console.log('file', file);
  console.log('cells', Object.keys(cells).length, 'way parts', ways, 'with a speed tag', speeds, 'built', json.built);
  let failed = false;
  probes.forEach(function (probe) {
    const cell = cellFor(probe[1], probe[2]);
    const elements = cells[cell.key] || [];
    const dist = nearest(probe[1], probe[2], elements);
    const ok = elements.length > 0 && dist <= 80;
    if (!ok) failed = true;
    console.log(probe[0], cell.key, 'parts', elements.length, 'nearest_m', Math.round(dist), ok ? 'ok' : 'FAIL');
  });
  if (!Object.keys(cells).length || failed) process.exit(1);
}

async function main() {
  if (process.argv.indexOf('--check') !== -1) { checkFile(OUT); return; }
  const cells = corridorCells();
  let body = { route: 'mbta:CR-Fitchburg', cell: CELL, built: '', source: '', cells: {} };
  if (fs.existsSync(OUT)) {
    try { body = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (_) {}
    body.cells = body.cells || {};
  }
  console.log('querying', cells.length, 'cells;', Object.keys(body.cells).length, 'already saved');
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (Array.isArray(body.cells[cell.key])) {
      console.log((i + 1) + '/' + cells.length + ' ' + cell.key + ' cached ' + body.cells[cell.key].length);
      continue;
    }
    process.stdout.write((i + 1) + '/' + cells.length + ' ' + cell.key + ' ');
    const elements = await queryCell(cell);
    console.log(elements.length);
    body.cells[cell.key] = elements;
    body.built = new Date().toISOString().slice(0, 10);
    body.source = 'OpenStreetMap via Overpass (service ways yard/siding/spur/crossover omitted)';
    body.route = 'mbta:CR-Fitchburg';
    body.cell = CELL;
    fs.writeFileSync(OUT, JSON.stringify(body));
    await sleep(2500);
  }
  console.log('wrote', OUT, fs.statSync(OUT).size, 'bytes');
  checkFile(OUT);
}
main().catch(function (err) { console.error(err); process.exit(1); });
