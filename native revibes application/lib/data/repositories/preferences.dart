import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/storage/local_store.dart';
import '../../core/utils/json.dart';
import '../rules/size_fit.dart';
import 'providers.dart';

/// Choices that belong to this phone, not to an account.
abstract class _Saved<T> extends Notifier<T> {
  String get key;
  T read(Object? saved);
  Object? write(T value) => value;

  LocalStore get _store => ref.read(localStoreProvider);

  @override
  T build() => read(_store.read(key));

  void set(T value) {
    state = value;
    unawaited(_store.write(key, write(value)));
  }
}

final NotifierProvider<ThemeChoice, ThemeMode> themeProvider = NotifierProvider(ThemeChoice.new);

/// Light until the customer chooses otherwise, as on the website.
class ThemeChoice extends _Saved<ThemeMode> {
  @override
  String get key => 'theme';
  @override
  ThemeMode read(Object? saved) => saved == 'dark' ? ThemeMode.dark : ThemeMode.light;
  @override
  Object? write(ThemeMode value) => value.name;

  void toggle() => set(state == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark);
}

final NotifierProvider<BodyProfile, Body?> bodyProvider = NotifierProvider(BodyProfile.new);

/// Measurements for the size advisor. They never leave this phone.
class BodyProfile extends _Saved<Body?> {
  @override
  String get key => 'body';
  @override
  Body? read(Object? saved) => Body.fromJson(saved);
  @override
  Object? write(Body? value) => value?.toJson();
}

final NotifierProvider<SavedPincode, String> pincodeProvider = NotifierProvider(SavedPincode.new);

/// Only a pincode the shopper chose or typed; without one their first saved address counts.
class SavedPincode extends _Saved<String> {
  @override
  String get key => 'delivery_pincode';
  @override
  String read(Object? saved) => Read.text(saved);
}

final NotifierProvider<RecentSearches, List<String>> recentSearchesProvider = NotifierProvider(RecentSearches.new);

class RecentSearches extends _Saved<List<String>> {
  static const int _kept = 8;

  @override
  String get key => 'searches';
  @override
  List<String> read(Object? saved) => Read.texts(saved);

  void add(String words) {
    final clean = words.trim();
    if (clean.isEmpty) return;
    set([clean, ...state.where((other) => other.toLowerCase() != clean.toLowerCase())].take(_kept).toList());
  }

  void remove(String words) => set(state.where((other) => other != words).toList());
}

/// What this shopper looked at and added, for "Recently viewed" and "Trending now".
class Interest {
  const Interest({this.recent = const [], this.views = const {}, this.additions = const {}});
  final List<String> recent;
  final Map<String, int> views;
  final Map<String, int> additions;
}

final NotifierProvider<InterestNotifier, Interest> interestProvider = NotifierProvider(InterestNotifier.new);

class InterestNotifier extends _Saved<Interest> {
  static const int _kept = 15;

  @override
  String get key => 'interest';
  @override
  Interest read(Object? saved) {
    final json = Read.map(saved);
    return Interest(recent: Read.texts(json['recent']), views: Read.counts(json['views']), additions: Read.counts(json['additions']));
  }

  @override
  Object? write(Interest value) => {'recent': value.recent, 'views': value.views, 'additions': value.additions};

  void viewed(String id) => set(Interest(
        recent: [id, ...state.recent.where((other) => other != id)].take(_kept).toList(),
        views: {...state.views, id: (state.views[id] ?? 0) + 1},
        additions: state.additions,
      ));

  void added(String id, int units) =>
      set(Interest(recent: state.recent, views: state.views, additions: {...state.additions, id: (state.additions[id] ?? 0) + units}));
}
