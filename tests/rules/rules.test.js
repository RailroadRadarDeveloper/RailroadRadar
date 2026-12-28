// Allow/deny cases for each collection in firestore.rules. Run through run.js, which starts the emulator.
import fs from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const { FieldValue, Timestamp } = firebase.firestore;
// Every denied write is otherwise logged as a warning.
firebase.firestore.setLogLevel('silent');
const now = () => FieldValue.serverTimestamp();
const hoursFromNow = (h) => Timestamp.fromMillis(Date.now() + h * 3600e3);
const TOKEN = 'a'.repeat(32);

const USERS = {
  alice: { email: 'alice@example.com' },
  bob: { email: 'bob@example.com' },
  unverified: { email: 'unv@example.com', email_verified: false },
  banned: { email: 'banned@example.com' },
  bannedMail: { email: 'bm@example.com' },
  admin: { email: 'admin@example.com' },
  viewer: { email: 'viewer@example.com' },
  fakeViewer: { email: 'viewer@example.com', email_verified: false },
  noperms: { email: 'noperms@example.com' },
  ver: { email: 'ver@example.com' },
  owner: { email: 'turokerr@gmail.com' },
  fakeOwner: { email: 'turokerr@gmail.com', email_verified: false },
  // Looks like a real Firebase uid (28 mixed-case chars), for legacy uid-keyed shares.
  LegacyUid0123456789abcdefXYZ: { email: 'legacy@example.com' }
};
const LEGACY = 'LegacyUid0123456789abcdefXYZ';

let env;
const as = (uid) => env.authenticatedContext(uid, { email_verified: true, ...USERS[uid] }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const ok = (p) => assertSucceeds(p);
const no = (p) => assertFails(p);

const pairing = (uid, extra) => ({ leadCar: '1700', engine: '1036', reportedByUid: uid, updatedAt: now(), ...extra });
const trip = (uid, extra) => ({
  userId: uid, railroad: 'mbta', originStationId: 'a', originName: 'A', destStationId: 'b', destName: 'B',
  trainNumber: '371', startTime: '2026-10-15T18:00', miles: 12.5, ...extra
});
const stopActuals = (uid, extra) => ({
  agency: 'mbta', trainNumber: '371', serviceDate: '2026-10-15', stops: [{ id: 'a', t: 1 }], updatedAt: now(), updatedByUid: uid, ...extra
});
const share = (uid, extra) => ({ uid, lat: 42.3, lon: -71.1, expireAt: hoursFromNow(1), active: true, ...extra });
const profile = (uid, extra) => ({ uid, username: 'Alice', displayName: 'Alice', photoURL: null, ...extra });
const appeal = (uid, extra) => ({ uid, message: 'please', createdAt: now(), status: 'open', token: TOKEN, ...extra });
const survey = (extra) => ({ v: 1, rating: 4, source: 'page', createdAt: now(), ...extra });
const comment = (uid, extra) => ({ uid, text: 'Nice', displayName: 'Alice', createdAt: now(), ...extra });
// A report as the site writes it on first submission.
const entry = (uid, extra) => ({ uid, label: 'A.', displayMode: 'first_initial', at: Date.now(), verified: false, ...extra });
const report = (uid, extra) => ({
  agency: 'mbta', trainNumber: null, vehicleId: '1700', unitName: '1036', serviceDate: null,
  reportedByUid: uid, reportedByDisplayMode: 'first_initial', reportedByLabel: 'A.', reportedByPhotoURL: null,
  reportedByVerified: false, contributors: [entry(uid)], updatedAt: now(), comment: '',
  firstReportedByUid: uid, firstReportedByDisplayMode: 'first_initial', firstReportedByLabel: 'A.',
  locomotives: null, locomotiveId2: '', unitName2: '', locoType2: '', locoIconUrl2: null,
  locomotiveId: '1036', specialOverride: false, locoType: '', locoIconUrl: '/assets/hsp46.png', createdAt: now(), ...extra
});
const pending = (uid, extra) => {
  const { createdAt, ...r } = report(uid);
  return { ...r, status: 'pending', submittedAt: now(), ...extra };
};
// An Acela equipment report as the site writes it.
const ymd = (days) => new Date(Date.now() + days * 86400e3).toISOString().slice(0, 10);
const equip = (uid, extra) => ({
  trainNumber: '2153', from: ymd(0), until: ymd(30), type: 'legacy', uid,
  reportedByLabel: 'A.', reportedByDisplayMode: 'first_initial', reportedByVerified: false, createdAt: now(), ...extra
});
const auditEntry = (uid, extra) => ({ uid, email: USERS[uid].email, name: 'N', label: 'A.', displayMode: 'first_initial', at: Date.now(), verified: false, ...extra });

before(async () => {
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-railroadradar',
    firestore: { host, port: Number(port), rules: fs.readFileSync(process.env.RULES_FILE, 'utf8') }
  });
});

after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const b = ctx.firestore().batch();
    const set = (p, d) => b.set(ctx.firestore().doc(p), d);
    set('bannedUsers/banned', { uid: 'banned', statusToken: TOKEN });
    set('bannedEmails/bm@example.com', { email: 'bm@example.com', uid: 'someone', statusToken: TOKEN });
    set('admins/admin@example.com', { perms: { viewReports: true, banUsers: true, manageAdmins: true, deleteReports: true } });
    set('admins/viewer@example.com', { perms: { viewReports: true, banUsers: false, manageAdmins: false, deleteReports: false } });
    set('admins/noperms@example.com', { perms: { viewReports: false, banUsers: false, manageAdmins: false, deleteReports: false } });
    set('verifiedReporters/ver', { uid: 'ver' });
    set('reportHold/alice', { required: true });
    set('pairings/1700', pairing('alice'));
    set('trainReports/r1', { reportedByUid: 'alice', trainNumber: '371' });
    set('acelaEquipment/e1', { ...equip('bob'), createdAt: Timestamp.now() });
    set('pendingReports/p1', { reportedByUid: 'alice' });
    set('reportAudit/a1', { reportedByUid: 'alice' });
    set('actionLog/l1', { action: 'x', uid: 'alice', at: 1 });
    set('userSettings/alice', { theme: 'dark' });
    set('usernames/alice', { uid: 'alice', username: 'Alice' });
    set('publicProfiles/alice', profile('alice'));
    set('tripLogs/alicePublic', trip('alice', { hiddenPublic: false }));
    set('tripLogs/alicePrivate', trip('alice', { hiddenPublic: true }));
    set('tripLogs/bobPublic', trip('bob', { hiddenPublic: false }));
    set('trainStopActuals/s1', stopActuals('alice'));
    set('specialMoveShares/aliceshr01', share('alice'));
    set('specialMoveShares/bobshare01', share('bob', { expireAt: hoursFromNow(-1) }));
    set('specialMoveShares/' + LEGACY, share(LEGACY));
    set('accounts/alice', { uid: 'alice' });
    set('pressReleases/pr1', { title: 'News', commentsEnabled: true });
    set('pressReleases/pr2', { title: 'Closed', commentsEnabled: false });
    set('surveyResponses/s1', { v: 1, rating: 5, source: 'popup', email: 'x@example.com' });
    set('pressReleases/pr1/comments/c1', comment('alice', { email: 'alice@example.com', displayName: 'alice@example.com' }));
    await b.commit();
  });
});

describe('admin checks', () => {
  it('bootstrap email counts only when verified', async () => {
    await ok(as('owner').collection('admins').get());
    await no(as('fakeOwner').collection('admins').get());
  });
  it('an admin doc grants admin', () => ok(as('viewer').collection('admins').get()));
  it('an admin doc with every perm off grants nothing', async () => {
    await no(as('noperms').collection('admins').get());
    await no(as('noperms').collection('accounts').get());
    await no(as('noperms').doc('specialUnits/x').set({ a: 1 }));
  });
  it('an admin doc does not count for an unverified email', async () => {
    await no(as('fakeViewer').collection('admins').get());
    await no(as('fakeViewer').doc('specialUnits/x').set({ a: 1 }));
  });
});

describe('pairings', () => {
  // No page or Worker uses pairings, so the rules no longer have a match for it.
  it('nobody reads or writes', async () => {
    await no(anon().doc('pairings/1700').get());
    await no(as('bob').doc('pairings/1701').set(pairing('bob', { leadCar: '1701' })));
    await no(as('alice').doc('pairings/1700').delete());
  });
});

