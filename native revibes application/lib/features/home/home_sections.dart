import 'package:flutter/material.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/models/product.dart';
import '../../data/models/review.dart';
import '../../data/rules/homepage.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/product_card.dart';
import '../../shared/widgets/product_rail.dart';
import '../collections/collections_page.dart';
import 'banners.dart';

const LinearGradient _shadeFromBelow = LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xC7000000), Color(0x26000000), Color(0x00000000)]);
const EdgeInsets _sides = EdgeInsets.symmetric(horizontal: pageMargin);

/// One part of the homepage, in the shape its kind has on the website.
class HomeSectionView extends StatelessWidget {
  const HomeSectionView(this.section, {super.key});

  final HomeSection section;

  @override
  Widget build(BuildContext context) => switch (section) {
        HeroSection(:final slides) => HeroBanner(slides),
        BannerSection(:final slides) => Padding(padding: _sides, child: SubBanner(slides)),
        final CategoriesSection section => _Categories(section),
        final RailSection section => ProductRail(
            eyebrow: section.eyebrow,
            title: section.title,
            products: section.products,
            link: section.link,
            showsStock: section.showsStock,
            from: section.id,
            leading: [for (final (:collection, :cover, :link) in section.collections) _CollectionTile(name: collection.name, cover: cover, link: link)],
          ),
        final CampaignSection section => _Campaign(section),
        final CollectionSection section => _Collection(section),
        ShowroomSection(:final collection, :final products, :final link) => ClothesRail(collection: collection, products: products, page: link),
        final ReviewsSection section => _Reviews(section),
        final StorySection section => _Story(section),
      };
}

class _Categories extends StatelessWidget {
  const _Categories(this.section);

  final CategoriesSection section;

  @override
  Widget build(BuildContext context) {
    Widget line() => Container(width: 28, height: 1, color: Gold.base.withValues(alpha: .5));
    final columns = MediaQuery.sizeOf(context).width < 600 ? 2 : 4;
    return Padding(
      padding: _sides,
      child: Column(
        children: [
          if (section.subtitle.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  line(),
                  const SizedBox(width: 10),
                  Flexible(child: Text(section.subtitle.toUpperCase(), textAlign: TextAlign.center, style: context.texts.labelSmall?.copyWith(fontSize: 10, color: context.brand.accent, letterSpacing: 1.8, fontWeight: FontWeight.w400))),
                  const SizedBox(width: 10),
                  line(),
                ],
              ),
            ),
          Semantics(header: true, child: Text(section.title, textAlign: TextAlign.center, style: context.texts.headlineSmall)),
          const SizedBox(height: 16),
          for (var row = 0; row < section.tiles.length; row += columns)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  for (var place = row; place < row + columns; place++) ...[
                    if (place > row) const SizedBox(width: 12),
                    Expanded(child: place < section.tiles.length ? Reveal(order: place, child: _Tile(section.tiles[place])) : const SizedBox.shrink()),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile(this.tile);

  final CategoryTile tile;

  @override
  Widget build(BuildContext context) => PictureLink(
        shape: 1,
        label: tile.name,
        onTap: () => tile.page == null ? context.openLink(tile.link) : context.openPage(tile.page!),
        picture: Photo(tile.image, framing: tile.framing),
        shade: _shadeFromBelow,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(child: Text(tile.name, style: context.texts.titleMedium?.copyWith(color: Colors.white))),
              const Icon(Icons.arrow_outward_rounded, size: 18, color: Gold.soft),
            ],
          ),
        ),
      );
}

class _CollectionTile extends StatelessWidget {
  const _CollectionTile({required this.name, required this.cover, required this.link});

  final String name;
  final String cover;
  final String link;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: (MediaQuery.sizeOf(context).width * .44).clamp(0, 320),
        child: LayoutBuilder(
          builder: (_, box) => PictureLink(
            shape: box.maxWidth / box.maxHeight,
            label: 'See the collection $name',
            onTap: () => context.openPage(link),
            picture: Photo(cover),
            shade: _shadeFromBelow,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.end,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, maxLines: 3, overflow: TextOverflow.ellipsis, style: context.texts.titleMedium?.copyWith(color: Colors.white)),
                  const SizedBox(height: 4),
                  Text('See the collection', style: context.texts.bodySmall?.copyWith(color: Gold.soft)),
                ],
              ),
            ),
          ),
        ),
      );
}

class _Campaign extends StatelessWidget {
  const _Campaign(this.section);

  final CampaignSection section;

