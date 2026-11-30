# Amtrak P42 Firestore icon migration

This migration updates existing `equipmentRoster` documents to use
`/assets/amtrak-p42-front.jpg` for regular Amtrak P42DC units.

## Safety scope

- Only `railroad: "Amtrak"`, `type: "locomotive"`, numeric unit IDs 1–207.
- Skips known special/heritage P42 units: 42, 46, 100, 108, 130, 145, 164, 174, and 203.
- Skips any record with a non-empty `paint` value.
- If a model hint exists, it must contain `P42`.
- Only changes records whose current `iconUrl` is blank, `/assets/amtrak.png`, or the old Postimg URL.
- Does not modify `specialUnits`, ACS-64s, ALC-42s, or other railroad records.
- Dry-run is the default; no writes occur without `--apply`.

The script uses the current unified roster collection and field names from
`admin.html`: `railroad`, `type`, `id`, `paint`, `iconUrl`, and `active`.

## Run

From the repository root, use a trusted Firebase service account with write
access to the project's Firestore database:

```bash
npm install --no-save firebase-admin
export GOOGLE_APPLICATION_CREDENTIALS="/secure/path/service-account.json"
node scripts/migrate-amtrak-p42-firestore-icons.js
```

Inspect the dry-run list. If it contains only the intended regular P42 units,
run:

```bash
node scripts/migrate-amtrak-p42-firestore-icons.js --apply
```

The service-account file must remain outside the repository and must never be
committed. The script prints each matching document before writing and commits
in batches of at most 400 writes.

This migration is separate from deploying the website asset. The new image
must be present in the deployed site for the updated Firestore path to render.