describe('trainReports', () => {
  it('anyone can read', () => ok(anon().doc('trainReports/r1').get()));
  it('verified user writes own report in the site\'s shape', async () => {
    await ok(as('bob').doc('trainReports/mbta_1700').set(report('bob')));
    await no(as('bob').doc('trainReports/r2').set({ reportedByUid: 'bob' }));
  });
  it('denies a doc id for another agency, extra fields, emails and outside icons', async () => {
    await no(as('bob').doc('trainReports/amtrak_1700').set(report('bob')));
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', { extra: 1 })));
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', { reportedByEmail: 'bob@example.com' })));
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', { locoIconUrl: 'https://example.com/x.png' })));
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', { unitName: ['x'.repeat(200)] })));
  });
  it('accepts a Not sure section that ends at the split without a destination', async () => {
    await ok(as('bob').doc('trainReports/mbta_1700').set(report('bob', {
      sectionMode: 'not_sure', sectionTrainNumber: '', sectionDestination: '',
      sectionSplitPoint: '', sectionStopAtSplit: true
    })));
  });
  it('accepts a specific section only with train, destination, and split point', async () => {
    await ok(as('bob').doc('trainReports/mbta_1700').set(report('bob', {
      sectionMode: 'specific', sectionTrainNumber: '448', sectionDestination: 'Boston (BOS)',
      sectionSplitPoint: 'Albany-Rensselaer', sectionStopAtSplit: false
    })));
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', {
      sectionMode: 'specific', sectionTrainNumber: '448', sectionDestination: '',
      sectionSplitPoint: 'Albany-Rensselaer', sectionStopAtSplit: false
    })));
  });
  it('rejects a Not sure report that assigns a destination or does not stop at the split', async () => {
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', {
      sectionMode: 'not_sure', sectionTrainNumber: '448', sectionDestination: '',
      sectionSplitPoint: '', sectionStopAtSplit: true
    })));
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', {
      sectionMode: 'not_sure', sectionTrainNumber: '', sectionDestination: '',
      sectionSplitPoint: '', sectionStopAtSplit: false
    })));
  });
  it('the verified badge needs a verifiedReporters doc', async () => {
    await no(as('bob').doc('trainReports/mbta_1700').set(report('bob', { reportedByVerified: true, contributors: [entry('bob', { verified: true })] })));
    await ok(as('ver').doc('trainReports/mbta_1700').set(report('ver', { reportedByVerified: true, contributors: [entry('ver', { verified: true })] })));
  });
  it('a held user cannot write reports directly', () => no(as('alice').doc('trainReports/mbta_1700').set(report('alice'))));
  it('blocks repeated updates to the same train for 30 seconds', async () => {
    const ref = as('bob').doc('trainReports/mbta_1700');
    await ok(ref.set(report('bob')));
    const { createdAt, ...update } = report('bob', { updatedAt: now() });
    await no(ref.set(update, { merge: true }));
  });
  it('a second reporter appends to contributors and cannot rewrite them', async () => {
    await ok(as('bob').doc('trainReports/mbta_1700').set(report('bob')));
    await env.withSecurityRulesDisabled(async (c) => {
      await c.firestore().doc('trainReports/mbta_1700').update({ updatedAt: Timestamp.fromMillis(Date.now() - 31_000) });
    });
    const { createdAt, firstReportedByUid, firstReportedByLabel, firstReportedByDisplayMode, ...base } = report('ver');
    let first;
    await env.withSecurityRulesDisabled(async (c) => { first = (await c.firestore().doc('trainReports/mbta_1700').get()).data().contributors; });
    await no(as('ver').doc('trainReports/mbta_1700').set({ ...base, contributors: [entry('ver')] }, { merge: true }));
    await ok(as('ver').doc('trainReports/mbta_1700').set({ ...base, contributors: [...first, entry('ver')] }, { merge: true }));
  });
  it('denies a report filed under someone else', () => no(as('bob').doc('trainReports/r2').set({ reportedByUid: 'alice' })));
  it('admin may file for someone else', () => ok(as('viewer').doc('trainReports/r2').set({ reportedByUid: 'alice' })));
  it('denies anonymous, unverified, banned uid and banned email', async () => {
    await no(anon().doc('trainReports/r2').set({ reportedByUid: null }));
    await no(as('unverified').doc('trainReports/r2').set({ reportedByUid: 'unverified' }));
    await no(as('banned').doc('trainReports/r2').set({ reportedByUid: 'banned' }));
    await no(as('bannedMail').doc('trainReports/r2').set({ reportedByUid: 'bannedMail' }));
  });
  it('delete: deleteReports admin only', async () => {
    await no(as('bob').doc('trainReports/r1').delete());
    await no(as('viewer').doc('trainReports/r1').delete());
    await ok(as('admin').doc('trainReports/r1').delete());
  });
  // reportedByUid is whoever confirmed the report last, so it does not make the report theirs to delete.
  it('the last reporter cannot delete', () => no(as('alice').doc('trainReports/r1').delete()));
  it('denies taking over someone else\'s report or audit row', async () => {
    await no(as('bob').doc('trainReports/r1').update({ reportedByUid: 'bob' }));
    await no(as('bob').doc('reportAudit/a1').update({ reportedByUid: 'bob' }));
  });
});

// Payload shape written by submitTrainReport: merge, FieldValue.delete scrubbers, section fields, and a locomotives array.
const liveLoco = (id, extra) => ({
  locomotiveId: id, unitName: 'Unit ' + id, locoType: 'HSP-46', locoIconUrl: '/assets/hsp46.png',
  specialOverride: false, customLoco: true, consistPosition: 'unknown', ...extra
});
const liveReport = (uid, extra) => ({
  agency: 'mbta', trainNumber: null, vehicleId: '1700', unitName: 'HSP-46 #2038', serviceDate: null,
  reportedByUid: uid, reportedByDisplayMode: 'first_initial', reportedByLabel: 'A.',
  reportedByPhotoURL: 'https://lh3.googleusercontent.com/a/abc=s96-c', reportedByVerified: false,
  contributors: [entry(uid)], updatedAt: now(), comment: '',
  sectionMode: '', sectionTrainNumber: '', sectionDestination: '', sectionSplitPoint: '', sectionStopAtSplit: false,
  sightingMethod: FieldValue.delete(), sightingOther: FieldValue.delete(), sightingLocation: FieldValue.delete(),
  reportedByEmail: FieldValue.delete(), reportedByName: FieldValue.delete(),
  firstReportedByEmail: FieldValue.delete(), firstReportedByName: FieldValue.delete(),
  firstReportedByUid: uid, firstReportedByDisplayMode: 'first_initial', firstReportedByLabel: 'A.',
  locomotives: [liveLoco('2038')], locomotiveId: '2038', locomotiveId2: '', unitName2: '', locoType2: '', locoIconUrl2: null,
  specialOverride: false, locoType: 'HSP-46', locoIconUrl: '/assets/hsp46.png', createdAt: now(), ...extra
});

describe('live train report writes', () => {
  it('lets a non-admin create the site payload for each railroad', async () => {
    const cases = [
      ['mbta_2100', { agency: 'mbta', vehicleId: '2100' }],
      ['amtrak_2026-12-21_449', { agency: 'amtrak', trainNumber: '449', vehicleId: '620', serviceDate: '2026-12-21', locomotiveId: '620' }],
      ['mnr_2026-12-21_1501', { agency: 'mnr', trainNumber: '1501', vehicleId: '201', serviceDate: '2026-12-21' }],
      ['lirr_2026-12-21_1701', { agency: 'lirr', trainNumber: '1701', vehicleId: '4001', serviceDate: '2026-12-21' }],
      ['njt_2026-12-21_3701', { agency: 'njt', trainNumber: '3701', vehicleId: '4601', serviceDate: '2026-12-21' }],
      ['ctrail_2026-12-21_4301', { agency: 'ctrail', trainNumber: '4301', vehicleId: '6690', serviceDate: '2026-12-21' }]
    ];
    for (const [id, extra] of cases) {
      await ok(as('bob').doc('trainReports/' + id).set(liveReport('bob', extra), { merge: true }));
    }
  });
  it('lets a second non-admin append to a live report, including five locomotives and a special icon', async () => {
    await ok(as('bob').doc('trainReports/mbta_2101').set(liveReport('bob', { vehicleId: '2101' }), { merge: true }));
    await env.withSecurityRulesDisabled(async (c) => {
      await c.firestore().doc('trainReports/mbta_2101').update({ updatedAt: Timestamp.fromMillis(Date.now() - 31_000) });
    });
    let first;
    await env.withSecurityRulesDisabled(async (c) => { first = (await c.firestore().doc('trainReports/mbta_2101').get()).data().contributors; });
    const locos = ['2030', '2031', '2032', '2033', '2034'].map((id) => liveLoco(id));
    const { createdAt, firstReportedByUid, firstReportedByLabel, firstReportedByDisplayMode, ...update } = liveReport('ver', {
      vehicleId: '2101',
      reportedByVerified: true,
      contributors: [...first, entry('ver', { verified: true })],
      locomotives: locos,
      locomotiveId: '2030',
      locomotiveId2: '2031',
      unitName2: 'Unit 2031',
      locoType2: 'HSP-46',
      locoIconUrl2: '/assets/hsp46.png',
      locoIconUrl: '/assets/special-icons/hsp46-v2-96fe45ec.png'
    });
    await ok(as('ver').doc('trainReports/mbta_2101').set(update, { merge: true }));
  });
  it('lets a non-admin create a five-locomotive report', async () => {
    const locos = ['2030', '2031', '2032', '2033', '2034'].map((id) => liveLoco(id));
    await ok(as('bob').doc('trainReports/mbta_2102').set(liveReport('bob', {
      vehicleId: '2102', locomotives: locos, locomotiveId: '2030',
      locomotiveId2: '2031', unitName2: 'Unit 2031', locoType2: 'HSP-46', locoIconUrl2: '/assets/hsp46.png'
    }), { merge: true }));
  });
  it('lets a held user queue a five-locomotive pending report', async () => {
    const locos = ['2030', '2031', '2032', '2033', '2034'].map((id) => liveLoco(id));
    const { createdAt, sightingMethod, sightingOther, sightingLocation, reportedByEmail, reportedByName, firstReportedByEmail, firstReportedByName, ...body } = liveReport('alice', {
      vehicleId: '2103', locomotives: locos, locomotiveId: '2030',
      locomotiveId2: '2031', unitName2: 'Unit 2031', locoType2: 'HSP-46', locoIconUrl2: '/assets/hsp46.png'
    });
    await ok(as('alice').doc('pendingReports/mbta_2103').set({
      ...body, status: 'pending', submittedAt: now(), sightingMethod: '', sightingOther: '', sightingLocation: ''
    }));
  });
  it('denies a nested locomotive icon that is not an /assets/ png', async () => {
    await no(as('bob').doc('trainReports/mbta_2104').set(liveReport('bob', {
      vehicleId: '2104',
      locomotives: [liveLoco('2038', { locoIconUrl: 'https://example.com/x.png' })]
    }), { merge: true }));
  });
  it('lets a non-admin replace a legacy report that stored null dual fields', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await c.firestore().doc('trainReports/mbta_1713').set({
        agency: 'mbta', trainNumber: null, vehicleId: '1713', unitName: 'HSP-46 #2038', serviceDate: '2026-09-30',
        reportedByUid: 'old', reportedByDisplayMode: 'first_initial', reportedByLabel: 'John H.',
        reportedByPhotoURL: null, reportedByVerified: false, comment: '',
        contributors: [entry('old', { label: 'John H.', at: 1 })],
        firstReportedByUid: 'old', firstReportedByDisplayMode: 'first_initial', firstReportedByLabel: 'John H.',
        locomotives: [liveLoco('2038', { locoIconUrl: null })],
        locomotiveId: '2038', locomotiveId2: null, unitName2: null, locoType2: null, locoIconUrl2: null,
        locoType: 'HSP-46', locoIconUrl: null, specialOverride: false,
        createdAt: Timestamp.fromMillis(Date.now() - 86400000),
        updatedAt: Timestamp.fromMillis(Date.now() - 86400000)
      });
    });
    const { createdAt, firstReportedByUid, firstReportedByLabel, firstReportedByDisplayMode, ...update } = liveReport('bob', {
      vehicleId: '1713',
      contributors: [entry('old', { label: 'John H.', at: 1 }), entry('bob')]
    });
    await ok(as('bob').doc('trainReports/mbta_1713').set(update, { merge: true }));
  });
});

