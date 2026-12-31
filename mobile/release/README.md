# ReeVibes app: release folder

| File | Use |
| --- | --- |
| `reevibes-1.1.2.apk` | Install directly on a phone to test |
| `reevibes-1.1.2.aab` | Upload to Google Play |
| `store-listing/` | Icon, feature graphic and texts for the Play page |

The app files are not in git. Build them again with `flutter build apk --release` and
`flutter build appbundle --release` in `mobile/`.

**Back up the upload key.** Copy `mobile/android/keystore/upload-key.jks` and `mobile/android/key.properties`
to a safe place outside this computer. They are not in git. Every update must be signed with this key.

## 1. Publish in this order

1. Database change `backend/db/migrations/20261227200000_reviews_tracking_app.sql`
2. Backend (Render)
3. Website (Netlify). The app shows the website, so it needs this version for Google sign-in and payments.
4. App

## 2. Google sign-in inside the app

Everything uses one Google project: **sreevibes**, number **855678728689**.

1. Open <https://console.firebase.google.com> → **sreevibes** → **Project settings → General → Your apps → com.reevibes.app**.
2. **Add fingerprint** and paste the SHA-1 of the upload key:
   `19:36:B7:0B:C7:2E:2D:DF:EC:EF:D7:44:FA:08:F5:AA:64:E7:E6:13`
3. After the first upload to Play, add a **second** fingerprint: the SHA-1 from
   **Play Console → Test and release → App integrity → App signing key certificate**. Google signs the
   Play version with its own key, so sign-in from Play fails without it.
4. In Google Cloud, the **OAuth consent screen** of the same project must be *In production*, not *Testing*.

`72:B0:9B:…` is only this computer's test key. Keep it for test builds; the real app does not use it.
There is nothing to paste into the code. A new fingerprint can take a few minutes to work.

## 3. Notifications on phones

1. Open <https://console.firebase.google.com>, project **sreevibes**.
2. **Project settings → Service accounts → Generate new private key**. A JSON file downloads. Keep it private.
   If Google blocks new keys, a key from the older project reevibes-app works too, once sreevibes allows it:
   see `native revibes application/play-store/NOTIFICATIONS.md`.
3. In Render, open the backend → **Environment** → set `FIREBASE_SERVICE_ACCOUNT` to the whole file.
4. Save. Render restarts by itself.

The Web Push key pair in Firebase is not needed: the website already has its own.

## 4. Links that open the app

Shop links open in the app once the website serves `/.well-known/assetlinks.json`. It already holds the upload key.
Add the SHA-256 of the Play app signing key (same page as in 2.3) as a second line in
`frontend/public/.well-known/assetlinks.json` and publish the website again.

## 5. Google Play

1. Create a developer account at <https://play.google.com/console> (one-time fee, identity check).
2. **Create app** → ReeVibes, English (India), App, Free.
3. **Test and release → Testing → Internal testing** → create a release → accept *Play App Signing* → upload the `.aab`.
4. Install it from the test link and try sign-in, an order, a notification and a review with a photo.
5. Fill in **App content**:
   - Privacy policy: `https://reevibes.com/privacy`
   - App access: some parts need an account. Give Google a test account made for this.
   - Ads: no
   - Content rating: shopping app, answer the questions
   - Target audience: 18 and over
   - Data safety: use the table below
   - Account deletion: `https://reevibes.com/account?tab=profile`, also possible inside the app
6. **Store listing**: texts and pictures from `store-listing/`, plus 2 to 8 phone screenshots.
7. A new *personal* developer account must first run a closed test with at least 12 testers for 14 days.
   A business account does not.
8. **Production** → create a release → choose India → send for review.

### Data safety answers

| Data | Collected | Shared | Why |
| --- | --- | --- | --- |
| Name, email, phone, address, user ID | Yes | No (couriers and Razorpay act for you) | Account, delivery |
| Gender, date of birth | Yes, optional | No | Account |
| Purchase history | Yes | No | Orders, returns |
| Photos | Yes, optional | No | Reviews, returns |
| Approximate and precise location | Yes, optional, not stored | No | Fill in the address |
| Device or other IDs (notification address) | Yes, optional | No | Notifications |
| Card, UPI or bank details | No. Razorpay collects them | No | |

Data is encrypted in transit: yes. Customers can ask for deletion: yes.

## 6. Permissions

| Permission | When it is asked |
| --- | --- |
| Notifications | Once, when the shop first opens |
| Location | When the customer taps "Use my location" in an address |
| Camera and photos | Never. Android's own camera and photo picker are used |

## 7. The next version

Raise `version` in `mobile/pubspec.yaml` (for example `1.1.3+11`; the number after `+` must always go up), build again
and upload. Website and admin changes need no new app version.
