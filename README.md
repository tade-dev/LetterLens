# LetterLens

Confusing letter? Get the short version.

[![LetterLens demo](docs/demo-thumbnail.png)](https://youtu.be/f6gWdoI31bw)

[Watch the demo on YouTube](https://youtu.be/f6gWdoI31bw)

LetterLens turns a UK official letter — council tax, HMRC, a bank, benefits, school, utilities — into a short card: what it is, what they want you to do, the amount, the deadline (or none found), and any scam warning signs. Every fact shows where in the letter it was read. It never invents a deadline, and it will never call a letter safe.

All inference goes through Firebase AI Logic, on-device first. Photos and unredacted personal details stay on the device. Built for #BuildHybridAI.

## Try it

### Web

Open [https://letterlens-ios.web.app](https://letterlens-ios.web.app) in desktop Chrome.

On-device reading uses Gemini Nano, Chrome's built-in model, through Firebase AI Logic. If the page says the on-device model is not ready yet, give Chrome a few minutes to download it, then reload. Paste the letter's text, or upload a `.txt` or `.pdf` file, and press **Read on this device**. The PDF's text is read in the browser with pdfjs-dist; a scan with no text layer cannot be read here, and there is no photo upload.

Nothing leaves your computer unless you choose a cloud read, and you see the exact redacted text first.

### iPhone

The app needs iOS 26. On-device reading uses Apple Foundation Models, through Firebase AI Logic, and needs a device that can run Apple Intelligence, with Apple Intelligence turned on. On a phone that cannot, or if the on-device read is unavailable or fails, the app can offer an optional cloud read — only after it shows the redacted text and you agree to send it.

Scan a letter with the camera, or import a photo or PDF. You can also share a photo or PDF from Mail, Files or Photos into LetterLens.

## What a card shows

- **What this is** — the kind of letter and the kind of sender
- **What they want you to do** — one or two plain sentences
- **Amount and deadline** — only when those words appear in the letter. A deadline is kept only when its quote is a date by which you must act. If none is found, the card says so. It never guesses one.
- **Watch out** — penalties or important conditions, in plain words
- **Scam signs** — if the letter has them, the card becomes a warning, with each sign quoted from the letter and how to check with the real organisation
- **Where it was read** — **Read on this iPhone** or **Read in the cloud** on iOS; **Read on this device** or **Read in the cloud** on the web

**Plan next steps** (iOS) goes further: numbered actions and a short script. That call is always in the cloud, so it is always behind the same redaction preview and consent, and the **Never upload** switch turns it off.

## Privacy

- On-device first. On iPhone, Apple's on-device model reads the letter. On the web, Gemini Nano reads it inside Chrome. No photo is ever sent to the cloud; only OCR or pasted text is used, and only redacted text can be sent after you agree.
- **Never upload** (iOS, off by default) forces on-device reading. Nothing is sent, and **Plan next steps** is turned off. If the on-device model is unavailable, the app says it cannot read privately on this iPhone and stops.
- With the switch off, a letter is still read on device first. Only when that is unavailable or fails does a sheet offer the cloud. The sheet shows the redacted text and how many details were removed. Nothing is uploaded until you tap Send.
- Redaction removes names, addresses, postcodes, account numbers, sort codes, reference numbers, National Insurance numbers, NHS numbers, phone numbers and email addresses. Dates and amounts stay, because the deadline quote needs them. Tokens such as `[NAME_1]` are filled back in on the device before the quote check.
- App Check is on for iOS and the web. Cloud reads stay off in the hosted web app if App Check cannot start; on-device reading in Chrome still works.
- Saved history on iPhone is the OCR text and the card, in a local SwiftData store.

## Scam spotting

LetterLens looks for warning signs such as a fee to release money, unofficial payment details, extreme urgency, requests for passwords or card details, and mismatched sender details. Each sign is quoted from the letter. The app tells you to stop and check with the real organisation. It will never tell you a letter is safe or genuine.

## How it's built

- **iOS** — SwiftUI, iOS 26. VisionKit document camera and on-device OCR. Apple Foundation Models through Firebase AI Logic, with permissive content-transformation guardrails (reading a letter is treated as a transformation). When a cloud read is allowed, the card session is a `HybridModel`: the system model is primary, and the Gemini model named by Remote Config `card_model` is secondary.
- **Web** — TypeScript and Vite. Gemini Nano in desktop Chrome, through Firebase AI Logic (`InferenceMode.ONLY_ON_DEVICE`). `pdfjs-dist` extracts text from an uploaded PDF in the browser. Hosted on Firebase Hosting.
- **Cloud model** — the Gemini Developer API, also through Firebase AI Logic. The model name comes from Firebase Remote Config (`card_model`, then `fallback_model` after a rate limit or an unavailable response).
- **Privacy** — Firebase App Check on both clients. Redaction, consent and the source badge are part of the product, not a setting buried in a policy page.

## Repository layout

```
LetterLens-iOS/          iOS app
LetterLens-iOSTests/     unit tests (Swift Testing)
LetterLensShare/         Share extension (copies a photo or PDF into the App Group; the app does the reading)
Shared/                  App Group inbox used by the app and the extension
web/app/                 Chrome web app (Vite + TypeScript)
web/nano-spike/          throwaway page used to work out Prompt API behaviour
docs/                    Devpost draft and the demo thumbnail
design/                  source artwork for the app icon
firebase/                Remote Config template
scripts/                 harness and Firebase config helpers
```

## Build and run

### iOS

You need Xcode 27, iOS 26.0 or later, and a `GoogleService-Info.plist`. The repository is public, so that file is gitignored and a fresh clone does not build until you add one. Every route, on-device reading included, goes through a `FirebaseAI` instance that needs a configured `FirebaseApp`. The Check GoogleService-Info.plist script phase fails with a message naming the path.

Swift Package Manager only. The Firebase Apple SDK is already linked from `https://github.com/firebase/firebase-ios-sdk` at version 12.13.0 up to the next major. Linked products: `FirebaseAILogic`, `FirebaseAppCheck`, `FirebaseRemoteConfig`. `12.13.0` itself has a `Package.swift` syntax error and does not include `AppAttestProviderFactory` (added in 12.14.0). The committed `Package.resolved` pins Firebase 12.19.3.

1. Create a Firebase project. Google Analytics can stay off. Register an iOS app with the bundle ID `com.tade.LetterLens-iOS`.
2. In the console open **AI Services → AI Logic**, click **Get started**, and choose the **Gemini Developer API**. The app builds and reads on device without this step, then fails every cloud call, so do it before the first cloud read. Leave the project on the no-cost Spark plan, with no Cloud Billing account.
3. Download `GoogleService-Info.plist` for that iOS app and put it in `LetterLens-iOS/` (next to `LetterLens_iOSApp.swift`). Do not commit the plist.
4. Open `LetterLens-iOS.xcodeproj` and run the **LetterLens-iOS** scheme.

`LetterLens-iOS` is a synchronized folder, so the plist joins the app target on its own once it is present.

On a device, Firebase AI Logic is Apple Foundation Models (`FirebaseAI.SystemLanguageModel`). In the cloud it is the Gemini Developer API, `FirebaseAI.firebaseAI(backend: .googleAI())`. Simulator builds treat the system model as unavailable, so they do not wait on a 60-second on-device timeout; use a physical iPhone that supports Apple Intelligence to try the on-device path.

#### App Check

Debug builds use `AppCheckDebugProviderFactory`. Release builds use `AppAttestProviderFactory` when App Attest is supported, and `DeviceCheckProvider` otherwise. Token auto-refresh is turned on after Firebase is configured.

The debug token is not in the repo. Run a Debug build, find `[AppCheckCore][I-GAC004001] App Check debug token: '…'` in the Xcode console, register that token in the Firebase console, and pin it locally as the `FIRAAppCheckDebugToken` environment variable on an unshared scheme under `LetterLens-iOS.xcodeproj/xcuserdata/` (gitignored). Do not commit the token, and do not commit a shared scheme that contains it.

#### Remote Config

Bundled defaults live in `LetterLens-iOS/RemoteConfigDefaults.plist`. The keys match `firebase/remoteconfig.template.json`: `card_prompt`, `plan_prompt`, `card_schema_version` (2), `card_model` and `plan_model` (both `gemini-3.8-flash`), and `fallback_model` (`gemini-3.5-flash-lite`). `AppConfig` loads those defaults and calls `fetchAndActivate()` on launch when Firebase is configured. A letter gets at most three cloud attempts; a transient 429, 500, 502, 503 or 504 moves later attempts onto `fallback_model` when that name is set. 400, 401 and 403 stop immediately.

A published `card_schema_version` this build cannot decode is refused: the bundled prompts stay. Skipping a live deploy is fine; the app still runs with the bundled defaults.

To publish the template from the repo root (`firebase.json` points at `firebase/remoteconfig.template.json`):

```bash
firebase login
firebase use <project-id>
firebase deploy --only remoteconfig
firebase remoteconfig:get
```

`firebase login` opens a browser so you sign in yourself. Pass your own project id to `firebase use`; that command rewrites `.firebaserc`, so leave the committed file as it is. Publishing replaces the whole template.

#### Share extension and app icon

`LetterLensShare` does not read anything. It has no Firebase, no model and no OCR: it copies the bytes into the App Group container (`group.com.tade.LetterLens-iOS`) and finishes. The app drains that inbox and runs the same pipeline a camera scan runs.

The light, dark and tinted 1024 app icons are built from `design/app-icon-1024.png`:

```bash
swift scripts/make-app-icon.swift design/app-icon-1024.png LetterLens-iOS/Assets.xcassets/AppIcon.appiconset
```

To point a local build at another Firebase project's plist without committing it, use `scripts/use-firebase-config.sh`. It refuses a plist whose `BUNDLE_ID` is not `com.tade.LetterLens-iOS`, and keeps the original outside the repo.

### Web

Details, including the `.env.local` keys, are in [web/app/README.md](web/app/README.md). The page itself runs in the browser; the toolchain needs Node.js 22 or later. From `web/app`:

```bash
cp .env.example .env.local
npm install
npm test
npm run dev
```

Fill in `.env.local` from the Firebase console. Do not commit that file, an App Check debug token, or an API key. Open [http://127.0.0.1:5173](http://127.0.0.1:5173) in Google Chrome (`127.0.0.1` or `localhost`).

```bash
npm run build
```

typechecks and writes `dist/`. To publish to Firebase Hosting (`https://letterlens-ios.web.app` on this project):

```bash
cd web/app && npm install && npm run build
cd ../.. && firebase deploy --only hosting
```

`firebase deploy --only hosting --dry-run` checks the config without shipping anything. The App Check debug token is read only under `import.meta.env.DEV`, so a production build drops that branch. A hosted build needs `VITE_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY`. Without one, App Check does not start, the page says so, and cloud reads stay off — on-device reading in Chrome still works.

The web app's bundled cloud model defaults are `gemini-3.5-flash-lite` for both `card_model` and `fallback_model`. If Remote Config is fetched, those names are replaced by the live template.

## Tests

Unit tests for the redactor, quote check, date parser, card validator and related guards live in `LetterLens-iOSTests` and use Swift Testing. They use short synthetic strings, not real letters. Pick an iOS 26 simulator you have installed:

```bash
xcodebuild test -scheme LetterLens-iOS -destination 'platform=iOS Simulator,name=iPhone 16,OS=26.0' -only-testing:LetterLens-iOSTests
```

Change the simulator name to one listed by `xcrun simctl list devices available`.

Web tests:

```bash
cd web/app && npm test
```

Debug iOS builds can also run a 15-letter harness with the launch argument `-LLHarness`. The test-kit letters and the answer key are not in this repository. Point `scripts/run-harness.sh` at a local copy:

```bash
scripts/run-harness.sh /absolute/path/to/letters /absolute/path/to/run
scripts/run-harness.sh /absolute/path/to/letters /absolute/path/to/run --txt
scripts/run-harness.sh /absolute/path/to/letters /absolute/path/to/run --consent
scripts/run-harness.sh /absolute/path/to/letters /absolute/path/to/run --never-upload
```

`--txt` reads the `.txt` files and skips OCR. `--consent` allows the redacted cloud path if on-device reading fails. `--never-upload` forces on-device. See the script for the environment variables (`LL_SIM_UDID`, `LL_LETTER_GAP_SECONDS`, `LL_APPCHECK_DEBUG_TOKEN`). Score against a local answer key from the test-kit directory, not from this repo:

```bash
python score.py --outputs /absolute/path/to/run --answers /absolute/path/to/answer_key.json --ocr /absolute/path/to/run
```

## Disclaimer

LetterLens explains letters. It isn't legal or financial advice.

## Licence

MIT License. See [LICENSE](LICENSE).
