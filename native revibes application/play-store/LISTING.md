# Play Store page

Copy each text into **Play Console → Grow users → Store presence → Main store listing**.

## App name (30 characters at most)

```
ReeVibes: Fashion Shopping
```

## Short description (80 at most)

```
Fashion for women and men: find your size, order in 3 steps and track it live.
```

## Full description (4,000 at most)

```
ReeVibes is a fashion shop for women and men. Find shirts, T-shirts, dresses, tops, jeans and trousers, choose the size that fits and have them brought to your door anywhere we deliver in India.

FIND YOUR STYLE
• Slide through collections on a clothes rail and stop at the piece you love
• Search in your own words, such as "T-shirts under 1000". Small typing mistakes are fine
• Filter by size, colour and price, and see which sizes are in stock
• Save pieces to your wishlist

GET THE RIGHT SIZE
• Open the size chart of a piece in centimetres or inches
• Or enter your height and weight: the size advisor compares them with the chart and tells you how each size would fit

ORDER IN THREE STEPS
• In a hurry? Press and hold a piece, choose your size, and it is in your bag
• Check your bag, choose your address, pay
• Pay online by UPI, card or net banking through Razorpay, or from your ReeVibes wallet
• Some pieces can be paid for in cash on delivery
• See the arrival day for your pincode before you buy

KNOW WHERE YOUR ORDER IS
• Follow each step from our warehouse to your door
• Get a notification when your order moves
• Cancel an order before it is sent, and see how far your refund is
• Return a piece within 7 days of delivery
• Download the invoice of every order

MADE FOR YOU
• Light and dark theme
• Sign in with Google or with your email address
• Your bag, wishlist, addresses, orders and wallet are the same in the app and on reevibes.com

YOUR PRIVACY
Location is used only when you tap "Use my location" to fill in an address. We never see or store your card details. You can delete your account in the app at any time.

QUESTIONS?
Open Contact in the app or visit https://reevibes.com/contact
```

## Release notes (500 at most)

```
<en-IN>
Welcome to the new ReeVibes app.
• Faster shopping with search, filters and collections
• Pay online or from your ReeVibes wallet
• Follow your parcel and your refunds step by step
• Size advisor and arrival day for your pincode
</en-IN>
```

## All 87 languages

The folder `languages/` has the same texts in every language of the default store listing.

| File | For |
| --- | --- |
| `store-listing-all-languages.csv` | App name, short and full description. One file for all languages |
| `release-notes-all-languages.txt` | Copy everything and paste it once into the release notes of the release |
| `copy-one-by-one.html` | If the file import is missing in your Play Console: open it in the browser and copy field by field |

1. Play Console → **Grow users → Store presence → Store listings → Default store listing → Manage translations**. Choose the languages, or look for the option to upload a file, and choose the CSV. Google fills in the fields; look through them and press **Save**.
2. Only then paste the release notes. Google accepts them only for languages that are already in the store listing.

To change a text, edit `languages/source/*.txt` and run `python languages/build.py`. It stops when a line is missing or too long for Google.

## Pictures and film

| Where in Play Console | File |
| --- | --- |
| App icon | `graphics/icon-512.png` |
| Feature graphic | `graphics/feature-graphic-1024x500.png` |
| Video | The YouTube address of `video/reevibes-app-1080p.mp4`, see [YOUTUBE.md](YOUTUBE.md) |
| Phone screenshots | `screenshots/phone/` (8 pictures, 1080 × 1920) |
| 7-inch tablet screenshots | `screenshots/tablet-7/` (8 pictures, 1080 × 1920) |
| 10-inch tablet screenshots | `screenshots/tablet-10/` (8 pictures, 2560 × 1440) |
| Chromebook screenshots | The same files as for the 10-inch tablet |
| Foldable screenshots | `screenshots/foldable/` (8 pictures, see below) |
| Android XR screenshots | `screenshots/android-xr/` (8 pictures, 3840 × 2160, 16:9) |
| Non-spatial XR video | The same YouTube address as under **Video** |
| Spatial XR video | Leave it empty. It is optional and needs a film made in 360°, 180° or 3D |

Foldable pictures. Google asks for one of each of the first three shapes; the rest are extra:

| File | Shape | Size |
| --- | --- | --- |
| `1-unfolded-square-product.jpg` | Unfolded, 1:1 | 2160 × 2160 |
| `2-unfolded-wide-shop.jpg` | Unfolded, 4:3 | 2400 × 1800 |
| `3-folded-outer-home.jpg` | Outer screen, upright, 10:16 | 1200 × 1920 |
| `4-unfolded-square-home.jpg` | 1:1 | 2160 × 2160 |
| `5-unfolded-wide-collections.jpg` | 4:3 | 2400 × 1800 |
| `6-unfolded-square-orders.jpg` | 1:1 | 2160 × 2160 |
| `7-unfolded-wide-bag.jpg` | 4:3 | 2400 × 1800 |
| `8-folded-outer-shop.jpg` | 10:16 | 1200 × 1920 |

Upload them in the order of their numbers. The screens are the real app with pieces from the shop. The customer, the orders and the payments in them are made up.

Alternative texts, in the same order for phones and tablets:

1. ReeVibes homepage with a banner and the departments men, women, trending and new arrivals
2. A collection on a clothes rail, with a printed T-shirt in the middle
3. A red belted dress with its price and the buttons add to bag and buy now
4. The size advisor recommends size M and shows how it fits at the chest and waist
5. PHONE: choosing size M of a checked shirt after holding its picture. TABLET: all pieces with search and filters
6. Payment page with online payment and ReeVibes wallet
7. An order that is out for delivery, with its tracking steps
8. The homepage in the dark theme

Alternative texts for the foldable pictures:

1. Unfolded phone: a red belted dress on the left, its sizes, details and buttons on the right
2. Unfolded phone: filters for size, colour and price beside all pieces
3. Folded phone: the ReeVibes homepage with a banner and two departments
4. Unfolded phone: the homepage with four departments in one row
5. Unfolded phone: a collection on a clothes rail
6. Unfolded phone: the list of orders with the tracking of one order beside it
7. Unfolded phone: two pieces in the bag with the total and the checkout button beside them
8. Folded phone: all pieces with search and filters

Alternative texts for the Android XR pictures:

1. The ReeVibes homepage in a large window
2. A red belted dress on the left, its sizes, details and buttons on the right
3. Filters for size, colour and price beside all pieces
4. A collection on a clothes rail
5. The list of orders with the tracking of one order beside it
6. Choosing online payment or the ReeVibes wallet, with the order beside it
7. A dress in the dark theme
8. The homepage in the dark theme

## Settings of the page

| Setting | Answer |
| --- | --- |
| App or game | App |
| Free or paid | Free |
| Category | Shopping |
| Tags | Fashion, Online shopping (choose from the list Google offers) |
| Contact email | The shop's address, as on the Contact page |
| Website | https://reevibes.com |
| Privacy policy | https://reevibes.com/privacy |
| Default language | English (India), en-IN |
| Countries | India |
