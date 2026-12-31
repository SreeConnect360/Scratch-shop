import 'package:flutter/material.dart';

import '../../app/theme/brand.dart';
import 'photo.dart';
import 'product_grid.dart';

class SkeletonBox extends StatelessWidget {
  const SkeletonBox({super.key, this.width, this.height = 14, this.radius = 10});

  final double? width;
  final double height;
  final double radius;

  @override
  Widget build(BuildContext context) => SizedBox(width: width, height: height, child: Shimmer(radius: radius));
}

class CardSkeleton extends StatelessWidget {
  const CardSkeleton({super.key});

  @override
  Widget build(BuildContext context) => const Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AspectRatio(aspectRatio: 4 / 5, child: Shimmer(radius: 14)),
          SizedBox(height: 8),
          SkeletonBox(width: 44, height: 9),
          SizedBox(height: 6),
          SkeletonBox(height: 11),
          SizedBox(height: 6),
          SkeletonBox(width: 60, height: 11),
        ],
      );
}

class GridSkeleton extends StatelessWidget {
  const GridSkeleton({super.key, this.count = 12});

  final int count;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Loading',
        child: GridView.builder(
          padding: const EdgeInsets.all(pageMargin),
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: productGridOf(context),
          itemCount: count,
          itemBuilder: (_, _) => const CardSkeleton(),
        ),
      );
}

/// The shape of the homepage, so nothing jumps when the real one arrives.
class HomeSkeleton extends StatelessWidget {
  const HomeSkeleton({super.key});

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Loading the shop',
        child: ListView(
          padding: EdgeInsets.zero,
          physics: const NeverScrollableScrollPhysics(),
          children: [
            const AspectRatio(aspectRatio: 16 / 9, child: Shimmer()),
            const SizedBox(height: 28),
            const Center(child: SkeletonBox(width: 190, height: 24)),
            const SizedBox(height: 18),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: pageMargin),
              child: GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                children: List.filled(4, const Shimmer(radius: 18)),
              ),
            ),
          ],
        ),
      );
}

/// Lines of a list that is still on its way.
class ListSkeleton extends StatelessWidget {
  const ListSkeleton({super.key, this.count = 4, this.height = 120});

  final int count;
  final double height;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Loading',
        child: ListView.separated(
          padding: const EdgeInsets.all(pageMargin),
          physics: const NeverScrollableScrollPhysics(),
          itemCount: count,
          separatorBuilder: (_, _) => const SizedBox(height: 14),
          itemBuilder: (_, _) => SkeletonBox(height: height, radius: 20),
        ),
      );
}