describe('train report appreciation hearts', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('trainReports/heartable').set(report('alice'));
    });
  });
  it('lets an eligible user add one heart credited to the current reporter', async () => {
    const ref = as('bob').doc('reportHearts/heartable_bob');
    await ok(ref.set({ reportId: 'heartable', uid: 'bob', ownerUid: 'alice', createdAt: now() }));
    await no(ref.set({ reportId: 'heartable', uid: 'bob', ownerUid: 'alice', createdAt: now() }));
  });
  it('prevents self-hearts and forged recipients', async () => {
    await no(as('alice').doc('reportHearts/heartable_alice').set({
      reportId: 'heartable', uid: 'alice', ownerUid: 'alice', createdAt: now()
    }));
    await no(as('bob').doc('reportHearts/heartable_bob').set({
      reportId: 'heartable', uid: 'bob', ownerUid: 'bob', createdAt: now()
    }));
  });
  it('prevents anonymous, unverified, banned and report-held users', async () => {
    const heart = (uid) => ({ reportId: 'heartable', uid, ownerUid: 'alice', createdAt: now() });
    await no(anon().doc('reportHearts/heartable_guest').set(heart('guest')));
    await no(as('unverified').doc('reportHearts/heartable_unverified').set(heart('unverified')));
    await no(as('banned').doc('reportHearts/heartable_banned').set(heart('banned')));
    await no(as('bannedMail').doc('reportHearts/heartable_bannedMail').set(heart('bannedMail')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('reportHold/ver').set({ required: true });
    });
    await no(as('ver').doc('reportHearts/heartable_ver').set(heart('ver')));
    await no(as('alice').doc('reportHearts/heartable_alice').set(heart('alice')));
  });
  it('allows a user to remove their own heart but not update or remove another user\'s', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('reportHearts/heartable_bob').set({ reportId: 'heartable', uid: 'bob', ownerUid: 'alice', createdAt: Timestamp.now() });
    });
    await no(as('bob').doc('reportHearts/heartable_bob').update({ ownerUid: 'bob' }));
    await no(as('alice').doc('reportHearts/heartable_bob').delete());
    await ok(as('bob').doc('reportHearts/heartable_bob').delete());
  });
  it('does not fall back to the historical first reporter when the current author is missing', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('trainReports/legacy-no-current-author').set({
        ...report('alice'), reportedByUid: null, firstReportedByUid: 'alice'
      });
    });
    await no(as('viewer').doc('reportHearts/legacy-no-current-author_viewer').set({
      reportId: 'legacy-no-current-author', uid: 'viewer', ownerUid: 'alice', createdAt: now()
    }));
  });
  it('credits the latest reporter after someone else reports the same equipment again', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('trainReports/rereported').set({
        ...report('bob'), firstReportedByUid: 'ver', reportedByUid: 'bob'
      });
    });
    // Credited to the current reporter (bob), not the original one (ver).
    await ok(as('viewer').doc('reportHearts/rereported_viewer').set({ reportId: 'rereported', uid: 'viewer', ownerUid: 'bob', createdAt: now() }));
    await no(as('noperms').doc('reportHearts/rereported_noperms').set({ reportId: 'rereported', uid: 'noperms', ownerUid: 'ver', createdAt: now() }));
    // The original reporter may appreciate the new reporter's report; the current reporter may not.
    await ok(as('ver').doc('reportHearts/rereported_ver').set({ reportId: 'rereported', uid: 'ver', ownerUid: 'bob', createdAt: now() }));
    await no(as('bob').doc('reportHearts/rereported_bob').set({ reportId: 'rereported', uid: 'bob', ownerUid: 'bob', createdAt: now() }));
  });
  it('accepts an optional public display label but never an email', async () => {
    await ok(as('bob').doc('reportHearts/heartable_bob').set({ reportId: 'heartable', uid: 'bob', ownerUid: 'alice', createdAt: now(), label: 'Bob B.' }));
    await ok(as('viewer').doc('reportHearts/heartable_viewer').set({ reportId: 'heartable', uid: 'viewer', ownerUid: 'alice', createdAt: now(), label: 'Vic V.' }));
    await no(as('viewer').doc('reportHearts/heartable_viewer').set({ reportId: 'heartable', uid: 'viewer', ownerUid: 'alice', createdAt: now(), label: 'viewer@example.com' }));
    await no(as('ver').doc('reportHearts/heartable_ver').set({ reportId: 'heartable', uid: 'ver', ownerUid: 'alice', createdAt: now(), label: 'x'.repeat(61) }));
    await no(as('ver').doc('reportHearts/heartable_ver').set({ reportId: 'heartable', uid: 'ver', ownerUid: 'alice', createdAt: now(), email: 'ver@example.com' }));
  });
  it('creates a private appreciation notification only with its matching heart and lets its owner mark it read', async () => {
    const bob = as('bob');
    const heart = bob.doc('reportHearts/heartable_bob');
    const notice = bob.doc('userNotifications/alice/items/heartable_bob');
    const batch = bob.batch();
    batch.set(heart, {
      reportId: 'heartable', uid: 'bob', ownerUid: 'alice',
      createdAt: now(), label: 'Bob B.'
    });
    batch.set(notice, {
      type: 'report_appreciation', reportId: 'heartable',
      reportLabel: 'Train 371 · ACS-64', actorUid: 'bob',
      actorLabel: 'Bob B.', actorPhotoURL: 'https://example.com/bob.jpg', createdAt: now(), readAt: null,
      expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000)
    });
    await ok(batch.commit());
    await ok(as('alice').doc('userNotifications/alice/items/heartable_bob').get());
    await no(as('bob').doc('userNotifications/alice/items/heartable_bob').get());
    await ok(as('alice').doc('userNotifications/alice/items/heartable_bob').update({ readAt: now() }));
    await no(as('bob').doc('userNotifications/alice/items/heartable_bob').update({ readAt: now() }));
    // A later appreciation can refresh the deterministic notice without reading it first.
    await ok(as('bob').doc('reportHearts/heartable_bob').delete());
    const again = bob.batch();
    again.set(heart, {
      reportId: 'heartable', uid: 'bob', ownerUid: 'alice',
      createdAt: now(), label: 'Bob B.'
    });
    again.update(notice, {
      reportLabel: 'Train 371 · ACS-64', actorPhotoURL: 'https://example.com/bob.jpg', createdAt: now(), readAt: null,
      expiresAt: Timestamp.fromMillis(Date.now() + 90 * 24 * 60 * 60 * 1000)
    });
    await ok(again.commit());
  });
  it('rejects forged appreciation notifications without a matching report heart', async () => {
    await no(as('bob').doc('userNotifications/alice/items/heartable_bob').set({
      type: 'report_appreciation', reportId: 'heartable',
      reportLabel: 'Train 371', actorUid: 'bob',
      actorLabel: 'Bob B.', createdAt: now(), readAt: null
    }));
  });
  it('lets a rider add only a label to their own older heart that has none', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('reportHearts/heartable_bob').set({ reportId: 'heartable', uid: 'bob', ownerUid: 'alice', createdAt: Timestamp.now() });
      await ctx.firestore().doc('reportHearts/heartable_viewer').set({ reportId: 'heartable', uid: 'viewer', ownerUid: 'alice', createdAt: Timestamp.now(), label: 'Vic V.' });
    });
    const bob = as('bob').doc('reportHearts/heartable_bob');
    // Not someone else's heart, not signed out, not unverified, not banned.
    await no(as('viewer').doc('reportHearts/heartable_bob').update({ label: 'Vic V.' }));
    await no(anon().doc('reportHearts/heartable_bob').update({ label: 'Bob B.' }));
    await no(as('unverified').doc('reportHearts/heartable_bob').update({ label: 'Bob B.' }));
    await no(as('banned').doc('reportHearts/heartable_bob').update({ label: 'Bob B.' }));
    // Label rules: string, 1-60 chars, no email.
    await no(bob.update({ label: 'bob@example.com' }));
    await no(bob.update({ label: 'x'.repeat(61) }));
    await no(bob.update({ label: '' }));
    await no(bob.update({ label: 5 }));
    // Nothing else may change, and nothing may be removed.
    await no(bob.update({ label: 'Bob B.', ownerUid: 'bob' }));
    await no(bob.update({ ownerUid: 'bob' }));
    await no(bob.update({ label: firebase.firestore.FieldValue.delete() }));
    await ok(bob.update({ label: 'Bob B.' }));
    // A heart that already has a label cannot be relabeled.
    await no(bob.update({ label: 'Other Name' }));
    await no(as('viewer').doc('reportHearts/heartable_viewer').update({ label: 'New Name' }));
  });
  it('allows a deleteReports admin to clean up hearts when deleting a report', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('reportHearts/heartable_bob').set({ reportId: 'heartable', uid: 'bob', ownerUid: 'alice', createdAt: Timestamp.now() });
    });
    await ok(as('admin').doc('reportHearts/heartable_bob').delete());
  });
});

