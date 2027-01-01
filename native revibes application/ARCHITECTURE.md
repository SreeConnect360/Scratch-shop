# How the ReeVibes native app fits into the shop

The app is a second customer front end. It adds no backend, no database, no account system and no product data of its own.

```
 Admin panel (adminsree.reevibes.com) ──writes──┐
                                                ▼
 Website (reevibes.com, React) ───────►  Supabase PostgreSQL  ◄──── Spring Boot API (api.reevibes.com)
                                          ▲  one database       ▲     sign-in, orders, payments,
 Native Android app (this folder) ────────┴─────────────────────┘     returns, reviews, push, courier
                                                                       │            │           │
                                                                   Razorpay    Shiprocket   Firebase/Google
```

## The existing system, as audited

| Part | What it is | How the app uses it |
| --- | --- | --- |
| `frontend/` | TanStack Start + React 19 website, with the admin panel in the same code | Behaviour, texts and business rules are the same in both. A parity test compares them. |
| `backend/` | Spring Boot API | Called over HTTPS with the customer's session. |
| Supabase | PostgreSQL with row rules | Public shop data is read with the public key. A customer's own rows need their session token. |
| `mobile/` | The current phone app: the website in a WebView | Not changed. This app is meant to replace it as an update. |
| Images | Addresses saved with each product, banner and collection | Loaded and kept by the app's image cache. |

### Who decides what

The server decides prices, stock, coupons, wallet use, refunds and whether a payment is genuine. The app repeats some of those sums only to show them early; the server's answer always wins.

## Data flows

**Shop content.** Products (`admin_product_catalog`), collections (`product_buckets`), the homepage (`homepage_layout`, row `published`), coupons (`shop_coupons`) and reviews (`product_reviews`) are read straight from the database, as on the website. An admin change therefore reaches the app on its next refresh: when it opens, when it comes back to the front, every 3 minutes while open, or when the customer pulls down.

**Sign-in.** Email and password, or Google. Android's own account sheet gives the app a Google proof made for the *server's* client; the server checks it with Google and answers with its own session. The app never treats a Google answer as a sign-in by itself. An existing website account with the same email is the same account.

**Bag, wishlist, addresses.** Saved in `customer_accounts` in exactly the website's format, plus the detail tables the website keeps. A guest's bag stays on the phone and is merged at sign-in.

**Payment.**

```
app: bag ─► server: create-order (server recalculates the amount) ─► Razorpay sheet
Razorpay ─► app: payment id + signature ─► server: checks signature and amount, records the order, lowers stock
```

An order is paid in one way: online, from the wallet, or in cash on delivery when every piece in it allows that. Money for the wallet takes the same road: the server starts the payment, checks it and only then raises the balance.

An order exists only once the server has recorded it. If the phone loses its connection after paying, the proof of payment is kept encrypted and sent again later. The server records a payment once, however often it arrives.

**Cancelled orders.** The server refunds to where the money came from: the wallet at once, online payments through Razorpay. The order carries the refund's state, and the app draws its steps.

**Quick offers.** A lower price for the first few customers. The app shows it from the product row; the server counts the places and charges.

**Contact details.** `shop_settings`, row `contact`, edited in the admin. Empty parts are not shown.

**Orders and returns.** Listed by the server, which also asks the courier for news. Invoices are PDF files the server makes; the app draws them with Android's own PDF tool and saves them in Downloads.

**Push messages.** Firebase. The phone's address is registered with the server after sign-in and removed at sign-out.

## Inside the app

```
lib/
  main.dart            opens the saved shop, then draws
  app/                 app widget, routes, theme
  core/                addresses, network, storage, phone services, formats
  data/models/         what the database and server send, read defensively
  data/rules/          business rules without any screen: bag, filters, homepage, sizes
  data/repositories/   state shared by the screens (Riverpod)
  features/            one folder per part of the shop
  shared/              widgets and animations used by several parts
```

| Need | Choice | Why |
| --- | --- | --- |
| State | Riverpod | Small, testable, no code generation |
| Pages | go_router | Shop links, notifications and Back all use the same addresses |
| Network | Dio | Time limits and one place for sessions and errors |
| Personal data on the phone | flutter_secure_storage | Encrypted with a key held by Android |
| Public shop data on the phone | JSON files | Read into memory before the first picture, so the app opens at once and offline |

The database has no live channel for customers, so the app shows what it has and refreshes behind it, as described above.

### Phones with navigation keys

`app/window.dart` knows how much room there is and, on a half-open phone, where the fold is. Ordinary phones, upright or lying, keep the layout they always had. From 600 units on the shorter side (an unfolded phone, a tablet, a desktop window, a panel in Android XR) `ShopFrame` shows the rail instead of the bar, and `TwoPanes` puts two columns beside each other, with a book-like fold always between them. The page itself stays the same widget, so it keeps its place and what was typed while the phone is folded. New sheets and questions need `anchorPoint: handSide`.

`app/navigation_keys.dart` keeps a white or black strip for Back, Home and Recents and puts everything else above it, sheets and dialogs too. Android itself says whether there are keys.

### Offline

The last seen shop, bag, wishlist and account stay visible, with a bar saying there is no internet. Bag, wishlist and address changes are sent when the connection returns. Ordering, coupons for the wallet, cancelling and returns need the server, so they say so instead of pretending.

### Security

- No private key, payment secret or service account is in the app. What is in `lib/core/config/app_config.dart` is public by design.
- Session, account, orders and unfinished payments are encrypted. Signing out removes them.
- HTTPS only; plain connections are refused by Android.
- Product photos that are open full screen stay out of screenshots and recordings. The product page itself does not.
- An ended session signs the customer out and says so.
- The signing key is on this computer only and ignored by git; see the README.

### Differences from the website

- No contest or admin pages: they are not part of the shop for customers.
- The collections page is a native swipeable rail instead of a 3D scene.
- The app adds full-screen photos with pinch zoom, sharing, phone notifications and offline use.
