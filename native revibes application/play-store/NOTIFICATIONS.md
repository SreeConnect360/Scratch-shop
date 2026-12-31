# Turn on notifications

State on 31 December 2026: messages are created and handed out every 30 seconds, and browsers can get them. **Phones get none**, because the server on Render has no working Firebase key: an order message made one minute after a phone had registered was sent to 0 phones.

Only you can fix that, because the key is a secret. It takes about five minutes.

## 1. Phones: put the Firebase key on Render (once)

1. Open <https://console.firebase.google.com> → project **sreevibes**. It must be this project, the app belongs to it.
2. Gear icon → **Project settings → Service accounts → Generate new private key → Generate key**. A `.json` file is downloaded.
3. Open that file with Notepad. Press Ctrl+A, then Ctrl+C. It starts with `{` and contains `"type": "service_account"`.
   `google-services.json` is a different file and does not work here.
4. Open <https://dashboard.render.com> → your backend service → **Environment**.
5. Look for `FIREBASE_SERVICE_ACCOUNT`. If it is missing: **Add environment variable**, key `FIREBASE_SERVICE_ACCOUNT`. Paste the whole text as its value.
6. **Save, rebuild, and deploy**. Wait until the service is **Live**.
7. Open <https://adminsree.reevibes.com> → **Notifications**. The yellow box "Phones get no notifications right now" must be gone. If it is still there, it says what is wrong:

| The box says | What to do |
| --- | --- |
| The setting is missing on Render | The name is misspelt, or the service has not restarted yet |
| It is not a working key file | Something else was pasted, or only a part. Copy the whole file again |
| The key belongs to another Firebase project | Make the key in **sreevibes** |
| Google refused the Firebase key | The key was deleted in Firebase. Make a new one |

Afterwards delete the downloaded file, and never send it to anyone or put it into git.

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