describe('acelaEquipment', () => {
  it('anyone can read', () => ok(anon().doc('acelaEquipment/e1').get()));
  it('verified user creates a report in the site\'s shape', async () => {
    await ok(as('bob').collection('acelaEquipment').add(equip('bob')));
    await ok(as('bob').collection('acelaEquipment').add(equip('bob', { type: 'nextgen', from: ymd(10), until: ymd(10), reportedByDisplayMode: 'anonymous', reportedByLabel: 'Anonymous' })));
  });
  it('denies another uid, extra or missing fields, emails and bad values', async () => {
    const c = as('bob').collection('acelaEquipment');
    await no(c.add(equip('alice')));
    await no(c.add(equip('bob', { reportedByEmail: 'bob@example.com' })));
    const { reportedByLabel, ...noName } = equip('bob');
    await no(c.add(noName));
    await no(c.add(equip('bob', { reportedByLabel: 'x'.repeat(121) })));
    await no(c.add(equip('bob', { reportedByLabel: '' })));
    await no(c.add(equip('bob', { reportedByLabel: ['A.'] })));
    await no(c.add(equip('bob', { reportedByDisplayMode: 'email' })));
    await no(c.add(equip('bob', { type: 'amfleet' })));
    await no(c.add(equip('bob', { trainNumber: '171' })));
    await no(c.add(equip('bob', { createdAt: Timestamp.now() })));
  });
  it('enforces the date window', async () => {
    const c = as('bob').collection('acelaEquipment');
    await no(c.add(equip('bob', { from: ymd(-5), until: ymd(1) })));
    await no(c.add(equip('bob', { from: ymd(5), until: ymd(4) })));
    await no(c.add(equip('bob', { from: ymd(100), until: ymd(190) })));
    await no(c.add(equip('bob', { from: ymd(1), until: ymd(130) })));
    await no(c.add(equip('bob', { from: '2026-13-01' })));
  });
  it('the verified badge needs a verifiedReporters doc', async () => {
    await no(as('bob').collection('acelaEquipment').add(equip('bob', { reportedByVerified: true })));
    await ok(as('ver').collection('acelaEquipment').add(equip('ver', { reportedByVerified: true })));
  });
  it('denies anonymous, unverified, banned and held users', async () => {
    await no(anon().collection('acelaEquipment').add(equip(null)));
    await no(as('unverified').collection('acelaEquipment').add(equip('unverified')));
    await no(as('banned').collection('acelaEquipment').add(equip('banned')));
    await no(as('bannedMail').collection('acelaEquipment').add(equip('bannedMail')));
    await no(as('alice').collection('acelaEquipment').add(equip('alice')));
  });
  it('nobody edits; the reporter or a deleteReports admin deletes', async () => {
    await no(as('bob').doc('acelaEquipment/e1').update({ type: 'nextgen' }));
    await no(as('alice').doc('acelaEquipment/e1').delete());
    await no(as('viewer').doc('acelaEquipment/e1').delete());
    await ok(as('bob').doc('acelaEquipment/e1').delete());
  });
  it('a deleteReports admin deletes', () => ok(as('admin').doc('acelaEquipment/e1').delete()));
});

describe('pendingReports', () => {
  it('reporter and admins read, others do not', async () => {
    await ok(as('alice').doc('pendingReports/p1').get());
    await ok(as('viewer').doc('pendingReports/p1').get());
    await no(as('bob').doc('pendingReports/p1').get());
    await no(anon().doc('pendingReports/p1').get());
  });
  it('only a held user creates a pending report, in the site\'s shape', async () => {
    await ok(as('alice').doc('pendingReports/mbta_1700').set(pending('alice')));
    await no(as('alice').doc('pendingReports/mbta_1701').set({ reportedByUid: 'alice' }));
    await no(as('bob').doc('pendingReports/mbta_1702').set(pending('bob')));
    await no(as('alice').doc('pendingReports/mbta_1703').set(pending('bob')));
  });
  it('a held user replaces their own pending report, nobody else\'s', async () => {
    await ok(as('alice').doc('pendingReports/mbta_1700').set(pending('alice')));
    await ok(as('alice').doc('pendingReports/mbta_1700').set(pending('alice', { comment: 'second try' })));
    await env.withSecurityRulesDisabled((c) => c.firestore().doc('reportHold/bob').set({ required: true }));
    await no(as('bob').doc('pendingReports/mbta_1700').set(pending('bob')));
  });
  it('only admins update', async () => {
    await no(as('alice').doc('pendingReports/p1').update({ x: 1 }));
    await ok(as('viewer').doc('pendingReports/p1').update({ x: 1 }));
  });
  it('reporter deletes own', () => ok(as('alice').doc('pendingReports/p1').delete()));
});

describe('reportHold', () => {
  it('user reads own hold only', async () => {
    await ok(as('alice').doc('reportHold/alice').get());
    await no(as('bob').doc('reportHold/alice').get());
  });
  it('only admins write', async () => {
    await no(as('alice').doc('reportHold/alice').delete());
    await ok(as('viewer').doc('reportHold/bob').set({ required: true }));
  });
});

describe('reportAudit', () => {
  it('only admins read', async () => {
    await no(as('alice').doc('reportAudit/a1').get());
    await ok(as('viewer').doc('reportAudit/a1').get());
  });
  it('user appends own audit entry for an existing report', async () => {
    const row = (uid, extra) => ({ reportedByUid: uid, reportedByEmail: USERS[uid].email, updatedAt: now(), contributors: FieldValue.arrayUnion(auditEntry(uid)), ...extra });
    await ok(as('bob').doc('reportAudit/r1').set(row('bob')));
    await no(as('bob').doc('reportAudit/r1').set(row('alice')));
    await no(as('bob').doc('reportAudit/missing').set(row('bob')));
    await no(as('bob').doc('reportAudit/r1').set(row('bob', { reportedByEmail: 'alice@example.com' })));
    await no(as('bob').doc('reportAudit/r1').set(row('bob', { contributors: [auditEntry('bob')] })));
  });
});

describe('actionLog', () => {
  it('user creates own entry with action, uid and at', async () => {
    await ok(as('bob').doc('actionLog/l2').set({ action: 'x', uid: 'bob', at: now() }));
    await no(as('bob').doc('actionLog/l3').set({ action: 'x', uid: 'alice', at: now() }));
    await no(as('bob').doc('actionLog/l4').set({ action: 'x', uid: 'bob' }));
    await no(as('banned').doc('actionLog/l5').set({ action: 'x', uid: 'banned', at: now() }));
  });
  it('at must be the server time, and no other fields or emails', async () => {
    await no(as('bob').doc('actionLog/l6').set({ action: 'x', uid: 'bob', at: 1 }));
    await no(as('bob').doc('actionLog/l7').set({ action: 'x', uid: 'bob', at: now(), extra: 1 }));
    await no(as('bob').doc('actionLog/l8').set({ action: 'x', uid: 'bob', at: now(), email: 'alice@example.com' }));
  });
  it('nobody updates, only the bootstrap admin deletes', async () => {
    await no(as('admin').doc('actionLog/l1').update({ at: 2 }));
    await no(as('admin').doc('actionLog/l1').delete());
    await ok(as('owner').doc('actionLog/l1').delete());
  });
  it('only admins read', async () => {
    await no(as('alice').doc('actionLog/l1').get());
    await ok(as('viewer').doc('actionLog/l1').get());
  });
});

describe('userSettings', () => {
  it('own doc only', async () => {
    await ok(as('alice').doc('userSettings/alice').get());
    await ok(as('alice').doc('userSettings/alice').set({ theme: 'light' }));
    await no(as('bob').doc('userSettings/alice').get());
    await no(anon().doc('userSettings/alice').get());
  });
  it('banned user loses access', () => no(as('banned').doc('userSettings/banned').get()));
  it('denies writing someone else\'s settings', () => no(as('bob').doc('userSettings/alice').set({ theme: 'light' })));
});

