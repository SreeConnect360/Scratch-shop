import '../../core/utils/json.dart';

/// Proof from our server that this customer is signed in.
class Session {
  const Session({required this.token, required this.userId, required this.firstName, required this.lastName, required this.email});

  static Session? fromJson(Object? saved) {
    final json = Read.map(saved);
    final user = Read.map(json['user']);
    final token = Read.text(json['token']);
    final userId = Read.text(user['userId']);
    if (token.isEmpty || userId.isEmpty) return null;
    final name = Read.text(user['name']).split(' ');
    return Session(
      token: token,
      userId: userId,
      firstName: Read.text(user['firstName'], name.first),
      lastName: Read.text(user['lastName'], name.skip(1).join(' ')),
      email: Read.text(user['email']),
    );
  }

  final String token;
  final String userId;
  final String firstName;
  final String lastName;
  final String email;

  Json toJson() => {
        'token': token,
        'user': {'userId': userId, 'firstName': firstName, 'lastName': lastName, 'email': email},
      };
}
