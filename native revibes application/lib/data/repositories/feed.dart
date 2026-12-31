import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderListenable;

import '../../core/errors/app_problem.dart';
import '../../core/utils/json.dart';
import '../models/account.dart';
import '../models/session.dart';
import 'customer.dart';
import 'providers.dart';
import 'session.dart';

class FeedItem {
  const FeedItem({required this.id, required this.title, required this.body, required this.at, this.link, this.image, this.isUnread = false});

  final String id;
  final String title;
  final String body;
  final DateTime at;
  final String? link;
  final String? image;
  final bool isUnread;
}

/// A row of `shop_notifications`.
class ShopMessage {
  const ShopMessage({required this.id, required this.kind, required this.title, required this.body, required this.at, this.link, this.image, this.itemId});

  factory ShopMessage.fromRow(Json row) => ShopMessage(
        id: Read.text(row['id']),
        kind: Read.text(row['kind']),
        title: Read.text(row['title']),
        body: Read.text(row['body']),
        link: Read.textOrNull(row['link']),
        image: Read.textOrNull(row['image']),
        itemId: Read.textOrNull(row['item_id']),
        at: Read.date(row['created_at']) ?? DateTime.fromMillisecondsSinceEpoch(0),
      );

  final String id;
  final String kind;
  final String title;
  final String body;
  final DateTime at;
  final String? link;
  final String? image;
  final String? itemId;
}

class FeedState {
  const FeedState({this.messages = const [], this.readAt, this.dismissed = const [], this.isLoaded = false});

  final List<ShopMessage> messages;
  final DateTime? readAt;
  final List<String> dismissed;
  final bool isLoaded;
}

const Duration _shownFor = Duration(days: 30);

/// One list, newest first, from the shop's messages and the customer's own order and wallet messages.
List<FeedItem> buildFeed(FeedState feed, List<AccountMessage> account, DateTime now) {
  // Someone told about a price drop in their bag does not need the message for everyone too.
  final ownDrops = {for (final row in feed.messages) if (row.kind == 'price_drop') ?row.itemId};
  final items = [
    for (final row in feed.messages)
      if (row.kind != 'sale' || !ownDrops.contains(row.itemId)) FeedItem(id: row.id, title: row.title, body: row.body, link: row.link, image: row.image, at: row.at),
    for (final message in {for (final entry in account) entry.id: entry}.values)
      FeedItem(id: message.id, title: message.title, body: message.body, link: message.isAboutWallet ? '/account?tab=coupons' : '/account?tab=orders', at: message.at),
  ];
  return [
    for (final item in items)
      if (!feed.dismissed.contains(item.id) && now.difference(item.at) < _shownFor)
        FeedItem(id: item.id, title: item.title, body: item.body, link: item.link, image: item.image, at: item.at, isUnread: feed.readAt == null || item.at.isAfter(feed.readAt!)),
  ]..sort((a, b) => b.at.compareTo(a.at));
}

final NotifierProvider<FeedNotifier, FeedState> feedStateProvider = NotifierProvider(FeedNotifier.new);

final Provider<List<FeedItem>> feedProvider =
    Provider((ref) => buildFeed(ref.watch(feedStateProvider), ref.watch(customerProvider.select((account) => account.messages)), DateTime.now()));
final ProviderListenable<int> unreadProvider = feedProvider.select((items) => items.where((item) => item.isUnread).length);

class FeedNotifier extends Notifier<FeedState> {
  static const int _limit = 40;
  static const int _dismissedKept = 200;

  @override
  FeedState build() {
    ref.watch(sessionProvider.select((session) => session?.userId));
    return const FeedState();
  }

  Future<void> refresh() async {
    final session = ref.read(sessionProvider);
    if (session == null) return;
    final id = Uri.encodeQueryComponent(session.userId);
    final api = ref.read(apiProvider);
    try {
      final [rows, states] = await Future.wait([
        api.rows('shop_notifications?select=id,kind,title,body,link,image,item_id,created_at&or=(user_id.is.null,user_id.eq.$id)&order=created_at.desc&limit=$_limit'),
        api.rows('notification_state?select=read_at,dismissed&user_id=eq.$id'),
      ]);
      if (!identical(session, ref.read(sessionProvider))) return;
      final saved = states.firstOrNull;
      state = FeedState(
        messages: [for (final row in rows) ShopMessage.fromRow(row)],
        readAt: Read.date(saved?['read_at']),
        dismissed: Read.texts(saved?['dismissed']),
        isLoaded: true,
      );
    } on AppProblem catch (problem) {
      debugPrint('Notifications will be loaded later: ${problem.message}');
    }
  }

  void markRead() => !ref.mounted ? null : _save(readAt: DateTime.now(), dismissed: state.dismissed);

  void dismiss(Iterable<String> ids) => _save(readAt: state.readAt, dismissed: {...state.dismissed, ...ids}.toList());

  void _save({required DateTime? readAt, required List<String> dismissed}) {
    final session = ref.read(sessionProvider);
    // Before the first answer the saved list is unknown, and would be lost.
    if (session == null || !state.isLoaded) return;
    state = FeedState(messages: state.messages, readAt: readAt, dismissed: dismissed, isLoaded: true);
    unawaited(_store(session, readAt, dismissed));
  }

  Future<void> _store(Session session, DateTime? readAt, List<String> dismissed) async {
    try {
      await ref.read(apiProvider).change('POST', 'notification_state', prefer: 'resolution=merge-duplicates,return=minimal', body: {
        'user_id': session.userId,
        'read_at': (readAt ?? DateTime.fromMillisecondsSinceEpoch(0)).toUtc().toIso8601String(),
        'dismissed': dismissed.length > _dismissedKept ? dismissed.sublist(dismissed.length - _dismissedKept) : dismissed,
      });
    } on AppProblem catch (problem) {
      debugPrint('Read notifications were not saved: ${problem.message}');
    }
  }
}
