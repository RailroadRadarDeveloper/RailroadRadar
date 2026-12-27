# RailroadRadar Android app

This is the Android Trusted Web Activity (TWA) shell for RailroadRadar. It opens the existing production site at `https://railroadradar.com/map/`; it does not duplicate the website, Firebase logic, or train-data services.

## Current configuration

- Application ID: `com.railroadradar.app`
- Display name: `RailroadRadar`
- Launch URL: `https://railroadradar.com/map/`
- Android minimum: API 23
- Target: API 35
- TWA implementation: AndroidX Browser `LauncherActivity`

The website already serves `/manifest.json` and `/sw.js`. The manifest sets standalone display mode and includes 192px, 512px, and maskable icons.

## Build a debug APK

Requires JDK 17, Android SDK platform 35, and Gradle 8.9:

```sh
cd android
gradle assembleDebug
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

## Required before a Play Store release

1. Create and securely back up the production upload/release signing key. Never commit the keystore or passwords.
2. Build/sign the release AAB and record the signing certificate SHA-256 fingerprint.
3. Publish `/.well-known/assetlinks.json` on `railroadradar.com` with package name `com.railroadradar.app` and the exact SHA-256 fingerprint. Do not publish a placeholder fingerprint.
4. Verify Digital Asset Links and test the signed build on physical Android devices. Until verification succeeds, Chrome may show browser UI rather than a fully trusted TWA.
5. Complete Play Console app details, privacy/data-safety declarations, screenshots, content rating, and any account-specific testing requirements.

## Security and behavior

- The app is a thin website wrapper; all account, report, and trip data remain on the existing RailroadRadar services.
- No Firebase credentials, Cloudflare secrets, or signing keys belong in this project.
- The app requests no new Android runtime permissions.
- External domains are not configured as trusted origins.
- The app does not claim offline support beyond the website's existing service-worker behavior.

## Release note

The Android launcher currently uses the repository's existing `apple-touch-icon.png` artwork. Before submission, verify the icon on Android launchers and provide Play Store screenshots and a 512x512 store listing graphic.