describe('bannedUsers and bannedEmails', () => {
  it('banned user reads own ban, others do not', async () => {
    await ok(as('banned').doc('bannedUsers/banned').get());
    await no(as('alice').doc('bannedUsers/banned').get());
    await ok(as('bannedMail').doc('bannedEmails/bm@example.com').get());
    await no(as('alice').doc('bannedEmails/bm@example.com').get());
  });
  it('only banUsers admins ban', async () => {
    await no(as('alice').doc('bannedUsers/bob').set({ uid: 'bob' }));
    await no(as('viewer').doc('bannedUsers/bob').set({ uid: 'bob' }));
    await ok(as('admin').doc('bannedUsers/bob').set({ uid: 'bob' }));
    await no(as('viewer').doc('bannedEmails/bob@example.com').set({}));
    await ok(as('admin').doc('bannedEmails/bob@example.com').set({}));
  });
  it('banned user cannot lift their own ban', async () => {
    await no(as('banned').doc('bannedUsers/banned').delete());
    await no(as('bannedMail').doc('bannedEmails/bm@example.com').delete());
  });
});

describe('admins', () => {
  it('user reads own admin doc only', async () => {
    await ok(as('viewer').doc('admins/viewer@example.com').get());
    await ok(as('alice').doc('admins/alice@example.com').get());
    await no(as('alice').doc('admins/admin@example.com').get());
    await no(as('alice').collection('admins').get());
  });
  it('only manageAdmins admins change the list', async () => {
    await no(as('viewer').doc('admins/bob@example.com').set({ perms: {} }));
    await ok(as('admin').doc('admins/bob@example.com').set({ perms: {} }));
    await no(as('alice').doc('admins/alice@example.com').set({ perms: { manageAdmins: true } }));
  });
  it('an admin cannot grant itself manageAdmins', () => no(as('viewer').doc('admins/viewer@example.com').update({ 'perms.manageAdmins': true })));
});

describe('public admin-managed collections', () => {
  for (const c of ['specialUnits', 'locomotiveRoster', 'equipmentRoster', 'tracksideFavorites', 'pressReleases']) {
    it(`${c}: anyone reads, only admins write`, async () => {
      await ok(anon().doc(`${c}/x`).get());
      await no(as('alice').doc(`${c}/x`).set({ a: 1 }));
      await ok(as('viewer').doc(`${c}/x`).set({ a: 1 }));
    });
  }
});

describe('roster editors and edit requests', () => {
  const editor = { uid: 'alice', displayName: 'Alice', username: 'alice', updatedAt: now() };
  const request = (extra) => ({
    agency: 'mbta', unitId: '1030', action: 'update', name: 'Minuteman', type: 'F40PH-3C',
    iconUrl: '/assets/mbta-1030.png', notes: 'Paint name', reason: 'The printed name is wrong',
    current: { name: 'Old', type: 'F40PH' }, uid: 'alice', displayName: 'Alice', status: 'pending', createdAt: now(), ...extra
  });
  it('only admins grant or remove a roster editor', async () => {
    await no(as('alice').doc('rosterEditors/alice').set(editor));
    await ok(as('viewer').doc('rosterEditors/alice').set(editor));
    await ok(as('alice').doc('rosterEditors/alice').get());
    await no(as('bob').doc('rosterEditors/alice').get());
    await no(as('alice').collection('rosterEditors').get());
    await ok(as('viewer').collection('rosterEditors').get());
    await no(as('alice').doc('rosterEditors/alice').delete());
    await ok(as('viewer').doc('rosterEditors/alice').delete());
  });
  it('a trusted editor files a pending request and only an admin reviews it', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('rosterEditors/alice').set({ uid: 'alice', displayName: 'Alice', username: 'alice' });
    });
    await ok(as('bob').collection('rosterEditRequests').add(request({ uid: 'bob', displayName: 'Bob' })));
    const ref = await as('alice').collection('rosterEditRequests').add(request());
    await ok(as('alice').doc(ref.path).get());
    await no(as('bob').doc(ref.path).get());
    await ok(as('alice').collection('rosterEditRequests').where('uid', '==', 'alice').get());
    await no(as('bob').collection('rosterEditRequests').where('uid', '==', 'alice').get());
    await no(as('alice').doc(ref.path).update({ status: 'approved' }));
    await ok(as('viewer').doc(ref.path).update({ status: 'approved', reviewNote: 'Looks right' }));
    await no(as('alice').doc('rosterOverrides/mbta_1030').set({ agency: 'mbta', unitId: '1030', name: 'Minuteman' }));
    await ok(as('viewer').doc('rosterOverrides/mbta_1030').set({ agency: 'mbta', unitId: '1030', name: 'Minuteman', active: true }));
    await ok(anon().doc('rosterOverrides/mbta_1030').get());
  });
});

describe('rosterEditRequests new icon flag', () => {
  const request = (extra = {}) => ({
    agency: 'mbta', unitId: '1030', action: 'update', name: 'New Name', type: 'F40PH-3C',
    iconUrl: null, notes: 'Paint name', reason: 'Needs a new icon',
    current: { name: 'Old', type: 'F40PH' }, uid: 'alice', displayName: 'Alice', status: 'pending', createdAt: now(), ...extra
  });
  it('a trusted editor or any signed-in user can flag a new icon request', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('rosterEditors/alice').set({ uid: 'alice', displayName: 'Alice', username: 'alice' });
    });
    await ok(as('alice').collection('rosterEditRequests').add(request({ iconRequest: true })));
    await ok(as('alice').collection('rosterEditRequests').add(request({ iconRequest: false, iconUrl: '/assets/mbta-1030.png' })));
    await ok(as('alice').collection('rosterEditRequests').add(request({ iconUrl: '/assets/mbta-1030.png' })));
    await ok(as('bob').collection('rosterEditRequests').add(request({ uid: 'bob', iconRequest: true })));
    await no(as('alice').collection('rosterEditRequests').add(request({ iconRequest: 'yes' })));
    await no(as('alice').collection('rosterEditRequests').add(request({ iconRequest: true, iconUrl: '/assets/mbta-1030.png' })));
    await no(as('alice').collection('rosterEditRequests').add(request({ iconRequest: true, iconRequestNote: 'Blue paint' })));
    await no(as('alice').collection('rosterEditRequests').add(request({ iconUrl: 'https://example.com/x.png' })));
  });
});

describe('verifiedReporters', () => {
  // Public for the checkmarks, so it may not hold an email or name.
  const v = (extra) => ({ uid: 'x', verifiedAt: now(), verifiedByUid: 'viewer', ...extra });
  it('anyone reads, only admins write a uid-only doc', async () => {
    await ok(anon().doc('verifiedReporters/x').get());
    await no(as('alice').doc('verifiedReporters/x').set(v()));
    await ok(as('viewer').doc('verifiedReporters/x').set(v()));
    await no(as('viewer').doc('verifiedReporters/x').set(v({ email: 'x@example.com' })));
    await no(as('viewer').doc('verifiedReporters/y').set(v()));
  });
});

describe('usernames', () => {
  it('claim must match the lowercased name and own uid', async () => {
    await ok(as('bob').doc('usernames/bob').set({ uid: 'bob', username: 'Bob' }));
    await no(as('bob').doc('usernames/bobby').set({ uid: 'bob', username: 'Bob' }));
    await no(as('bob').doc('usernames/carol').set({ uid: 'alice', username: 'carol' }));
  });
  it('same format and reserved names as the settings form', async () => {
    await no(as('bob').doc('usernames/admin').set({ uid: 'bob', username: 'admin' }));
    await no(as('bob').doc('usernames/ab').set({ uid: 'bob', username: 'ab' }));
    await no(as('bob').doc('usernames/bob-x').set({ uid: 'bob', username: 'bob-x' }));
    await no(as('bob').doc('usernames/bobx').set({ uid: 'bob', username: 'bobx', extra: 1 }));
  });
  it('only the owner updates or releases a name', async () => {
    await no(as('bob').doc('usernames/alice').set({ uid: 'bob', username: 'alice' }));
    await no(as('bob').doc('usernames/alice').delete());
    await ok(as('alice').doc('usernames/alice').delete());
  });
});

describe('publicProfiles', () => {
  it('anyone reads', () => ok(anon().doc('publicProfiles/alice').get()));
  it('owner writes a card for a username they claimed in the same batch', async () => {
    const db = as('bob');
    const b = db.batch();
    b.set(db.doc('usernames/bob'), { uid: 'bob', username: 'bob' });
    b.set(db.doc('publicProfiles/bob'), profile('bob', { username: 'bob' }));
    await ok(b.commit());
    await no(as('bob').doc('publicProfiles/bob').set({ uid: 'bob', username: 'bob' }));
    await no(as('bob').doc('publicProfiles/alice').set(profile('alice')));
  });
  it('denies a card showing someone else\'s username or an outside photo', async () => {
    await no(as('bob').doc('publicProfiles/bob').set(profile('bob', { username: 'Alice' })));
    await no(as('alice').doc('publicProfiles/alice').set(profile('alice', { photoURL: 'https://example.com/me.png' })));
  });
  it('only the owner deletes a card', () => no(as('bob').doc('publicProfiles/alice').delete()));
});

