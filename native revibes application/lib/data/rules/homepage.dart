import '../../core/utils/format.dart';
import '../../core/utils/json.dart';
import '../models/collection.dart';
import '../models/product.dart';
import '../models/review.dart';
import 'web_links.dart';

/// The part of a photo the admin chose to keep in view.
class Framing {
  const Framing({this.x = 50, this.y = 50, this.scale = 1});

  factory Framing.from(Json json) {
    double part(String key, double fallback) => json[key] == null ? fallback : Read.number(json[key]);
    final scale = part('scale', 1);
    return Framing(x: part('focalX', 50), y: part('focalY', 50), scale: scale < 1 ? 1 : scale);
  }

  final double x;
  final double y;
  final double scale;
}

class Slide {
  const Slide({required this.image, this.video = '', this.title = '', this.subtitle = '', this.button = '', this.link = '', this.isWholeLink = false, this.framing = const Framing()});

  factory Slide.from(Json json) {
    // Banners are wide on every screen, so the wide picture comes first, as on the website.
    final image = Read.text(json['desktopImage'], Read.text(json['mobileImage'], Read.text(json['image'])));
    return Slide(
      image: image,
      video: Read.text(json['videoUrl']),
      title: Read.text(json['title']),
      subtitle: Read.text(json['subtitle']),
      button: Read.text(json['buttonText']),
      link: Read.text(json['redirectUrl']),
      isWholeLink: json['clickTarget'] == 'banner',
      framing: Framing.from(json),
    );
  }

  final String image;
  final String video;
  final String title;
  final String subtitle;
  final String button;
  final String link;
  final bool isWholeLink;
  final Framing framing;

  /// A banner someone has only started has nothing to show yet.
  bool get hasPicture => image.isNotEmpty || video.isNotEmpty;
}

/// A slide shows from its start until the end of its last day, or the exact time when one is set.
bool isWithinSchedule(Json slide, DateTime now) {
  final start = Read.date(slide['scheduleStart']);
  if (start != null && now.isBefore(start)) return false;
  final last = Read.text(slide['scheduleEnd'], Read.text(slide['expiryDate']));
  if (last.isEmpty) return true;
  final time = Read.text(slide['expiryTime']);
  final end = DateTime.tryParse(last.contains('T') ? last : '${last}T${time.isEmpty ? '23:59:59' : '$time:00'}');
  return end == null || !now.isAfter(end);
}

List<Slide> _slides(Object? saved, DateTime now) => [
      for (final json in Read.maps(saved))
        if (isWithinSchedule(json, now)) Slide.from(json),
    ].where((slide) => slide.hasPicture).toList();

class Announcement {
  const Announcement({required this.text, required this.link, required this.color, this.endsAt});

  final String text;
  final String link;
  final int color;
  final DateTime? endsAt;
}

class CategoryTile {
  const CategoryTile({required this.name, required this.image, required this.page, this.link = '', this.framing = const Framing()});

  final String name;
  final String image;

  /// Null when the tile opens another website; then [link] says which.
  final String? page;
  final String link;
  final Framing framing;
}

sealed class HomeSection {
  const HomeSection(this.id);
  final String id;
}

class HeroSection extends HomeSection {
  const HeroSection(super.id, this.slides);
  final List<Slide> slides;
}

class BannerSection extends HomeSection {
  const BannerSection(super.id, this.slides);
  final List<Slide> slides;
}

class CategoriesSection extends HomeSection {
  const CategoriesSection(super.id, {required this.title, required this.subtitle, required this.tiles});
  final String title;
  final String subtitle;
  final List<CategoryTile> tiles;
}

class RailSection extends HomeSection {
  const RailSection(super.id, {required this.eyebrow, required this.title, required this.products, this.collections = const [], this.link, this.showsStock = false});
  final String eyebrow;
  final String title;
  final List<Product> products;
  final List<({Collection collection, String cover, String link})> collections;
  final String? link;

  /// Adds "Only 3 left" to each piece.
  final bool showsStock;
}

class CampaignSection extends HomeSection {
  const CampaignSection(super.id, {required this.slide, required this.fallbackImage});
  final Slide slide;
  final String fallbackImage;
}

class CollectionSection extends HomeSection {
  const CollectionSection(super.id, {required this.title, required this.cover, required this.link, required this.products, required this.framing});
  final String title;
  final String cover;
  final String link;
  final List<Product> products;
  final Framing framing;
}

