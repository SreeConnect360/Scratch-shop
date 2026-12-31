/// A problem whose text can be shown to the customer as it is.
class AppProblem implements Exception {
  const AppProblem(this.message, {this.isOffline = false, this.isSignedOut = false});

  static const AppProblem offline = AppProblem(
    "We couldn't reach the server. Please check your connection and try again.",
    isOffline: true,
  );
  static const AppProblem unknown = AppProblem('Something went wrong. Please try again.');

  final String message;
  final bool isOffline;
  final bool isSignedOut;

  /// Text for any error, without technical words.
  static String textOf(Object error) => error is AppProblem ? error.message : unknown.message;

  @override
  String toString() => message;
}