describe('tripLogs', () => {
  it('create needs own uid, required fields and an /assets/ icon', async () => {
    await ok(as('bob').doc('tripLogs/b1').set(trip('bob', { hiddenPublic: false })));
    await ok(as('bob').doc('tripLogs/b2').set(trip('bob', { hiddenPublic: true, icon: '/assets/hsp46.png' })));
    await no(as('bob').doc('tripLogs/b7').set(trip('bob')));
    await no(as('bob').doc('tripLogs/b8').set(trip('bob', { hiddenPublic: false, notes: 'x'.repeat(2001) })));
    await no(as('bob').doc('tripLogs/b3').set(trip('alice', { hiddenPublic: false })));
    await no(as('bob').doc('tripLogs/b4').set(trip('bob', { hiddenPublic: false, miles: '12' })));
    await no(as('bob').doc('tripLogs/b5').set(trip('bob', { hiddenPublic: false, icon: 'https://example.com/x.png' })));
    const { trainNumber, ...missing } = trip('bob', { hiddenPublic: false });
    await no(as('bob').doc('tripLogs/b6').set(missing));
  });
  it('a public profile query must filter on hiddenPublic', async () => {
    await ok(anon().collection('tripLogs').where('userId', '==', 'alice').where('hiddenPublic', '==', false).get());
    await no(anon().collection('tripLogs').where('userId', '==', 'alice').get());
  });
  it('public trips are readable only while the profile exists', async () => {
    await ok(anon().doc('tripLogs/alicePublic').get());
    await no(anon().doc('tripLogs/alicePrivate').get());
    await no(anon().doc('tripLogs/bobPublic').get());
    await ok(as('bob').doc('tripLogs/bobPublic').get());
  });
  it('only the owner updates or deletes', async () => {
    await no(as('bob').doc('tripLogs/alicePublic').update({ miles: 1 }));
    await no(as('alice').doc('tripLogs/alicePublic').update({ icon: 'javascript:x' }));
    await ok(as('alice').doc('tripLogs/alicePublic').update({ miles: 1 }));
    await ok(as('alice').doc('tripLogs/alicePrivate').delete());
  });
});

describe('trainStopActuals', () => {
  it('anyone reads', () => ok(anon().doc('trainStopActuals/s1').get()));
  it('verified user writes a valid doc under own uid', async () => {
    await ok(as('bob').doc('trainStopActuals/s2').set(stopActuals('bob')));
    await no(as('bob').doc('trainStopActuals/s3').set(stopActuals('alice')));
    await no(as('bob').doc('trainStopActuals/s4').set(stopActuals('bob', { stops: Array(81).fill(1) })));
    await no(as('unverified').doc('trainStopActuals/s5').set(stopActuals('unverified')));
  });
  it('only admins delete', async () => {
    await no(as('alice').doc('trainStopActuals/s1').delete());
    await ok(as('viewer').doc('trainStopActuals/s1').delete());
  });
});

describe('specialMoveShares', () => {
  it('owner shares for at most 6 hours under a per-share code', async () => {
    await ok(as('bob').doc('specialMoveShares/bobshare99').set(share('bob')));
    await no(as('bob').doc('specialMoveShares/bobshare99').set(share('bob', { expireAt: hoursFromNow(7) })));
    await no(as('bob').doc('specialMoveShares/aliceshr99').set(share('alice')));
    await no(as('bob').doc('specialMoveShares/bobshare99').set(share('bob', { icon: '/x/evil.png' })));
    await no(as('bob').doc('specialMoveShares/short').set(share('bob'))); // share id must be 8–20 chars
  });
  it('anyone gets an unexpired active share, not an expired one', async () => {
    await ok(anon().doc('specialMoveShares/aliceshr01').get());
    await no(anon().doc('specialMoveShares/bobshare01').get());
    await ok(as('bob').doc('specialMoveShares/bobshare01').get());
  });
  it('listing requires the active filter and a recent expireAt bound', async () => {
    const q = (backMin) => anon().collection('specialMoveShares').where('active', '==', true).where('expireAt', '>', Timestamp.fromMillis(Date.now() - backMin * 60e3));
    const snap = await ok(q(5).get());
    const ids = snap.docs.map((d) => d.id).sort().join();
    if (ids !== [LEGACY, 'aliceshr01'].sort().join()) throw new Error('listed ' + ids);
    await no(q(20).get());
    await no(anon().collection('specialMoveShares').where('active', '==', true).get());
    await no(anon().collection('specialMoveShares').get());
  });
  it('denies unknown fields on a share', () => no(as('bob').doc('specialMoveShares/bobshare99').set(share('bob', { photoURL: 'https://example.com/x.png' }))));
  it('owner or admin deletes', async () => {
    await no(as('bob').doc('specialMoveShares/aliceshr01').delete());
    await ok(as('alice').doc('specialMoveShares/aliceshr01').delete());
    await ok(as('viewer').doc('specialMoveShares/bobshare01').delete());
  });
  it('owner updates their own share code doc', () => ok(as('alice').doc('specialMoveShares/aliceshr01').set({ lat: 42.4, updatedAt: Date.now() }, { merge: true })));
  it('denies a foreign-uid update', async () => {
    await no(as('bob').doc('specialMoveShares/aliceshr01').set({ lat: 0 }, { merge: true }));
    await no(as('bob').doc('specialMoveShares/aliceshr01').update({ uid: 'bob' }));
    await no(as('alice').doc('specialMoveShares/aliceshr01').update({ uid: 'bob' }));
  });
  it('denies a foreign create over an existing doc', async () => {
    await no(as('bob').doc('specialMoveShares/aliceshr01').set(share('bob')));
    await no(as('bob').doc('specialMoveShares/aliceshr01').set(share('alice')));
  });
  it('denies creating a doc keyed by a uid', () => no(as(LEGACY).doc('specialMoveShares/' + LEGACY + 'x').set(share(LEGACY))));
  it('signed-in viewers can publish fresh presence only for themselves', async () => {
    const viewers = as('bob').collection('specialMoveShares/aliceshr01/viewers');
    await ok(viewers.doc('bob').set({ uid: 'bob', displayName: 'Bob', lastSeen: now() }));
    await ok(anon().doc('specialMoveShares/aliceshr01/viewers/bob').get());
    await no(viewers.doc('alice').set({ uid: 'bob', displayName: 'Bob', lastSeen: now() }));
    await no(viewers.doc('bob').set({ uid: 'bob', displayName: 'bob@example.com', lastSeen: now() }));
    await no(as('unverified').collection('specialMoveShares/aliceshr01/viewers').doc('unverified').set({ uid: 'unverified', displayName: 'Guest', lastSeen: now() }));
    await no(as('bob').collection('specialMoveShares/bobshare01/viewers').doc('bob').set({ uid: 'bob', displayName: 'Bob', lastSeen: now() }));
  });
  it('verified users can comment on active live shares without exposing email', async () => {
    const comments = as('bob').collection('specialMoveShares/aliceshr01/comments');
    await ok(comments.doc('c1').set(comment('bob')));
    await ok(anon().doc('specialMoveShares/aliceshr01/comments/c1').get());
    await no(comments.doc('c2').set(comment('bob', { email: 'bob@example.com' })));
    await no(comments.doc('c3').set(comment('bob', { displayName: 'bob@example.com' })));
    await no(as('unverified').collection('specialMoveShares/aliceshr01/comments').doc('c4').set(comment('unverified')));
    await no(as('bob').collection('specialMoveShares/bobshare01/comments').doc('c5').set(comment('bob')));
  });
  it('legacy owner can end and delete their uid-keyed doc, nobody else can', async () => {
    const legacy = (who) => as(who).doc('specialMoveShares/' + LEGACY);
    await no(legacy('bob').set({ active: false, updatedAt: Date.now(), uid: 'bob' }, { merge: true }));
    await no(legacy('bob').set({ active: false, updatedAt: Date.now(), uid: LEGACY }, { merge: true }));
    await no(legacy('bob').delete());
    // Only ending is allowed on a legacy doc, not keeping it live.
    await no(legacy(LEGACY).set({ lat: 41, updatedAt: Date.now() }, { merge: true }));
    await ok(legacy(LEGACY).get());
    await ok(legacy(LEGACY).set({ active: false, updatedAt: Date.now(), uid: LEGACY }, { merge: true }));
    await no(legacy('bob').delete());
    await ok(legacy(LEGACY).delete());
  });
});

describe('accounts', () => {
  it('own mirror doc only, admins read all', async () => {
    await ok(as('alice').doc('accounts/alice').get());
    await ok(as('bob').doc('accounts/bob').set({ uid: 'bob' }));
    await no(as('bob').doc('accounts/alice').get());
    await no(as('bob').doc('accounts/bob2').set({ uid: 'bob2' }));
    await ok(as('viewer').collection('accounts').get());
  });
});

describe('banAppeals', () => {
  it('an appeal needs the ban\'s status token', async () => {
    const { token, ...noToken } = appeal('banned');
    await no(anon().doc('banAppeals/banned').set(noToken));
    await no(anon().doc('banAppeals/banned').set(appeal('banned', { token: 'b'.repeat(32) })));
    await no(anon().doc('banAppeals/other').set(appeal('other', { email: 'bm@example.com' })));
  });
  it('a banned uid or email files one valid appeal while signed out', async () => {
    await ok(anon().doc('banAppeals/banned').set(appeal('banned')));
    await ok(anon().doc('banAppeals/someone').set(appeal('someone', { email: 'bm@example.com' })));
    await no(anon().doc('banAppeals/banned').set(appeal('banned', { message: 'again' })));
  });
  it('denies appeals for users who are not banned or that break the schema', async () => {
    await no(anon().doc('banAppeals/alice').set(appeal('alice')));
    await no(anon().doc('banAppeals/banned').set(appeal('banned', { status: 'approved' })));
    await no(anon().doc('banAppeals/banned').set(appeal('banned', { extra: 1 })));
    await no(anon().doc('banAppeals/banned').set(appeal('banned', { message: 'x'.repeat(2001) })));
  });
  it('only banUsers admins read', async () => {
    await env.withSecurityRulesDisabled((c) => c.firestore().doc('banAppeals/banned').set({ uid: 'banned', message: 'm', status: 'open' }));
    await no(anon().doc('banAppeals/banned').get());
    await no(as('viewer').doc('banAppeals/banned').get());
    await ok(as('admin').doc('banAppeals/banned').get());
  });
});

