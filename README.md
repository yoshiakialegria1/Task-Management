# Task-Management
A web based app that can input your task


## Android app

The same app is packaged as an Android app with [Capacitor](https://capacitorjs.com). The Android app sends phone notifications at 9:00 AM the day before a task is due, on the due date, and the day after if it is still unfinished.

**Install on a phone:** open the [latest release](https://github.com/yoshiakialegria1/Task-Management/releases/tag/android-latest) on the phone, download `TaskFlow.apk` and open it. Every change merged to `main` rebuilds the APK automatically (see `.github/workflows/android.yml`).

**Build on your own PC (optional):** needs Node.js 24+ and Android Studio.

```bash
npm install
npm run sync
npm run open
```

The web files stay at the repository root (for GitHub Pages); `npm run sync` copies them into the Android project.
