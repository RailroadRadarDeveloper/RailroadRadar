import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function loadEnv() {
  const ctx = { console };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(repoRoot, 'assets/js/amtrak-trainsets.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(repoRoot, 'assets/js/amtrak-locomotives.js'), 'utf8'), ctx);
  const tsJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'assets/data/amtrak-trainsets.json'), 'utf8'));
  const locoJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'assets/data/amtrak-locomotives.json'), 'utf8'));
  ctx.rrAmtrakTrainsets.loadData(tsJson);
  // Load amtrak-locomotives.json into amtrak-locomotives.js via mock fetch? No, re-run with mock fetch:
  const ctx2 = {
    console,
    fetch: () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(locoJson) })
  };
  ctx2.window = ctx2;
  ctx2.globalThis = ctx2;
  ctx2.rrAmtrakTrainsets = ctx.rrAmtrakTrainsets;
  vm.createContext(ctx2);
  vm.runInContext(fs.readFileSync(path.join(repoRoot, 'assets/js/amtrak-locomotives.js'), 'utf8'), ctx2);
  return ctx2.rrAmtrakLocoRosterReady.then(() => ({ ts: ctx.rrAmtrakTrainsets, locos: ctx2, tsJson }));
}

test('amtrak-trainsets.json has verified Legacy, NextGen, and Airo sets with no duplicate ends', async () => {
  const { ts, tsJson } = await loadEnv();
  assert.equal(ts.listSets('acela-nextgen').length, 28);
  assert.equal(ts.listSets('acela-legacy').length, 20);
  assert.equal(ts.listSets('amtrak-airo').length, 12);

  const legacyPowerCars = new Set();
  for (const s of ts.listSets('acela-legacy')) {
    assert.ok(s.endA && s.endB, `Legacy set ${s.setNumber} must have both power cars`);
    legacyPowerCars.add(s.endA);
    legacyPowerCars.add(s.endB);
  }
  assert.equal(legacyPowerCars.size, 40, 'All 40 Legacy power cars 2000-2039');

  const nextgenPowerCars = new Set();
  for (const s of ts.listSets('acela-nextgen')) {
    if (s.setNumber === 16) continue; // Pending delivery
    assert.ok(s.endA && s.endB, `NextGen set ${s.setNumber} must have both power cars`);
    nextgenPowerCars.add(s.endA);
    nextgenPowerCars.add(s.endB);
  }
  assert.equal(nextgenPowerCars.size, 54, 'All 54 delivered NextGen power cars');
});

test('Acela train context prevents GE P42DC and Caltrans F59PHI/SC-44 misclassifications', async () => {
  const { locos } = await loadEnv();
  // On Acela train 2254:
  const ng13 = locos.rrAmtrakLocoByNumber('2140', { trainNumber: '2254' });
  assert.equal(ng13.type, 'NextGen Acela');
  assert.equal(ng13.iconUrl, '/assets/amtrak-acela.png');

  // Collision range 2101-2124: NextGen Acela on Acela train, Caltrans SC-44 on non-Acela train
  const ng3 = locos.rrAmtrakLocoByNumber('2109', { trainNumber: '2254' });
  assert.equal(ng3.type, 'NextGen Acela');
  const calSc44 = locos.rrAmtrakLocoByNumber('2109', { trainNumber: '777' });
  assert.equal(calSc44.type, 'Siemens SC-44');

  // Collision range 2001-2015: Acela Legacy on Acela train, Caltrans F59PHI on non-Acela train
  const leg2 = locos.rrAmtrakLocoByNumber('2005', { trainNumber: '2267' });
  assert.equal(leg2.type, 'Acela Legacy');
  const calF59 = locos.rrAmtrakLocoByNumber('2005', { trainNumber: '711' });
  assert.equal(calF59.type, 'EMD F59PHI');

  // Bare set number 13 on an Acela train must NOT resolve to GE P42DC
  assert.equal(locos.rrAmtrakLocoByNumber('13', { trainNumber: '2254' }), null);
  // On a non-Acela train, 13 is still GE P42DC
  assert.equal(locos.rrAmtrakLocoByNumber('13', { trainNumber: '48' }).type, 'GE P42DC');
});