/// The clothes rail of the Collections page, with the pieces of one collection.
class ShowroomSection extends HomeSection {
  const ShowroomSection(super.id, {required this.collection, required this.products, required this.link});
  final Collection collection;
  final List<Product> products;
  final String link;
}

class ReviewsSection extends HomeSection {
  const ReviewsSection(super.id, {required this.title, required this.reviews});
  final String title;
  final List<({Review review, Product? product})> reviews;
}

class StorySection extends HomeSection {
  const StorySection(super.id, {required this.title, required this.text, required this.image, required this.button, required this.link, required this.facts});
  final String title;
  final String text;
  final String image;
  final String button;
  final String link;
  final List<({String value, String label})> facts;
}

/// The homepage exactly as the admin arranged it. The same rules as the website's homepage.
class Homepage {
  Homepage({required Json layout, required this.products, required this.collections, this.reviews = const [], this.sold = const {}, this.views = const {}, this.additions = const {}, this.recentIds = const [], DateTime? now})
      : _layout = layout,
        _now = now ?? DateTime.now();

  static const int _railSize = 8;
  static const int _customLineSize = 6;
  static const int _minSoldForChart = 3;
  static const int _lowStock = 5;
  static const List<String> _usualOrder = [
    'hero', 'categories', 'trending', 'newArrivals', 'campaign', 'collections', 'bestSellers', 'limitedStock', //
    'influencerPicks', 'reviews', 'recentlyViewed', 'brandStory',
  ];
  static const Map<String, String> _titles = {
    'categories': 'Shop by category', 'trending': 'Trending now', 'newArrivals': 'New arrivals', 'bestSellers': 'Best sellers', //
    'limitedStock': 'Almost gone', 'influencerPicks': 'Stylist picks', 'reviews': 'What customers say', 'recentlyViewed': 'Recently viewed',
  };

  final Json _layout;
  final DateTime _now;

  /// Listed pieces, newest first.
  final List<Product> products;
  final List<Collection> collections;
  final List<Review> reviews;

  /// Higher for pieces that sold more.
  final Map<String, int> sold;
  final Map<String, int> views;
  final Map<String, int> additions;
  final List<String> recentIds;

  Json _part(String id) => Read.map(_layout[id]);
  String _title(String id) => Read.text(_part(id)['title'], _titles[id] ?? '');

  Announcement? get announcement {
    final part = _part('announcement');
    final text = Read.text(part['text']);
    if (part['enabled'] != true || text.isEmpty) return null;
    final endsAt = part['countdownActive'] == true ? Read.date(part['countdownEndsAt']) : null;
    if (endsAt != null && !endsAt.isAfter(_now)) return null;
    return Announcement(text: text, link: Read.text(part['linkUrl']), color: _color(part['backgroundColor']), endsAt: endsAt);
  }

  static int _color(Object? hex) => 0xFF000000 | (int.tryParse(Read.text(hex).replaceFirst('#', ''), radix: 16) ?? 0x7C2D12);

  bool get hasAssistant => _part('chatbot')['enabled'] != false;
  Json get footer => _part('footer');

  late final List<HomeSection> sections = [
    for (final id in _order)
      if (_part(id)['enabled'] != false) ?_build(id),
  ];

  List<String> get _order {
    final saved = Read.texts(_layout['sectionOrder']);
    return saved.isEmpty ? _usualOrder : saved;
  }

  HomeSection? _build(String id) => switch (id) {
        'hero' => _slidesOr(_part(id)['banners'], (slides) => HeroSection(id, slides)),
        'categories' => _categories(id),
        'trending' => _trending(id),
        'newArrivals' => _rail(id, 'Just in', _title(id), _newest, link: '/browse?tag=New'),
        'campaign' => _campaign(id),
        'collections' => _collection(id),
        'showroom' => _showroom(id),
        'bestSellers' => _bestSellers(id),
        'limitedStock' => _limited(id),
        'influencerPicks' => _rail(id, 'Hand-picked', _title(id), pickProducts(products, Read.texts(_part(id)['products'])), link: '/browse'),
        'recentlyViewed' => _rail(id, 'Pick up where you left off', _title(id), pickProducts(products, recentIds.take(_railSize)), link: '/browse'),
        'reviews' => _reviews(id),
        'brandStory' => _story(id),
        _ when RegExp('^(sub)?banner-').hasMatch(id) => _slidesOr(_part(id)['banners'] ?? [_part(id)], (slides) => BannerSection(id, slides)),
        _ when RegExp('^(section|bucket)-').hasMatch(id) => _custom(id),
        _ => null,
      };

