# Progress

**Tests**: automatic tests against a made-up shop server. **Phone**: seen working on an Android 14 test phone with the live shop, as a guest. **Needs you**: a real account, payment or phone is needed for the last step.

| Part | State | Tests | Phone | Needs you |
| --- | --- | --- | --- | --- |
| Audit, architecture, project | done | | | |
| Start screen, notification question | done | | yes | |
| Homepage from the admin's layout | done | yes | yes | |
| Catalogue, filters, search | done | yes | yes | |
| Collections | done | yes | yes | |
| Product page, several sizes, coupons | done | yes | yes | |
| Size advisor and size chart | done | yes, 500+ answers equal to the website | yes | |
| Delivery check with saved addresses | done | yes | yes | |
| Sharing, full-screen photos | done | opens | | try once |
| Bag, wishlist, undo, limited stock | done | yes | bag yes | |
| Email sign-in | done | yes | wrong password refused by the real server | sign in once |
| Google sign-in | done | | | add both keys in Firebase, `play-store/GUIDE.md` step 7, then sign in once |
| Sign-up, reset password, change email | done | opens | | try once (sends email) |
| Checkout: online, wallet or cash on delivery | done | yes, also cancelled, sold out and paid-but-not-recorded | yes, with the demo customer | one small real order each way |
| Money for the wallet, gift cards | done | money yes | yes, with the demo customer | one small real payment |
| Refund steps, courier's tracking link | done | yes | yes, with the demo customer | with a cancelled order |
| Quick offers | done | yes, equal to the website | | |
| Invoice: open and download | done | yes | yes, with an example invoice | with a real order |
| Orders, tracking, cancel | done | yes | yes, with the demo customer | with that order |
| Returns with photos, reviews | done | returns yes | | with a delivered order |
| Profile, addresses, delete account | done | profile and addresses yes | | |
| "Use my location" | done | | | try once |
| Notification list | done | yes | | |
| Push notifications | done | | permission asked | send one from the admin |
| Same bag, wishlist, addresses and wallet as the website | done | yes, also changes made offline | | |
| Offline: last seen shop, notice, automatic retry | done | yes | yes | |
| Small phones, large text, tablets, dark theme | done | every page | dark yes | |
| Wide tablets: photo beside the details, whole collection cards | done | every page | yes, with the demo customer | |
| Navigation keys: strip in the theme's colour, everything above it | done | yes | yes | |
| Foldable and flip phones: rail and two columns unfolded, photo above and buttons below the fold when half open, slim bar on the cover screen | done | every page in 6 shapes, folding while open | yes, with Android's own fold setting | try on a real foldable |
| Keyboard, mouse, resizable windows, Android XR as a 2D panel | done | yes | as a window of that size | try on a real headset |
| No screenshots of full-screen product photos | done | yes | yes | |
| Sharing with the product's picture and the store's name | done | | yes | |
| Holding a card offers its sizes and the bag | done | yes | yes, with the demo customer | |
| Release APK and Play Store bundle, 2.3.0 | done | | yes | upload, see `play-store/GUIDE.md` |
| Film, thumbnail and store pictures | done | | yes | `play-store/YOUTUBE.md` |

Last run, 1 January 2027 (2.3.0: foldable and flip phones, keyboard and mouse, Android XR as a panel): `flutter analyze` without findings, all 525 tests passed. Before the change, 30 pages were photographed in three phone sizes; afterwards 88 of the 90 pictures are identical to the pixel, and the other two are pages held sideways whose button used to be cut off and can now be reached. The release was installed on the test phone and opened the live shop as a phone, unfolded while it ran, half open like a book and folded again, without a crash. Not tried: a real foldable, a real flip phone, a real headset and the Android XR emulator, which this computer cannot run. Google sign-in waits for the two keys in Firebase.

Last run, 31 December 2026 (2.2.1: the green page after an order now reaches the bottom of the phone): `flutter analyze` without findings, all tests passed. Version 2.2.0 was installed on the test phone, set to navigation keys, as a release: homepage, catalogue, holding a card, sharing with the picture and the dark theme work with the live shop. Scrolling in a profile build: the app needs about 0.5 ms for a picture (90% below 1.7 ms) where 16 ms are allowed for 60 a second. The test in `integration_test/` was not run again. Not measured: smoothness and start time on a real phone, because the test phone is an emulator with slow graphics. On it the app draws its first picture after 1.4 s with the older graphics engine and about 4.5 s with Flutter's current one.
