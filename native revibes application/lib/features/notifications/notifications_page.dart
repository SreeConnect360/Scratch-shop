import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:permission_handler/permission_handler.dart';

import '../../app/navigation.dart';
import '../../app/theme/brand.dart';
import '../../core/utils/format.dart';
import '../../data/repositories/feed.dart';
import '../../data/repositories/services.dart';
import '../../data/repositories/session.dart';
import '../../shared/widgets/buttons.dart';
import '../../shared/widgets/form_sheet.dart';
import '../../shared/widgets/messages.dart';
import '../../shared/widgets/page_frame.dart';
import '../../shared/widgets/photo.dart';
import '../../shared/widgets/states.dart';

class NotificationsPage extends ConsumerStatefulWidget {
  const NotificationsPage({super.key});

  @override
  ConsumerState<NotificationsPage> createState() => _NotificationsPageState();
}

class _NotificationsPageState extends ConsumerState<NotificationsPage> with WidgetsBindingObserver {
  late final FeedNotifier _feed;
  bool _hasUnread = false;
  bool _isAllowed = true;

  @override
  void initState() {
    super.initState();
    _feed = ref.read(feedStateProvider.notifier);
    WidgetsBinding.instance.addObserver(this);
    unawaited(_feed.refresh());
    unawaited(_readPermission());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    // Marked on closing, so new ones still stand out while the list is being read.
    if (_hasUnread) Future.microtask(_feed.markRead);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // They may come back from the phone's settings.
    if (state == AppLifecycleState.resumed) unawaited(_readPermission());
  }

  Future<void> _readPermission() async {
    try {
      final status = await ref.read(pushMessagesProvider).permission;
      if (mounted) setState(() => _isAllowed = status.isGranted);
    } on Exception catch (error) {
      debugPrint('Notification permission is unknown: $error');
    }
  }

  Future<void> _clear(List<String> ids) async {
    final isSure = await askToConfirm(context, title: 'Clear all notifications?', text: 'They are removed here and on the website. Your orders are not changed.', confirm: 'Clear all', cancel: 'Keep them');
    if (isSure) _feed.dismiss(ids);
  }

  @override
  Widget build(BuildContext context) {
    if (ref.watch(sessionProvider) == null) {
      return const PageFrame(title: 'Notifications', child: SignInNotice(icon: Icons.notifications_none_rounded, title: 'Notifications', text: 'Sign in to see order news and offers.'));
    }
    final items = ref.watch(feedProvider);
    _hasUnread = _hasUnread || items.any((item) => item.isUnread);
    return PageFrame(
      title: 'Notifications',
      actions: [if (items.isNotEmpty) TextLink(label: 'Clear all', color: context.brand.muted, onPressed: () => _clear([for (final item in items) item.id])), const SizedBox(width: 8)],
      child: NarrowList(
        onRefresh: _feed.refresh,
        children: [
          if (!_isAllowed)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: InfoCard(
                child: Row(
                  children: [
                    Expanded(child: Text('Get these even when the app is closed.', style: context.texts.bodyMedium)),
                    LineButton(label: 'Turn on', isCompact: true, onPressed: openAppSettings),
                  ],
                ),
              ),
            ),
          if (items.isEmpty)
            const Notice(icon: Icons.notifications_none_rounded, title: 'Nothing new', text: 'New pieces, price drops and order updates show up here.')
          else
            for (final item in items)
              Dismissible(
                key: ValueKey(item.id),
                direction: DismissDirection.endToStart,
                background: Align(alignment: Alignment.centerRight, child: Padding(padding: const EdgeInsets.all(16), child: Icon(Icons.delete_outline_rounded, color: context.brand.danger))),
                onDismissed: (_) => _feed.dismiss([item.id]),
                child: _Row(item, onDismiss: () => _feed.dismiss([item.id])),
              ),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.item, {required this.onDismiss});

  final FeedItem item;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: item.link == null ? null : () => context.openLink(item.link),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(border: Border(bottom: BorderSide(color: context.brand.border))),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (item.image?.isNotEmpty ?? false)
                ClipRRect(borderRadius: BorderRadius.circular(8), child: SizedBox(width: 44, height: 56, child: Photo(item.image!)))
              else
                CircleAvatar(radius: 22, backgroundColor: Gold.base.withValues(alpha: .12), child: const Icon(Icons.notifications_none_rounded, size: 20, color: Gold.base)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        if (item.isUnread) Container(width: 8, height: 8, margin: const EdgeInsets.only(right: 8), decoration: const BoxDecoration(shape: BoxShape.circle, color: Gold.base)),
                        Expanded(child: Text(item.title, semanticsLabel: item.isUnread ? 'New: ${item.title}' : null, style: item.isUnread ? context.texts.titleSmall : context.texts.bodyMedium)),
                      ],
                    ),
                    if (item.body.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(item.body, style: context.texts.bodySmall)),
                    Padding(padding: const EdgeInsets.only(top: 4), child: Text(formatAge(item.at, DateTime.now()), style: context.texts.labelSmall?.copyWith(color: context.brand.muted))),
                  ],
                ),
              ),
              RoundButton(icon: Icons.close_rounded, label: 'Remove: ${item.title}', iconSize: 17, ink: context.brand.muted, onPressed: onDismiss),
            ],
          ),
        ),
      );
}