  HomeSection? _slidesOr(Object? saved, HomeSection Function(List<Slide> slides) build) {
    final slides = _slides(saved, _now);
    return slides.isEmpty ? null : build(slides);
  }

  HomeSection? _rail(String id, String eyebrow, String title, List<Product> pieces, {String? link, bool showsStock = false}) =>
      pieces.isEmpty ? null : RailSection(id, eyebrow: eyebrow, title: title, products: pieces, link: link, showsStock: showsStock);

  late final List<Product> _newest = () {
    final wanted = Read.whole(_part('newArrival')['productCount'] ?? _part('newArrivals')['productCount']);
    return products.take(wanted > 0 ? wanted : _railSize).toList();
  }();

  HomeSection? _categories(String id) {
    final tiles = [
      for (final item in Read.maps(_part(id)['items']))
        CategoryTile(
          name: Read.text(item['name']),
          image: Read.text(item['image']),
          page: WebLinks.forTile(Read.text(item['name']), Read.text(item['redirectUrl'])),
          link: Read.text(item['redirectUrl']),
          framing: Framing.from(item),
        ),
    ];
    return tiles.isEmpty ? null : CategoriesSection(id, title: _title(id), subtitle: Read.text(_part(id)['subtitle']), tiles: tiles);
  }

  List<Product> _manual(String id) => _part(id)['autoMode'] == true ? const [] : pickProducts(products, Read.texts(_part(id)['manualProducts']));

  int _demand(Product product) => (views[product.id] ?? 0) + (additions[product.id] ?? 0) * 3 + (sold[product.id] ?? 0) * 5;

  /// Most wanted first. Pieces nobody looked at yet only fill the end, those of the "new" line last.
  HomeSection? _trending(String id) {
    final wanted = products.where((product) => _demand(product) > 0).toList()..sort((a, b) => _demand(b).compareTo(_demand(a)));
    final rest = products.where((product) => _demand(product) == 0);
    final ranked = [...wanted, ...rest.where((product) => !_newest.contains(product)), ...rest.where(_newest.contains)];
    final chosen = _manual(id);
    return _rail(id, 'What shoppers want now', _title(id), chosen.isNotEmpty ? chosen : ranked.take(_railSize).toList(), link: '/browse?tag=Trending');
  }

  HomeSection? _bestSellers(String id) {
    final ranked = products.where((product) => (sold[product.id] ?? 0) > 0).toList()..sort((a, b) => sold[b.id]!.compareTo(sold[a.id]!));
    final chosen = _manual(id);
    final chart = chosen.isNotEmpty ? chosen : (ranked.length >= _minSoldForChart ? ranked.take(_railSize).toList() : const <Product>[]);
    if (chart.isNotEmpty) return _rail(id, 'Bought the most', _title(id), chart, link: '/browse?tag=Bestsellers');
    // Too few sales to rank honestly, so the same space offers pieces from across the store.
    final others = products.reversed.where((product) => !ranked.contains(product));
    return _rail(id, 'Across the store', 'More to discover', [...ranked, ...others].take(_railSize).toList(), link: '/browse');
  }

  HomeSection? _limited(String id) {
    final wanted = Read.whole(_part(id)['threshold']);
    final limit = wanted > 0 ? wanted : _lowStock;
    final few = products.where((product) => product.unitsLeft > 0 && product.unitsLeft <= limit).take(_railSize).toList();
    return _rail(id, 'Last pieces', _title(id), few, link: '/browse', showsStock: true);
  }

  HomeSection _campaign(String id) {
    final part = _part(id);
    final link = Read.text(part['redirectUrl']);
    final page = Uri.parse(WebLinks.toAppPage(link) ?? '');
    final linked = findCollection(collections, page.queryParameters['bucketId']);
    return CampaignSection(
      id,
      slide: Slide(image: Read.text(part['image']), title: Read.text(part['heading']), button: Read.text(part['ctaText'], 'Shop now'), link: link, framing: Framing.from(part)),
      fallbackImage: pickProducts(products, linked?.productIds ?? const []).firstOrNull?.image ?? '',
    );
  }

