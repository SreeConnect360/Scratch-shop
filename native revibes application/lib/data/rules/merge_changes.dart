/// Joins what was changed on this phone with what was changed elsewhere, both starting from [base].
/// This phone's own edits win. Things added elsewhere join; things removed elsewhere go, unless they were edited here.
List<T> mergeChanges<T>({required List<T> base, required List<T> local, required List<T> remote, required Object Function(T entry) keyOf, required Object Function(T entry) contentOf}) {
  final before = {for (final entry in base) keyOf(entry): entry};
  final here = {for (final entry in local) keyOf(entry)};
  final there = {for (final entry in remote) keyOf(entry): entry};
  T? decide(T entry) {
    final old = before[keyOf(entry)];
    final other = there[keyOf(entry)];
    final isUntouched = old != null && contentOf(old) == contentOf(entry);
    return isUntouched ? other : entry;
  }

  return [
    for (final entry in local) ?decide(entry),
    ...remote.where((entry) => !here.contains(keyOf(entry)) && !before.containsKey(keyOf(entry))),
  ];
}