describe('unbanned and appealStatus', () => {
  it('anyone gets a doc by a long token, nobody lists', async () => {
    await ok(anon().doc(`unbanned/${TOKEN}`).get());
    await ok(anon().doc(`appealStatus/${TOKEN}`).get());
    await no(anon().doc('unbanned/short').get());
    await no(anon().collection('unbanned').get());
    await no(anon().collection('appealStatus').get());
  });
  it('only banUsers admins write', async () => {
    await no(as('viewer').doc(`unbanned/${TOKEN}`).set({ at: 1 }));
    await ok(as('admin').doc(`unbanned/${TOKEN}`).set({ at: 1 }));
    await no(as('admin').doc('unbanned/short').set({ at: 1 }));
    await ok(as('admin').doc(`appealStatus/${TOKEN}`).set({ status: 'denied', denyReason: 'no' }));
    await no(as('admin').doc(`appealStatus/${TOKEN}`).set({ status: 'denied', uid: 'banned' }));
    await no(as('admin').doc(`appealStatus/${TOKEN}`).set({ status: 'maybe' }));
  });
});

describe('train comments', () => {
  const thread = 'mbta_fitchburg-line_412_2026-11-10';
  const item = (db, id = 'c1') => db.doc(`trainComments/${thread}/items/${id}`);
  const rate = (db, uid) => db.doc(`trainCommentRate/${uid}`);
  const trainComment = (uid, extra) => ({
    uid, text: 'Nice ride', displayName: 'A.', anonymous: false, photoURL: null, verified: false,
    createdAt: now(), expireAt: hoursFromNow(24), ...extra
  });
  function post(db, uid, id, extra) {
    const batch = db.batch();
    batch.set(item(db, id), trainComment(uid, extra));
    batch.set(rate(db, uid), { uid, lastAt: now() });
    return batch.commit();
  }
  it('anyone reads a comment and not the rate doc', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await item(ctx.firestore(), 'c0').set(trainComment('alice'));
    });
    await ok(item(anon(), 'c0').get());
    await no(rate(anon(), 'alice').get());
  });
  it('clients cannot create comments or write the rate doc', async () => {
    await no(post(as('bob'), 'bob', 'c2'));
    await no(post(as('admin'), 'admin', 'c3'));
    await no(post(as('ver'), 'ver', 'c4', { verified: true, displayName: 'Vera' }));
    await no(post(as('unverified'), 'unverified', 'c5'));
    await no(rate(as('bob'), 'bob').set({ uid: 'bob', lastAt: now() }));
    await no(rate(as('admin'), 'admin').set({ uid: 'admin', lastAt: now() }));
  });
  it('rejects a bad thread id and any edit', async () => {
    const bad = as('bob');
    const batch = bad.batch();
    batch.set(bad.doc('trainComments/nope/items/c20'), trainComment('bob'));
    batch.set(rate(bad, 'bob'), { uid: 'bob', lastAt: now() });
    await no(batch.commit());
    await env.withSecurityRulesDisabled(async (ctx) => {
      await item(ctx.firestore(), 'c21').set(trainComment('alice'));
    });
    await no(item(as('alice'), 'c21').update({ text: 'changed' }));
  });
  it('author or admin deletes, others do not', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await item(ctx.firestore(), 'c22').set(trainComment('alice'));
    });
    await no(item(as('bob'), 'c22').delete());
    await ok(item(as('admin'), 'c22').delete());
    await env.withSecurityRulesDisabled(async (ctx) => {
      await item(ctx.firestore(), 'c23').set(trainComment('alice'));
    });
    await ok(item(as('alice'), 'c23').delete());
  });
});

describe('press release comments', () => {
  const doc = (db, id = 'c2') => db.doc(`pressReleases/pr1/comments/${id}`);
  it('anyone reads', () => ok(doc(anon(), 'c1').get()));
  it('verified user posts a comment without an email', async () => {
    await ok(doc(as('bob')).set(comment('bob')));
    await no(doc(as('bob')).set(comment('alice')));
    await no(doc(as('bob')).set(comment('bob', { email: 'bob@example.com' })));
    await no(doc(as('bob')).set(comment('bob', { displayName: 'bob@example.com' })));
    await no(doc(as('bob')).set(comment('bob', { text: '' })));
    await no(doc(as('unverified')).set(comment('unverified')));
    await no(doc(as('banned')).set(comment('banned')));
    await no(doc(as('bob')).set(comment('bob', { createdAt: Timestamp.fromMillis(1000) })));
    await no(doc(as('bob')).set(comment('bob', { extra: 1 })));
  });
  it('only on a release with comments enabled', () => no(as('bob').doc('pressReleases/pr2/comments/c3').set(comment('bob'))));
  it('admin scrub may only drop the email and fix the name', async () => {
    await ok(doc(as('viewer'), 'c1').update({ email: FieldValue.delete(), displayName: 'A.' }));
    await no(doc(as('viewer'), 'c1').update({ text: 'edited' }));
    await no(doc(as('alice'), 'c1').update({ email: FieldValue.delete() }));
  });
  it('author or admin deletes', async () => {
    await no(doc(as('bob'), 'c1').delete());
    await ok(doc(as('alice'), 'c1').delete());
  });
});

describe('surveyResponses', () => {
  const add = (db, d) => db.collection('surveyResponses').add(d);
  const full = {
    recommend: 9, frequency: 'weekly', uses: ['map', 'mytrips', 'other'], usesOther: 'Railfanning',
    railroads: ['mbta', 'amtrak'], features: ['alerts', 'other'], featuresOther: 'Dark map',
    heardFrom: 'other', heardFromOther: 'A railfan meetup', favorite: 'The live map',
    stuck: 'Station audio on my phone', improve: 'Faster loading', email: 'rider@example.com'
  };
  it('signed-out visitor adds a response without a uid', async () => {
    await ok(add(anon(), survey()));
    await ok(add(anon(), survey(full)));
    await no(add(anon(), survey({ uid: 'alice' })));
  });
  it('signed-in user may add only their own uid', async () => {
    await ok(add(as('alice'), survey({ uid: 'alice' })));
    await ok(add(as('unverified'), survey({ uid: 'unverified' })));
    await no(add(as('alice'), survey({ uid: 'bob' })));
    await no(add(as('alice'), survey()));
  });
  it('rating is required and must be 1 to 5', async () => {
    const { rating, ...noRating } = survey();
    await no(add(anon(), noRating));
    await no(add(anon(), survey({ rating: 0 })));
    await no(add(anon(), survey({ rating: 6 })));
    await no(add(anon(), survey({ rating: 3.5 })));
    await no(add(anon(), survey({ rating: '4' })));
  });
  it('rejects bad choices, extra fields and oversize text', async () => {
    await no(add(anon(), survey({ recommend: 11 })));
    await no(add(anon(), survey({ frequency: 'hourly' })));
    await no(add(anon(), survey({ uses: ['map', 'hack'] })));
    await no(add(anon(), survey({ uses: [] })));
    await no(add(anon(), survey({ railroads: ['septa'] })));
    await no(add(anon(), survey({ features: ['alerts', 'alerts', 'alerts', 'alerts', 'alerts', 'alerts', 'alerts', 'alerts', 'alerts'] })));
    await no(add(anon(), survey({ improve: 'x'.repeat(1001) })));
    await ok(add(anon(), survey({ improve: 'x'.repeat(1000) })));
    await no(add(anon(), survey({ usesOther: 'x'.repeat(121) })));
    await no(add(anon(), survey({ featuresOther: '' })));
    await no(add(anon(), survey({ heardFrom: 'tv' })));
    await no(add(anon(), survey({ heardFrom: ['friend'] })));
    for (const h of ['friend', 'search', 'social', 'forum', 'other']) await ok(add(anon(), survey({ heardFrom: h })));
    await no(add(anon(), survey({ heardFromOther: 'x'.repeat(121) })));
    await ok(add(anon(), survey({ heardFromOther: 'x'.repeat(120) })));
    await no(add(anon(), survey({ favorite: 'x'.repeat(501) })));
    await ok(add(anon(), survey({ favorite: 'x'.repeat(500) })));
    await no(add(anon(), survey({ stuck: 'x'.repeat(501) })));
    await ok(add(anon(), survey({ stuck: 'x'.repeat(500) })));
    await no(add(anon(), survey({ stuck: '' })));
    await no(add(anon(), survey({ favorite: 5 })));
    await no(add(anon(), survey({ email: 'not-an-email' })));
    await no(add(anon(), survey({ email: 'a@b.c' + 'x'.repeat(260) })));
    await no(add(anon(), survey({ source: 'bot' })));
    await no(add(anon(), survey({ v: 2 })));
    await no(add(anon(), survey({ ip: '1.2.3.4' })));
    await no(add(anon(), survey({ createdAt: Timestamp.fromMillis(1000) })));
  });
  it('nobody but an admin reads, and nobody edits', async () => {
    await no(anon().doc('surveyResponses/s1').get());
    await no(as('alice').doc('surveyResponses/s1').get());
    await no(as('alice').collection('surveyResponses').get());
    await no(as('fakeViewer').doc('surveyResponses/s1').get());
    await ok(as('viewer').doc('surveyResponses/s1').get());
    await ok(as('admin').collection('surveyResponses').get());
    await no(anon().doc('surveyResponses/s1').update({ rating: 1 }));
    await no(as('admin').doc('surveyResponses/s1').update({ rating: 1 }));
    await no(anon().doc('surveyResponses/s1').set(survey()));
  });
  it('only an admin deletes (retention cleanup)', async () => {
    await no(anon().doc('surveyResponses/s1').delete());
    await no(as('alice').doc('surveyResponses/s1').delete());
    await no(as('noperms').doc('surveyResponses/s1').delete());
    await ok(as('admin').doc('surveyResponses/s1').delete());
  });
});


