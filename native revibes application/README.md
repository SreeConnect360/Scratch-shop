# ReeVibes for Android

The shop as a native Flutter app. It uses the same server, database, accounts, payments and orders as [reevibes.com](https://reevibes.com). How the parts fit together is in [ARCHITECTURE.md](ARCHITECTURE.md); what is done and tested is in [PROGRESS.md](PROGRESS.md).

## Run it

Needs Flutter 3.38, JDK 21 and the Android SDK (platform 36).

```powershell
flutter pub get
```

```powershell
flutter run
```

It talks to the live shop. To use another server, copy `.env.example` to `.env`, change it and add `--dart-define-from-file=.env`. Only public values belong there: everything in an app can be read by whoever installs it.

## Test it

```powershell
flutter analyze
```

```powershell
flutter test
```

With an emulator or a phone connected (reads the live shop as a guest, orders nothing):

```powershell
flutter test integration_test
```

`test/website_parity_test.dart` compares prices, quick offers, search, sizes, groups, coupons and addresses with answers produced by the website's own code. After changing those rules on the website, make new answers from `frontend/`:

```bash
N="../native revibes application"
npx esbuild "$N/tool/website_answers.test.ts" --bundle --platform=node --alias:@=./src --define:import.meta.env={} --outfile="$N/build/answers.cjs"
ANSWERS="$N/test/fixtures/website_answers.json" node --test "$N/build/answers.cjs"
```

To try checkout, the wallet, refunds and tracking without a real account, start the demo. It shows the live catalogue; the customer, orders and payments exist only in memory. The Play Store screenshots are made with it.

```powershell
flutter run -t tool/demo_app.dart
```

## Build it

Release builds need the upload key: `android/key.properties` and `android/keystore/upload-key.jks`. Both are on this computer only and never in git. **Losing that key means no more updates for this app**, so keep a copy somewhere safe.

```powershell
flutter build apk --release
```

```powershell
flutter build appbundle --release
```

Raise `version` in `pubspec.yaml` before every upload to Google Play.

Everything for the Play Store page, and how to run the closed test, is in [play-store/GUIDE.md](play-store/GUIDE.md).

## Same app as before

The app keeps the name `com.reevibes.app` and the key of the current app, because Google sign-in, notifications and shop links are registered for them. Installing it therefore **replaces** the current app as an update; customers sign in once more. The project in `../mobile` is untouched.

## Set up outside this folder

Already in place for the current app and used as they are:

| Where | What |
| --- | --- |
| Google Cloud | Android sign-in client for `com.reevibes.app` with the upload key's SHA-1; the server's web client |
| Firebase | Android app `com.reevibes.app` |
| Website | `/.well-known/assetlinks.json` with the key's SHA-256, for shop links |
| Server | Razorpay, Firebase and Google keys, as environment variables |

Google sign-in works only in copies signed with a key that Firebase knows: this computer's test key, the upload key and Google Play's own key are three different ones.

Google Play signs apps with a key of its own. After the first upload, add **Play's** SHA-1 to Google Cloud and Firebase and its SHA-256 to `assetlinks.json`, or Google sign-in and shop links stop working in the version from the Play Store.
