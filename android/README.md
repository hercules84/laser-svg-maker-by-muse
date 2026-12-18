# Android app (Trusted Web Activity)

A small Android app that opens https://laser.doctorsaleem.com full screen in Chrome (no browser bar).
It holds no copy of the web app, so every change pushed to `main` shows in the phone app at once.

- Package: `com.doctorsaleem.laser`
- Built by `.github/workflows/android.yml` when anything in `android/` changes (or by hand from the Actions tab).
  The workflow builds an **unsigned** APK and puts it, with `apksigner.jar`, on the `android-build` branch.
- The APK is then signed with the app's own key (kept outside this repository) and checked with
  `java -jar apksigner.jar verify --print-certs`.
- The key's SHA-256 is in `public/.well-known/assetlinks.json`. That file is what lets Android open the site
  full screen. If the key ever changes, change that file too.
- To release a new version: raise `versionCode` (and `versionName`) in `app/build.gradle`.
- "Send to laser" (Web Serial over USB) does not work on Android phones; downloads do.