const yardPending = (uid, extra) => ({
  reportType: 'facility', agency: 'mbta', locomotives: ['1036'],
  reportedByUid: uid, reportedByLabel: 'A.', reportedByDisplayMode: 'first_initial',
  reportedByVerified: false, createdAt: now(), status: 'pending',
  facility: 'MBTA Rochester Maintenance Facility', reason: 'Inspection',
  ...extra
});

describe('yard reports', () => {
  it('allows any Amtrak or MBTA facility name, including ones added later', async () => {
    await ok(as('bob').doc('pendingYardReports/amtrak-yard').set(yardPending('bob', {
      agency: 'amtrak', facility: 'Southampton Street Yard', reason: 'Inspection'
    })));
    await ok(as('bob').doc('pendingYardReports/readville').set(yardPending('bob', {
      agency: 'mbta', facility: 'Readville Layover', reason: 'Layover'
    })));
    await ok(as('bob').doc('pendingYardReports/cross-agency').set(yardPending('bob', {
      agency: 'amtrak', facility: 'Boston Engine Terminal', reason: 'Inspection'
    })));
    await no(as('bob').doc('pendingYardReports/empty-facility').set(yardPending('bob', { facility: '' })));
    await no(as('bob').doc('pendingYardReports/long-facility').set(yardPending('bob', { facility: 'x'.repeat(81) })));
    await no(as('bob').doc('pendingYardReports/bad-agency').set(yardPending('bob', { agency: 'via', facility: 'Readville Layover' })));
  });
  it('lets a verified user submit a facility report to the pending queue', async () => {
    await ok(as('bob').doc('pendingYardReports/facility1').set(yardPending('bob')));
    await no(as('bob').doc('yardReports/facility1').set(yardPending('bob')));
    await no(anon().doc('pendingYardReports/facility2').get());
  });
  it('requires a reason and location for shopped reports', async () => {
    await no(as('bob').doc('pendingYardReports/shopped1').set(yardPending('bob', {
      reportType: 'shopped', location: 'Boston Engine Terminal', reason: ''
    })));
    await no(as('bob').doc('pendingYardReports/shopped2').set(yardPending('bob', {
      reportType: 'shopped', location: '', reason: 'Mechanical inspection'
    })));
    const validShopped = yardPending('bob', {
      reportType: 'shopped', reason: 'Mechanical inspection', location: 'Boston Engine Terminal'
    });
    delete validShopped.facility;
    await ok(as('bob').doc('pendingYardReports/shopped3').set(validShopped));
  });
  it('requires a complete special move with arrival after departure', async () => {
    const move = {
      reportType: 'special_move', agency: 'mbta', locomotives: ['1036'],
      reportedByUid: 'bob', reportedByLabel: 'B.', reportedByDisplayMode: 'first_initial',
      reportedByVerified: false, createdAt: now(), status: 'pending',
      fromLocation: 'Boston Engine Terminal', toLocation: 'South Station',
      departureAt: hoursFromNow(1), arrivalAt: hoursFromNow(2),
      equipment: '1036 and coach set', notes: ''
    };
    await ok(as('bob').doc('pendingYardReports/move1').set(move));
    await no(as('bob').doc('pendingYardReports/move2').set({ ...move, arrivalAt: hoursFromNow(0) }));
  });
  it('lets a signed-in user submit a Back In Service / Not There Anymore removal report for review', async () => {
    const removal = (uid, extra) => {
      const d = yardPending(uid, { reportType: 'removal', location: 'Boston Engine Terminal', reason: 'Back In Service', ...extra });
      delete d.facility;
      return d;
    };
    await ok(as('bob').doc('pendingYardReports/removal1').set(removal('bob')));
    await ok(as('bob').doc('pendingYardReports/removal2').set(removal('bob', { reason: 'Not There Anymore', agency: 'amtrak', location: 'Southampton Street Yard' })));
    await no(as('bob').doc('pendingYardReports/removal3').set(removal('bob', { reason: 'Gone' })));
    await no(as('bob').doc('pendingYardReports/removal4').set(removal('bob', { location: '' })));
    await no(as('bob').doc('pendingYardReports/removal5').set(removal('bob', { status: 'approved' })));
    await no(as('bob').doc('pendingYardReports/removal6').set(removal('alice')));
    await no(anon().doc('pendingYardReports/removal7').set(removal('bob')));
    await no(as('unverified').doc('pendingYardReports/removal8').set(removal('unverified')));
    await no(as('banned').doc('pendingYardReports/removal9').set(removal('banned')));
    await no(as('bob').doc('yardReports/removal10').set(removal('bob')));
    await ok(as('viewer').doc('pendingYardReports/removal1').get());
    await no(as('alice').doc('pendingYardReports/removal1').get());
  });
  it('lets admins soft-remove a unit from an approved yard report', async () => {
    const published = { ...yardPending('bob'), reportType: 'shopped', location: 'Boston Engine Terminal', approvedAt: now(), approvedByUid: 'viewer' };
    delete published.facility;
    await ok(as('viewer').doc('yardReports/soft1').set(published));
    const removed = { removedUnits: { 1036: { removedAt: now(), removedByUid: 'viewer', removedVia: 'admin' } } };
    await ok(as('viewer').doc('yardReports/soft1').update(removed));
    await no(as('bob').doc('yardReports/soft1').update(removed));
    await no(anon().doc('yardReports/soft1').update(removed));
  });
  it('allows admins to publish reports and makes approved reports public', async () => {
    const published = {
      ...yardPending('bob'),
      approvedAt: now(), approvedByUid: 'viewer'
    };
    await no(as('bob').doc('yardReports/public1').set(published));
    await ok(as('viewer').doc('yardReports/public1').set(published));
    await ok(anon().doc('yardReports/public1').get());
  });
});

describe('facilities', () => {
  const facilityDoc = { name: 'Readville Layover', agency: 'mbta', color: '#80276C', lat: 42.23, lng: -71.13 };
  it('is public to read and only a reports admin can write', async () => {
    await no(as('bob').doc('facilities/readville').set(facilityDoc));
    await no(as('noperms').doc('facilities/readville').set(facilityDoc));
    await ok(as('viewer').doc('facilities/readville').set(facilityDoc));
    await ok(anon().doc('facilities/readville').get());
    await no(as('bob').doc('facilities/readville').delete());
    await ok(as('viewer').doc('facilities/readville').delete());
  });
  it('rejects a bad color or coordinate', async () => {
    await no(as('viewer').doc('facilities/bad-color').set({ ...facilityDoc, color: 'purple' }));
    await no(as('viewer').doc('facilities/bad-lat').set({ ...facilityDoc, lat: 120 }));
  });
});

describe('rosterEditRequests open to any signed-in user', () => {
  const request = (extra = {}) => ({
    agency: 'mbta', unitId: '1030', action: 'update', name: 'Minuteman', type: 'F40PH-3C',
    iconUrl: '/assets/mbta-1030.png', notes: 'Paint name', reason: 'The printed name is wrong',
    current: { name: 'Old', type: 'F40PH' }, uid: 'bob', displayName: 'Bob', status: 'pending', createdAt: now(), ...extra
  });
  it('a regular signed-in user who is not an editor can create', async () => {
    await ok(as('bob').collection('rosterEditRequests').add(request()));
    await ok(as('bob').collection('rosterEditRequests').add(request({ action: 'add', iconRequest: true, iconUrl: null })));
  });
  it('a signed-in user without a verified email can create', async () => {
    await ok(as('unverified').collection('rosterEditRequests').add(request({ uid: 'unverified' })));
  });
  it('an admin can still create', async () => {
    await ok(as('viewer').collection('rosterEditRequests').add(request({ uid: 'viewer' })));
  });
  it('signed-out visitors cannot create', async () => {
    await no(anon().collection('rosterEditRequests').add(request()));
  });
  it('banned users cannot create, by uid or by email', async () => {
    await no(as('banned').collection('rosterEditRequests').add(request({ uid: 'banned' })));
    await no(as('bannedMail').collection('rosterEditRequests').add(request({ uid: 'bannedMail' })));
  });
  it('a uid that does not match the signed-in user is rejected', async () => {
    await no(as('bob').collection('rosterEditRequests').add(request({ uid: 'alice' })));
    await no(as('alice').collection('rosterEditRequests').add(request({ uid: 'bob' })));
  });
  it('keeps the existing field validation for regular users', async () => {
    await no(as('bob').collection('rosterEditRequests').add(request({ status: 'approved' })));
    await no(as('bob').collection('rosterEditRequests').add(request({ reason: '' })));
    await no(as('bob').collection('rosterEditRequests').add(request({ extraField: 1 })));
    await no(as('bob').collection('rosterEditRequests').add(request({ iconUrl: 'https://example.com/x.png' })));
    await no(as('bob').collection('rosterEditRequests').add(request({ createdAt: Timestamp.fromMillis(0) })));
  });
  it('regular users still cannot review requests or read other users\' requests', async () => {
    const ref = await as('bob').collection('rosterEditRequests').add(request());
    await no(as('bob').doc(ref.path).update({ status: 'approved' }));
    await no(as('alice').doc(ref.path).get());
    await ok(as('bob').doc(ref.path).get());
  });
});