  @override
  Widget build(BuildContext context) {
    final slide = section.slide;
    void open() => context.openLink(slide.link.isEmpty ? '/categories' : slide.link);
    return Padding(
      padding: _sides,
      child: PictureLink(
        shape: bannerShape,
        label: slide.title.isEmpty ? slide.button : slide.title,
        onTap: open,
        picture: Photo(slide.image, fallback: section.fallbackImage, framing: slide.framing),
        shade: _shadeFromBelow,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.end,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (slide.title.isNotEmpty) Text(slide.title, maxLines: 3, overflow: TextOverflow.ellipsis, style: context.texts.titleLarge?.copyWith(color: Colors.white)),
              const SizedBox(height: 11),
              GoldButton(label: slide.button, isCompact: true, onPressed: open),
            ],
          ),
        ),
      ),
    );
  }
}

class _Collection extends StatelessWidget {
  const _Collection(this.section);

  final CollectionSection section;

  @override
  Widget build(BuildContext context) => Column(
        children: [
          Padding(
            padding: _sides,
            child: PictureLink(
              shape: 2,
              label: 'Explore ${section.title}',
              onTap: () => context.openPage(section.link),
              picture: Photo(section.cover, fallback: section.products.firstOrNull?.image ?? '', framing: section.framing),
              shade: const LinearGradient(colors: [Color(0x73000000), Color(0x73000000)]),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(section.title, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: context.texts.headlineSmall?.copyWith(color: Colors.white)),
                    const SizedBox(height: 7),
                    const ArrowText('Explore'),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          SideLine(count: section.products.length, itemBuilder: (_, index) => ProductCard(section.products[index], from: section.id)),
        ],
      );
}

class _Reviews extends StatelessWidget {
  const _Reviews(this.section);

  static const int _few = 2;

  final ReviewsSection section;

  @override
  Widget build(BuildContext context) {
    final isShort = section.reviews.length <= _few;
    final width = (MediaQuery.sizeOf(context).width * .72).clamp(0.0, 420.0);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(padding: _sides, child: SectionHeading(eyebrow: 'From customers', title: section.title)),
        const SizedBox(height: 14),
        if (isShort)
          for (final (:review, :product) in section.reviews) Padding(padding: const EdgeInsets.fromLTRB(pageMargin, 0, pageMargin, 12), child: _ReviewCard(review, product, isWide: true))
        else
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: _sides,
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (final (index, (:review, :product)) in section.reviews.indexed)
                    Padding(padding: EdgeInsets.only(left: index == 0 ? 0 : 12), child: SizedBox(width: width, child: _ReviewCard(review, product))),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard(this.review, this.product, {this.isWide = false});

  final Review review;
  final Product? product;
  final bool isWide;

  @override
  Widget build(BuildContext context) => InfoCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Stars(review.rating.round(), size: 16),
                const SizedBox(height: 10),
                Text(review.comment, maxLines: 4, overflow: TextOverflow.ellipsis, style: (isWide ? context.texts.titleMedium : context.texts.bodyLarge)?.copyWith(fontWeight: FontWeight.w400)),
              ],
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                if (product != null) ...[ClipRRect(borderRadius: BorderRadius.circular(9), child: SizedBox(width: 42, height: 54, child: Photo(product!.image))), const SizedBox(width: 12)],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(review.userName, style: context.texts.titleSmall),
                      if (product != null)
                        InkWell(
                          onTap: () => context.openProduct(product!),
                          child: Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Text(product!.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.texts.bodySmall)),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ],
        ),
      );
}

class _Story extends StatelessWidget {
  const _Story(this.section);

  final StorySection section;

  @override
  Widget build(BuildContext context) => Padding(
        padding: _sides,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                ClipRRect(borderRadius: BorderRadius.circular(18), child: AspectRatio(aspectRatio: bannerShape, child: Photo(section.image))),
                Positioned(
                  right: 12,
                  bottom: -26,
                  child: Container(
                    width: 208,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: context.brand.card,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: context.brand.border),
                      boxShadow: const [BoxShadow(color: Color(0x24000000), blurRadius: 18, offset: Offset(0, 6))],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('ReeVibes', style: context.texts.titleSmall?.copyWith(color: context.brand.accent)),
                        const SizedBox(height: 3),
                        Text('Chosen piece by piece, for the way you dress.', style: context.texts.bodySmall?.copyWith(color: context.brand.ink)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 44),
            Semantics(header: true, child: Text(section.title, style: context.texts.headlineSmall)),
            if (section.text.isNotEmpty) ...[const SizedBox(height: 10), Text(section.text, style: context.texts.bodyMedium?.copyWith(color: context.brand.muted, height: 1.6))],
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.symmetric(vertical: 12),
              decoration: BoxDecoration(border: Border.symmetric(horizontal: BorderSide(color: context.brand.border))),
              child: Row(
                children: [
                  for (final (:value, :label) in section.facts)
                    Expanded(
                      child: Column(
                        children: [
                          Text(value, style: context.texts.titleLarge?.copyWith(color: context.brand.accent)),
                          const SizedBox(height: 3),
                          Text(label, textAlign: TextAlign.center, style: context.texts.bodySmall),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            LineButton(label: section.button, onPressed: () => context.openLink(section.link)),
          ],
        ),
      );
}