test('buildConsistLocomotives orders leading and trailing ends cleanly for Acela & Airo', async () => {
  const { ts } = await loadEnv();
  const ngConsist = ts.buildConsistLocomotives('acela-nextgen-13', 'endB');
  assert.equal(ngConsist.length, 2);
  assert.equal(ngConsist[0].locomotiveId, '2140');
  assert.equal(ngConsist[0].consistPosition, 'leading');
  assert.equal(ngConsist[0].locoType, 'NextGen Acela');
  assert.equal(ngConsist[0].locoIconUrl, '/assets/amtrak-acela.png');
  assert.equal(ngConsist[1].locomotiveId, '2139');
  assert.equal(ngConsist[1].consistPosition, 'trailing');

  const airoConsist = ts.buildConsistLocomotives('amtrak-airo-1', 'endB');
  assert.equal(airoConsist.length, 2);
  assert.equal(airoConsist[0].locomotiveId, '7901');
  assert.equal(airoConsist[0].consistPosition, 'leading');
  assert.match(airoConsist[0].unitName, /Cab Car 7901/);
  assert.equal(airoConsist[1].locomotiveId, '7001');
  assert.equal(airoConsist[1].consistPosition, 'trailing');
  assert.match(airoConsist[1].unitName, /ALC-42E Locomotive 7001/);
});

test('detectFromReport resolves today Dec 26 real reports and corrects P42-misclassified Acela reports', async () => {
  const { ts } = await loadEnv();
  // Real report amtrak_2026-12-26_2254
  const r2254 = ts.detectFromReport({
    agency: 'amtrak',
    trainNumber: '2254',
    locomotives: [{ locomotiveId: '2140', unitName: '2140', locoType: '', customLoco: true, consistPosition: 'leading' }]
  });
  assert.ok(r2254);
  assert.equal(r2254.family, 'acela-nextgen');
  assert.equal(r2254.setNumber, 13);
  assert.equal(r2254.leadingUnit, '2140');
  assert.equal(r2254.trailingUnit, '2139');

  // Real report amtrak_2026-12-26_2267
  const r2267 = ts.detectFromReport({
    agency: 'amtrak',
    trainNumber: '2267',
    locomotives: [
      { locomotiveId: '2039', unitName: '2039', locoType: '', consistPosition: 'leading' },
      { locomotiveId: '2035', unitName: '2035', locoType: '', consistPosition: 'trailing' }
    ]
  });
  assert.ok(r2267);
  assert.equal(r2267.family, 'acela-legacy');
  assert.equal(r2267.setNumber, 9);
  assert.equal(r2267.leadingUnit, '2039');
  assert.equal(r2267.trailingUnit, '2035');

  // P42-misclassified Acela report (bare set number 13)
  const rP42 = ts.detectFromReport({
    agency: 'amtrak',
    trainNumber: '2153',
    locomotives: [{ locomotiveId: '13', unitName: 'GE P42DC #13', locoType: 'GE P42DC', consistPosition: 'leading' }]
  });
  assert.ok(rP42);
  assert.equal(rP42.family, 'acela-nextgen');
  assert.equal(rP42.setNumber, 13);
  assert.equal(rP42.correctedFromP42, true);
});

test('admin equipmentRoster trainset overrides update pending sets and add future Airo sets', async () => {
  const { ts } = await loadEnv();
  ts.applyRosterOverride({
    railroad: 'Amtrak',
    type: 'trainset',
    trainsetFamily: 'acela-nextgen',
    setNumber: 16,
    endA: '2126',
    endB: '2132',
    status: 'active'
  });
  const m16 = ts.byUnit('2126', { trainNumber: '2153' });
  assert.ok(m16);
  assert.equal(m16.setNumber, 16);
  assert.equal(m16.partnerId, '2132');

  ts.applyRosterOverride({
    railroad: 'Amtrak',
    type: 'trainset',
    trainsetFamily: 'amtrak-airo',
    setNumber: 13,
    endA: '7013',
    endB: '7605',
    status: 'active'
  });
  const mAiro13 = ts.byUnit('7605');
  assert.ok(mAiro13);
  assert.equal(mAiro13.family, 'amtrak-airo');
  assert.equal(mAiro13.setNumber, 13);
  assert.equal(mAiro13.partnerId, '7013');
});
