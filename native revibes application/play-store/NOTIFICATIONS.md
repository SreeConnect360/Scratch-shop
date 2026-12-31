# Turn on notifications

State on 31 December 2026: messages are created and handed out every 30 seconds, and browsers can get them. **Phones get none**, because the server on Render has no working Firebase key: an order message made one minute after a phone had registered was sent to 0 phones.

Only you can fix that, because the key is a secret. It takes about five minutes.

## 1. Phones: allow the key and put it on Render (once)

Google blocks new keys in the project **sreevibes** ("Key creation is not allowed on this service account"). No new key is needed: the key file of the older project **reevibes-app**, downloaded on 27 December 2026, still works. The app stays in sreevibes; that project only has to allow this key to send.

### A. Allow the key in sreevibes

1. Open <https://console.cloud.google.com/iam-admin/iam?project=sreevibes>. The project at the top must be **sreevibes**.
2. **Grant access**.
3. New principals: `firebase-adminsdk-fbsvc@reevibes-app.iam.gserviceaccount.com`
4. Role: **Firebase Cloud Messaging API Admin**. There is also "Firebase Cloud Messaging Admin" without "API"; that is the wrong one.
5. **Save**. It can take a few minutes to work.

### B. Put the key on Render

1. Open the file `reevibes-app-firebase-adminsdk-fbsvc-….json` from Downloads with Notepad. Press Ctrl+A, then Ctrl+C. It starts with `{` and contains `"type": "service_account"`.
   `google-services.json` is a different file and does not work here.
2. Open <https://dashboard.render.com> → your backend service → **Environment**.
3. Look for `FIREBASE_SERVICE_ACCOUNT`. If it is missing: **Add environment variable**, key `FIREBASE_SERVICE_ACCOUNT`. Paste the whole text as its value.
4. **Save, rebuild, and deploy**. Wait until the service is **Live**.
5. Open <https://adminsree.reevibes.com> → **Notifications**. The yellow box "Phones get no notifications right now" must be gone. The server asks Google each time this page opens, so the box is up to date. If it is still there, it says what is wrong:

| The box says | What to do |
| --- | --- |
| The setting is missing on Render | The name is misspelt, or the service has not restarted yet |
| It is not a working key file | Something else was pasted, or only a part. Copy the whole file again |
| The key may not send to sreevibes yet | Step A is missing, has the wrong role, or is only a few minutes old |
| The Cloud Messaging API is switched off | Open <https://console.cloud.google.com/apis/library/fcm.googleapis.com?project=reevibes-app> → **Enable** |
| Google refused the Firebase key | The key was deleted. Do step C |

Never send the key file to anyone or put it into git.

### C. Only if step A is refused with "Domain restricted sharing", or the old key is gone

Then sreevibes needs its own key, and the block has to be lifted for that one project. The block protects against stolen keys, so switch it on again afterwards.

1. Open <https://console.cloud.google.com/iam-admin/orgpolicies?project=sreevibes>. You need the role **Organization Policy Administrator** on the organisation, not on the project. The owner of the organisation can give it under IAM.
2. Search for `disableServiceAccountKeyCreation`. There can be two entries, `iam.disableServiceAccountKeyCreation` and `iam.managed.disableServiceAccountKeyCreation`. Whichever is enforced: **Manage policy → Override parent's policy → Add a rule → Enforcement: Off → Set policy**.
3. Wait a few minutes. Firebase → sreevibes → **Project settings → Service accounts → Generate new private key**.
4. Put that file on Render as in step B.
5. Go back to step 2 and set enforcement to **On** again. Existing keys keep working.

## 2. The customer's side

**In the app:** Android asks once after the start screen, and the customer presses **Allow**. Then they sign in. If they refused: Account → Notifications → **Turn on**.

**On the website (Chrome, Edge, Firefox, Android and computer):** sign in, wait four seconds, press **Turn on** in the box at the bottom, then **Allow**. Also possible at any time: bell at the top → **Turn on**. If the browser blocks them: icon next to the address → Notifications → Allow.

**iPhone:** Safari gives no notifications to a normal web page. iPhone customers see them in the bell on the site.

Nobody can be registered without pressing Allow. That is a rule of Android and of the browsers.

## 3. Try it on yourself

1. Sign in with your own customer account in the app, and in Chrome on the website. Allow notifications in both. Close both.
2. Admin → **Notifications** → **Send to**: choose only your own account → write a title → **Send**.
3. Within 30 seconds it should appear on the phone and in the browser. The list in the admin shows how many phones and browsers got it.
4. No message on the phone although the list says 1 phone? Phone settings → Apps → ReeVibes → Notifications on, and Battery → Unrestricted. Some phones stop closed apps to save power.

## What is sent by itself

Order confirmed, sent, out for delivery, delivered, cancelled, refunds, answers to returns and reviews, a lower price for a piece in the bag, new products and collections, discounts. New products wait three minutes, so that ten new pieces arrive as one message.
