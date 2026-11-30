#!/usr/bin/env node
'use strict';

// One-time, deliberately narrow migration for regular Amtrak P42DC equipment.
// Dry-run by default. Pass --apply to write changes.
// Authentication: GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
// Install if needed: npm install --no-save firebase-admin

const admin = require('firebase-admin');

const COLLECTION = 'equipmentRoster';
const NEW_ICON = '/assets/amtrak-p42-front.jpg';
const OLD_ICONS = new Set([
  '',
  '/assets/amtrak.png',
  'https://i.postimg.cc/bNQW3bnQ/My-Trips.png'
]);
const SPECIAL_P42_IDS = new Set([
  '42', '46', '100', '108', '130', '145', '160', '164', '174', '203'
]);
const APPLY = process.argv.includes('--apply');

function normalized(value) {
  return String(value == null ? '' : value).trim().toLowerCase();
}

function isRegularP42(doc) {
  const d = doc.data() || {};
  const railroad = normalized(d.railroad);
  const type = normalized(d.type);
  const id = String(d.id == null ? '' : d.id).trim();

  if (railroad !== 'amtrak' || type !== 'locomotive') return false;
  if (!/^\\d+$/.test(id)) return false;

  const number = Number(id);
  if (!Number.isInteger(number) || number < 1 || number > 207) return false;
  if (SPECIAL_P42_IDS.has(id)) return false;
  if (d.active === false) return false;

  // Any paint designation means this record may represent a special scheme.
  if (String(d.paint || '').trim()) return false;

  // If the record carries a model/type hint, require it to identify a P42.
  const modelHint = [d.model, d.locoType, d.equipmentSubtype]
    .filter(Boolean).join(' ');
  if (modelHint && !/p42/i.test(modelHint)) return false;

  // Never overwrite a deliberately selected custom icon.
  const currentIcon = String(d.iconUrl || '').trim();
  if (!OLD_ICONS.has(currentIcon)) return false;

  return true;
}

async function main() {
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      ...(process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID
        ? { projectId: process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID }
        : {})
    });
  }

  const db = admin.firestore();
  const snapshot = await db.collection(COLLECTION).get();
  const targets = snapshot.docs.filter(isRegularP42);

  console.log((APPLY ? 'APPLY MODE' : 'DRY RUN') +
    ': ' + targets.length + ' regular Amtrak P42 record(s) matched.');

  targets.forEach(doc => {
    const d = doc.data() || {};
    console.log('  ' + doc.id + ' | Amtrak ' + d.id +
      ' | ' + (d.iconUrl || '(no icon)') + ' -> ' + NEW_ICON);
  });

  if (!APPLY) {
    console.log('No records changed. Review the list, then rerun with --apply.');
    return;
  }

  let batch = db.batch();
  let pending = 0;
  let updated = 0;

  for (const doc of targets) {
    batch.update(doc.ref, {
      iconUrl: NEW_ICON,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    pending++;
    updated++;

    if (pending === 400) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }

  if (pending) await batch.commit();
  console.log('Migration complete: ' + updated + ' record(s) updated.');
}

main().catch(error => {
  console.error('P42 icon migration failed:', error);
  process.exitCode = 1;
});
