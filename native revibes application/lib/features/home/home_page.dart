import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../data/repositories/catalog.dart';
import '../../data/repositories/feed.dart';
import '../../data/rules/homepage.dart';
import '../../shared/animations/reveal.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/skeletons.dart';
import '../../shared/widgets/states.dart';
import '../assistant/assistant_button.dart';
import 'announcement_bar.dart';
import 'home_footer.dart';
import 'home_sections.dart';

/// The homepage as the admin arranged it.
class HomePage extends ConsumerWidget {
  const HomePage({super.key, required this.scroll});

  final ScrollController scroll;

  static const double _between = 32;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final catalog = ref.watch(catalogProvider);
    final home = ref.watch(homepageProvider);
    final refresh = ref.read(catalogProvider.notifier).refresh;
    final announcement = home.announcement;
    final Widget body;
    if (catalog.isEmpty && catalog.problem != null && !catalog.isLoading) {
      body = Center(child: SingleChildScrollView(child: ProblemNotice(catalog.problem!, onRetry: refresh)));
    } else if (catalog.isEmpty) {
      body = const HomeSkeleton();
    } else {
      final sections = home.sections;
      body = RefreshIndicator(
        onRefresh: refresh,
        child: ListView.builder(
          controller: scroll,
          padding: EdgeInsets.zero,
          itemCount: sections.length + 1,
          itemBuilder: (_, index) {
            if (index == sections.length) return HomeFooter(home.footer, ref.watch(catalogProvider.select((catalog) => catalog.contact)));
            final section = sections[index];
            final view = HomeSectionView(section, key: ValueKey(section.id));
            // The first banner touches the header, as on the website.
            return Padding(padding: EdgeInsets.only(top: index == 0 && section is HeroSection ? 0 : (index == 0 ? 16 : 0), bottom: _between), child: index == 0 ? view : Reveal(child: view));
          },
        ),
      );
    }
    return SafeArea(
      bottom: false,
      child: Stack(
        children: [
          Column(
            children: [
              if (announcement != null) AnnouncementBar(announcement, key: ValueKey('${announcement.text}${announcement.endsAt}')),
              const _Header(),
              Expanded(child: body),
            ],
          ),
          if (home.hasAssistant && !catalog.isEmpty) const Positioned(right: 16, bottom: 16, child: AssistantButton()),
        ],
      ),
    );
  }
}

class _Header extends ConsumerWidget {
  const _Header();

  static const int _mostShown = 9;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(unreadProvider);
    return DecoratedBox(
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: context.brand.border))),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(pageMargin, 5, 6, 5),
        child: Row(
          children: [
            Image.asset('assets/images/logo.webp', height: 30, semanticLabel: 'ReeVibes'),
            const Spacer(),
            RoundButton(icon: Icons.favorite_border_rounded, label: 'Wishlist', onPressed: () => context.openPage('/wishlist')),
            Stack(
              children: [
                RoundButton(icon: Icons.notifications_none_rounded, label: unread == 0 ? 'Notifications' : 'Notifications, $unread new', onPressed: () => context.openPage('/notifications')),
                if (unread > 0)
                  Positioned(
                    right: 4,
                    top: 4,
                    child: IgnorePointer(
                      child: ExcludeSemantics(
                        child: Container(
                          constraints: const BoxConstraints(minWidth: 17),
                          height: 17,
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          alignment: Alignment.center,
                          decoration: BoxDecoration(color: Gold.base, borderRadius: BorderRadius.circular(9)),
                          child: Text(unread > _mostShown ? '$_mostShown+' : '$unread', style: context.texts.labelSmall?.copyWith(fontSize: 10, height: 1, color: Gold.ink, fontWeight: FontWeight.w700)),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            RoundButton(icon: Icons.menu_rounded, label: 'Menu', iconSize: 23, onPressed: () => Scaffold.of(context).openEndDrawer()),
          ],
        ),
      ),
    );
  }
}
