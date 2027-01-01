# Put ReeVibes on Google Play

This puts the complete app on Google Play, open to everyone. It is not a beta: customers see a normal app page with an **Install** button. Upload the file `builds/reevibes-2.3.0.aab`.

## Which way is yours?

Look in Play Console under **Account details**: account type, and when it was made.

| Your account | Way to the public app | Time, about |
| --- | --- | --- |
| **Organisation** | Steps 1 to 5, **skip step 6**, step 7, then the short way in step 8 | A few days for Google's check |
| **Personal, made before 13 November 2023** | The same as an organisation | A few days |
| **Personal, changed to organisation** | Do [the change](#change-the-account-to-an-organisation) first, then as an organisation. Google does not say whether the test of step 6 is still asked for; the Dashboard shows it | The D-U-N-S number takes up to 30 days, the rest some days |
| **Personal, made later** | All steps. Google keeps "Production" locked until 12 testers have used the app for 14 days in a row. Nobody can skip this, and paying does not help | 3 to 4 weeks |
| **No account yet** | Google asks businesses to choose **Organisation**. It needs a D-U-N-S number: free, from Dun & Bradstreet, up to 30 days. If you have none, a personal account with your 15 testers is usually as fast | 3 to 5 weeks |

**ReeVibes has to be published from an organisation account.** Google rejected it on 1 January 2027: the app was declared with a digital wallet, and [financial services need an organisation account](https://support.google.com/googleplay/android-developer/answer/10788890). Changing only the answer in App content would leave out the wallet that customers can add money to, so the account has to change.

The test in step 6 is only Google's gate. It uses the same finished app, and only your testers can see it during those 14 days. Afterwards you release that version to everybody.

## Change the account to an organisation

Google can [change a personal account in place](https://support.google.com/googleplay/android-developer/answer/16260648). The app, its name and its page stay where they are. It cannot be changed back.

1. **D-U-N-S number.** Ask for it at <https://www.dnb.com/en-in/> in the exact legal name and address of the business. It is free and takes up to 30 days. Do not pay anybody for it. First look whether the business already has one.
2. Play Console → **Home**: solve every warning about your identity. The change is not offered before that.
3. **Account details → About you** (only the owner of the account sees it): enter `https://reevibes.com` as the website of the organisation → **Send verification request**. Use the Google account that owns the website in Search Console.
4. When the website is confirmed: **Change account type → Create payments profile**, type organisation, with the D-U-N-S number, the same legal name and address, and a phone number. Confirm the codes Google sends.
5. Upload the papers Google asks for, for example the GST or Udyam certificate.
6. **About you → Link your payments profile → Confirm → Save**.
7. **Wait 72 hours.** Google asks for this, or the app can be rejected again for the same reason.
8. Upload the new version and send it for review (step 8). Leave the wallet declared as it is.

Only if the change is not offered: make a new organisation account (US$25) and [move the app](https://support.google.com/googleplay/android-developer/answer/6230247). The testers then have to join again.

## 1. Before you upload

1. The backend and the website must be live. They are, since 31 December 2026.
2. **Copy the signing key to a safe place outside this computer**: the files `android/key.properties` and `android/keystore/upload-key.jks`. They are not in git. Every update must be signed with this key.
3. Make one account in the shop for Google's reviewers, with an email address and password you use nowhere else. Put a few hundred rupees in its wallet, so they can try an order. You enter it in step 3.

## 2. Create the app

1. Open <https://play.google.com/console>. A new account needs a one-time fee and an identity check, which can take some days.
2. Choose **Create app**. Name `ReeVibes: Fashion Shopping`, language `English (India)`, type **App**, price **Free**. Accept the two declarations.

If this app is already in your Play Console, do not create a second one. Open it and upload the new file there: it has the same name inside (`com.reevibes.app`) and a higher number (25).

## 3. App content

Open **Policy and programs → App content** and answer every item.

| Item | Answer |
| --- | --- |
| Privacy policy | `https://reevibes.com/privacy` |
| App access | "All or some functionality is restricted". Add the reviewers' account from step 1. Write: "Sign in with this email and password. Orders can be paid from the ReeVibes wallet, which already holds money." |
| Ads | No, the app has no ads |
| Content rating | Category "All other app types". Answer **No** to violence, sexuality, drugs and gambling. Users can write reviews: **Yes**, users interact. Location shared with other users: **No**. Digital purchases: **No**, it sells real clothes |
| Target audience | 18 and over |
| Data safety | See step 4 |
| Advertising ID | No |
| Government app | No |
| Financial features | See the note below |
| Health | None |
| News app | No |

**Financial features.** Choose **Mobile payments and digital wallets**: customers add money to the ReeVibes wallet and pay with it. This answer needs an **organisation account**. With a personal account Google rejects the app. If Google asks for more, explain: "Store credit that can be used only for orders at ReeVibes. It cannot be sent to others."

## 4. Data safety

- Does the app collect or share data? **Yes**
- Is all data encrypted in transit? **Yes**
- How are accounts created? **Username and password**, and **OAuth** (Google)
- Link to delete an account: `https://reevibes.com/privacy#delete-account`

Choose these types. For each: collected **Yes**, shared **No** (couriers, Razorpay and our servers work for you), processed only for a moment **No** unless the table says so.

| Type | Needed or optional | Purpose |
| --- | --- | --- |
| Name | Needed | App functionality, account management |
| Email address | Needed | App functionality, account management |
| Phone number | Needed | App functionality, account management |
| Address | Needed | App functionality |
| User IDs | Needed | App functionality, account management |
| Other personal info (birthday, gender) | Optional | Account management |
| Purchase history | Needed | App functionality |
| Approximate and precise location | Optional, processed only for a moment | App functionality ("Use my location") |
| Photos | Optional | App functionality (reviews and returns) |
| Other in-app messages | Optional | App functionality (shopping assistant) |
| Other user-generated content (reviews) | Optional | App functionality |
| Device or other IDs | Optional | App functionality (notifications) |

Do not choose "User payment info": Razorpay collects card and UPI details, the app never sees them.

## 5. Store listing

Open **Grow users → Store presence → Main store listing**. Every text and picture is in [LISTING.md](LISTING.md).

Put the film on YouTube first, see [YOUTUBE.md](YOUTUBE.md), and paste its address under **Video**. You can also add it later.

Turn on phone notifications before you publish, see [NOTIFICATIONS.md](NOTIFICATIONS.md). Without that step phones get none.

## 6. Closed test with your 15 testers (new personal accounts only)

1. Collect the **Google account** address of each tester: the one signed in to Play Store on their phone.
2. Open **Test and release → Testing → Closed testing** → **Create track** (or use Alpha) → **Create email list**. Add all 15 addresses and save.
3. **Countries**: add India.
4. **Create new release**. Accept **Play App Signing**. Upload `reevibes-2.3.0.aab`. Copy the release notes from LISTING.md. **Save → Review release → Start rollout to closed testing**.
5. Google checks the test version first. This can take from a few hours to several days.
6. Send the **web link** from the "Testers" tab to all testers. Each one must
   1. open the link with the same Google account,
   2. press **Become a tester**,
   3. install ReeVibes from the Play Store link on that page.
7. All must **stay testers for 14 days in a row**. If someone leaves, their days start again. With 15 testers you can lose 3.
8. Ask them to open the app every few days and to try real things. Google looks at whether testers really used the app.

Message for your testers:

> Please help me test the ReeVibes app for 14 days.
> 1. Open this link with the Google account of your phone and press "Become a tester": LINK
> 2. Install the app from the Play Store link on that page.
> 3. Keep it installed for 14 days and open it every 2 or 3 days. Please do not leave the test.
> 4. Try: search and filters, wishlist, bag, sign-in, an address with "Use my location", a small order, cancelling it.
> 5. Send me what is unclear or does not work, with a screenshot.

What to try, day by day:

| Days | Try |
| --- | --- |
| 1 to 3 | Sign in with Google and with email, search, filters, wishlist |
| 4 to 7 | Addresses, arrival day, size advisor, dark theme, notifications |
| 8 to 11 | One small order each way: online and from the wallet. Cancel one and watch the refund |
| 12 to 14 | Update to a second version with your fixes, look again at what was reported |

Write the feedback down with its date. You need it in step 8. Upload at least one new version during the test.

## 7. Google sign-in: register both keys

"Google sign-in is not available right now", right after choosing an account, means that Google does not know the key this copy of the app is signed with. There are two keys, and both are needed:

| Copy of the app | Key |
| --- | --- |
| The `.apk` file installed by hand | Upload key, SHA-1 `19:36:B7:0B:C7:2E:2D:DF:EC:EF:D7:44:FA:08:F5:AA:64:E7:E6:13` |
| From Google Play, also in tests | Google's own key: Play Console → **Test and release → App integrity → App signing** → "App signing key certificate" → copy **SHA-1** and **SHA-256** |

1. Open <https://console.firebase.google.com> → project **sreevibes** → gear → **Project settings → Your apps → com.reevibes.app**.
2. **Add fingerprint** → paste the SHA-1 of the upload key → **Save**. Do it again for Google's SHA-1 and SHA-256.
3. Wait five minutes, close the app completely and try again. No new version is needed.
4. Google Cloud → project sreevibes → **Google Auth Platform → Audience**: the state must be **In production**. In "Testing" only listed people can sign in.
5. Open `frontend/public/.well-known/assetlinks.json`, add Google's SHA-256 as a second entry in the list, and publish the website. Shop links then open in the app.

## 8. Go public

**Only after a closed test:** when the 14 days are over, the button **Apply for production** appears on the Dashboard. Answer the three parts from your own notes. Google asks:

- how easy it was to find testers, what they used and what they said
- who the app is for and what it gives them: "Women and men in India who buy clothes online. They find their size, pay the way they like and follow the order."
- what you changed after the test and why the app is ready

Google usually answers within 7 days. Everybody else starts here:

1. **Test and release → Production → Countries / regions → Add countries** → India (and others if you deliver there).
2. **Create new release**. After a closed test choose **Add from library** and the tested version. Otherwise upload `reevibes-2.3.0.aab` and accept **Play App Signing**.
3. Copy the release notes from LISTING.md → **Next**. Red messages must be solved. Yellow ones are advice.
4. **Save → Publishing overview → Send for review**.
5. Google checks the app. A new account often waits up to 7 days, sometimes longer. You get an email.
6. When the state is **Available on Google Play**, your page is public: `https://play.google.com/store/apps/details?id=com.reevibes.app`. It can take some hours until the search finds it.

### On the day it is public

1. Install it from Google Play on your own phone. Sign in with Google (step 7 must be done) and place one small order.
2. Put the Play link into the YouTube description, and share it on WhatsApp and Instagram.
3. Ask real customers for an honest rating. Never pay for ratings or give presents for them: Google removes apps for that.
4. Play Console → **Quality → Android vitals** and **Ratings and reviews**: look once a day in the first weeks, and answer every review.

## 9. Later versions

1. Raise `version` in `pubspec.yaml`, for example `2.3.1+26`. The number after `+` must always go up.
2. Run `flutter build appbundle --release`.
3. Upload it to the test first, then **Promote release → Production**.

Changes in the admin, products and prices need no new version.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "You need to use a different package name" | The app already exists in another developer account. Use that account |
| "Signed with the wrong key" | The bundle was not signed with the upload key. Check that `android/key.properties` is there and build again |
| "Version code has already been used" | Raise the number after `+` in `pubspec.yaml` |
| Google sign-in closes, or "is not available right now" | Do step 7 |
| "Violation of Play Console Requirements" | Do [the change to an organisation](#change-the-account-to-an-organisation) |
| "Production" is locked | Your account is personal and new. Do step 6, then step 8 |
| The app was rejected | Read the email: it names the rule and the screen. Correct it, raise the number after `+`, upload again. A rejection is normal and not a ban |
| No notifications on phones | See [NOTIFICATIONS.md](NOTIFICATIONS.md) |
| Testers see "App not available" | They opened the link with another Google account, or the check of step 6.5 is not finished |
