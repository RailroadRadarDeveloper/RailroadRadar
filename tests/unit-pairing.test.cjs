// Decision for the unit roster page: pairing vs Running Solo.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert');

const sandbox = {};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../assets/js/unit-page.js'), 'utf8'), sandbox);

const decide = sandbox.rrUnitPairingDecision;
assert.equal(typeof decide, 'function');

function ids(row, key) {
  return (row[key] || []).map(function (u) { return u.id; });
}

const pairing = {
  id: 'pair',
  locomotives: [{ locomotiveId: '1030', locoType: 'F40PH' }],
  vehicleId: '1811',
  trainNumber: '371',
  reportedByLabel: 'Alex S.',
  updatedAt: 2000
};
const olderSolo = {
  id: 'old-solo',
  locomotiveId: '1030',
  locoType: 'F40PH',
  updatedAt: 1000
};
const newerSolo = {
  id: 'new-solo',
  locomotiveId: '1030',
  locoType: 'F40PH',
  vehicleId: '1030',
  updatedAt: 3000
};
const twoLocos = {
  id: 'two',
  locomotives: [
    { locomotiveId: '1030', locoType: 'F40PH' },
    { locomotiveId: '1072', locoType: 'F40PH' }
  ],
  updatedAt: 2500
};

const cabNewest = decide('mbta', '1030', [olderSolo, pairing]);
assert.equal(cabNewest.kind, 'cab', 'newest pairing shows the cab, not Running Solo');
assert.deepEqual(ids(cabNewest, 'cabs'), ['1811']);
assert.equal(cabNewest.report.id, 'pair');

const soloNewest = decide('mbta', '1030', [pairing, newerSolo]);
assert.equal(soloNewest.kind, 'solo', 'a newer locomotive-only report is Running Solo');
assert.equal(soloNewest.report.id, 'new-solo');

const withOther = decide('mbta', '1030', [twoLocos, pairing]);
assert.equal(withOther.kind, 'with', 'two locomotives show the other locomotive');
assert.deepEqual(ids(withOther, 'locos'), ['1072']);
assert.equal(withOther.report.id, 'two');

const comma = decide('mbta', '1030', [{
  id: 'comma',
  locomotiveId: '1030, 1072, 1706',
  vehicleId: '1706',
  updatedAt: 4000
}]);
assert.notEqual(comma.kind, 'solo');
assert.ok(ids(comma, 'cabs').indexOf('1706') !== -1 || ids(comma, 'locos').indexOf('1706') !== -1);
assert.ok(ids(comma, 'cabs').concat(ids(comma, 'locos')).indexOf('1072') !== -1);

assert.equal(sandbox.rrUnitLiveMatch({ id: '1811', attributes: { label: '1030' } }, ['1030']), true);
assert.equal(sandbox.rrUnitLiveMatch({ id: '1811', attributes: { label: '1700' } }, ['1030', '1811']), true);
assert.equal(sandbox.rrUnitLiveMatch({ id: '2000', attributes: { label: '2000' } }, ['1030']), false);
assert.equal(sandbox.rrUnitLiveMatch({ id: '010', attributes: { label: '' } }, ['10']), true);


const rosterTrip = sandbox.rrUnitRosterTrip;
const rosterData = { vehicles: { '1811': { days: {
  '2026-12-06': [{ train: '371', route: 'CR-Fitchburg', headsign: 'North Station', firstSeen: Date.parse('2026-12-06T12:00:00-05:00'), lastSeen: Date.parse('2026-12-06T13:00:00-05:00') }],
  '2026-12-07': [{ train: '373', route: 'CR-Lowell', headsign: 'Lowell', firstSeen: Date.parse('2026-12-07T12:00:00-05:00'), lastSeen: Date.parse('2026-12-07T13:00:00-05:00') }]
} } } };
const historical = rosterTrip(rosterData, '1811', '', Date.parse('2026-12-06T12:30:00-05:00'));
assert.equal(historical.line, 'Fitchburg Line', 'vehicle-only reports resolve the route for the report date');
assert.equal(historical.train, '371');
assert.equal(historical.dest, 'North Station');
const explicitServiceDate = rosterTrip(rosterData, '1811', '', Date.parse('2026-12-07T12:30:00-05:00'), '2026-12-07');
assert.equal(explicitServiceDate.line, 'Lowell Line', 'an explicit YYYY-MM-DD serviceDate matches the archived day');
assert.equal(explicitServiceDate.train, '373');
const unavailableExplicitDate = rosterTrip(rosterData, '1811', '', Date.parse('2026-12-06T12:30:00-05:00'), '2026-12-08');
assert.equal(unavailableExplicitDate.line, '', 'an explicit serviceDate never falls back to a different archived day');
const exactDate = rosterTrip(rosterData, '1811', '373', Date.parse('2026-12-06T12:30:00-05:00'));
assert.equal(exactDate.line, '', 'do not attach a different service date/train to a historical report');

console.log('unit pairing and historical trip matching: ok');