  String _linkTo(Collection collection) => '/browse?bucketId=${Uri.encodeQueryComponent(collection.slugAmong(collections))}';

  HomeSection? _collection(String id) {
    final part = _part(id);
    final wanted = Read.text(part['bucketId'], Read.text(part['collectionId']));
    final filled = collections.where((entry) => !entry.isHidden && pickProducts(products, entry.productIds).isNotEmpty).toList();
    final chosen = filled.where((entry) => entry.id == wanted || entry.name == wanted).firstOrNull ?? filled.firstOrNull;
    if (chosen == null) return null;
    return CollectionSection(
      id,
      title: Read.text(part['title'], chosen.name),
      cover: Read.text(part['coverImage'], chosen.coverFrom(products)),
      link: _linkTo(chosen),
      products: pickProducts(products, chosen.productIds),
      framing: Framing.from(part),
    );
  }

  /// Off until the admin turns it on; layouts from before it existed do not have it.
  HomeSection? _showroom(String id) {
    if (_part(id)['enabled'] != true) return null;
    final filled = collections.where((entry) => !entry.isHidden && pickProducts(products, entry.productIds).isNotEmpty).toList();
    final chosen = filled.where((entry) => entry.id == _part(id)['bucketId']).firstOrNull ?? filled.firstOrNull;
    return chosen == null ? null : ShowroomSection(id, collection: chosen, products: pickProducts(products, chosen.productIds), link: _linkTo(chosen));
  }

  HomeSection? _reviews(String id) {
    final approved = reviews.where((review) => review.isApproved && review.comment.isNotEmpty).toList();
    final wanted = Read.texts(_part(id)['featuredReviewIds']);
    final featured = approved.where((review) => wanted.contains(review.id)).toList();
    final shown = featured.isNotEmpty ? featured : approved;
    if (shown.isEmpty) return null;
    final byId = {for (final product in products) product.id: product};
    return ReviewsSection(id, title: _title(id), reviews: [for (final review in shown) (review: review, product: byId[review.productId])]);
  }

  HomeSection _story(String id) {
    final part = _part(id);
    final brands = {for (final product in products) product.house}.length;
    return StorySection(
      id,
      title: Read.text(part['title'], 'Quiet luxury, loudly crafted.'),
      text: Read.text(part['text']),
      image: Read.text(part['image1'], products.firstOrNull?.image ?? ''),
      button: Read.text(part['buttonText'], Read.text(part['linkText'], 'Discover our story')),
      link: Read.text(part['redirectUrl'], Read.text(part['linkUrl'], '/about')),
      facts: [
        (value: formatNumber(products.length), label: products.length == 1 ? 'Piece in store' : 'Pieces in store'),
        (value: formatNumber(brands), label: brands == 1 ? 'Brand' : 'Brands'),
        (value: '7 days', label: 'To return'),
      ],
    );
  }

  /// A line the admin put together: its collections first, then its hand-picked pieces.
  HomeSection? _custom(String id) {
    final part = _part(id);
    if (part.isEmpty) return null;
    final isOne = id.startsWith('bucket-');
    final ids = isOne ? [Read.text(part['id'])] : Read.texts(part['bucketIds']);
    final chosen = [
      for (final wanted in ids) ...collections.where((entry) => entry.id == wanted && !entry.isHidden),
    ];
    final picked = isOne ? const <Product>[] : pickProducts(products, Read.texts(part['productIds']));
    final inside = pickProducts(products, {for (final entry in chosen) ...entry.productIds}).where((product) => !picked.contains(product));
    // A short pick is topped up from its own collections so the line fills the page.
    final size = picked.length > _customLineSize ? picked.length : _customLineSize;
    final pieces = isOne ? inside.toList() : [...picked, ...inside].take(size).toList();
    if (chosen.isEmpty && pieces.isEmpty) return null;
    return RailSection(
      id,
      eyebrow: Read.text(part['subname']),
      title: isOne ? chosen.firstOrNull?.name ?? 'Our selection' : Read.text(part['name'], 'Our selection'),
      products: pieces,
      collections: [for (final entry in chosen) (collection: entry, cover: entry.coverFrom(products), link: _linkTo(entry))],
    );
  }
}
