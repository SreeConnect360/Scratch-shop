# Put ReeVibes on Google Play

Do the steps in this order. Upload the file `builds/reevibes-2.1.0.aab`.

Google asks new **personal** developer accounts to run a closed test with at least 12 testers for 14 days in a row before the app can go public. Your 15 testers cover that. A company (organisation) account does not need it.

## 1. Before you upload

1. Publish the backend and the website first. The app uses both.
2. **Copy the signing key to a safe place outside this computer**: the files `android/key.properties` and `android/keystore/upload-key.jks`. They are not in git. Every update must be signed with this key.
3. Make one account in the shop for Google's reviewers, with an email address and password you use nowhere else. Put a few hundred rupees in its wallet, so they can try an order. You enter it in step 3.

## 2. Create the app

1. Open <https://play.google.com/console>. A new account needs a one-time fee and an identity check, which can take some days.
2. Choose **Create app**. Name `ReeVibes: Fashion Shopping`, language `English (India)`, type **App**, price **Free**. Accept the two declarations.

If this app is already in your Play Console, do not create a second one. Open it and upload the new file there: it has the same name inside (`com.reevibes.app`) and a higher number (21).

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

**Financial features.** Google does not say whether a shop's own wallet counts. Your wallet takes money and pays for orders, so the careful answer is **Mobile payments and digital wallets**. If Google asks for more, explain: "Store credit that can be used only for orders at ReeVibes. It cannot be sent to others." If you are not sure, ask Play Console support before you submit.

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

## 6. Closed test with your 15 testers

1. Collect the **Google account** address of each tester: the one signed in to Play Store on their phone.
2. Open **Test and release → Testing → Closed testing** → **Create track** (or use Alpha) → **Create email list**. Add all 15 addresses and save.
3. **Countries**: add India.
4. **Create new release**. Accept **Play App Signing**. Upload `reevibes-2.1.0.aab`. Copy the release notes from LISTING.md. **Save → Review release → Start rollout to closed testing**.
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

## 7. Right after the first upload

Google signs the Play version with its own key. Without this step **Google sign-in fails in the version from Play**.

1. Open **Test and release → App integrity → App signing**. Copy the **SHA-1** and **SHA-256** under "App signing key certificate".
2. Open <https://console.firebase.google.com> → project **sreevibes** → **Project settings → Your apps → com.reevibes.app** → **Add fingerprint**. Add both.
3. Open `frontend/public/.well-known/assetlinks.json`, add the SHA-256 as a second entry in the list, and publish the website. Shop links then open in the app.

The upload key is already registered: SHA-1 `19:36:B7:0B:C7:2E:2D:DF:EC:EF:D7:44:FA:08:F5:AA:64:E7:E6:13`.

## 8. Go public

1. After 14 days the button **Apply for production** appears on the Dashboard.
2. Answer the three parts. Use your own notes. Google asks:
   - how easy it was to find testers, what they used and what they said
   - who the app is for and what it gives them: "Women and men in India who buy clothes online. They find their size, pay the way they like and follow the order."
   - what you changed after the test and why the app is ready
3. Google usually answers within 7 days.
4. Then **Test and release → Production → Create new release** → **Add from library** → choose the tested version → **Countries**: India → **Start rollout to production**.

## 9. Later versions

1. Raise `version` in `pubspec.yaml`, for example `2.1.1+22`. The number after `+` must always go up.
2. Run `flutter build appbundle --release`.
3. Upload it to the test first, then **Promote release → Production**.

Changes in the admin, products and prices need no new version.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "You need to use a different package name" | The app already exists in another developer account. Use that account |
| "Signed with the wrong key" | The bundle was not signed with the upload key. Check that `android/key.properties` is there and build again |
| "Version code has already been used" | Raise the number after `+` in `pubspec.yaml` |
| Google sign-in closes without signing in | Do step 7 |
| No notifications on phones | Set `FIREBASE_SERVICE_ACCOUNT` on Render. Admin → Notifications says what is missing |
| Testers see "App not available" | They opened the link with another Google account, or the check of step 6.5 is not finished |
