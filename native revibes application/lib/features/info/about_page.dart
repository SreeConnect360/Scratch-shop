import 'package:flutter/material.dart';

import 'legal_page.dart';

class AboutPage extends StatelessWidget {
  const AboutPage({super.key});

  @override
  Widget build(BuildContext context) => const LegalPage(
        title: 'About ReeVibes',
        intro: 'ReeVibes is an online fashion store for women and men. We bring shirts, T-shirts, jeans, trousers and dresses together in one place, and deliver them across India.',
        sections: [
          TextSection('How we choose', '''
We add pieces one by one and group them into collections that work together. Every product page lists the brand, the sizes we have and how many are left, so you know what you are getting before you order.'''),
          TextSection('How we work', '''
- Shipping is free on every order.
- You pay online through Razorpay or from your ReeVibes wallet. Some pieces can also be paid for on delivery.
- You can follow each order from [My orders](/orders).
- If something is not right, you have 7 days after delivery to [return it](/returns).'''),
          TextSection('Start here', '''
Look through the [new arrivals](/browse?tag=New), see [all collections](/collections), or [write to us](/contact) with a question.'''),
        ],
      );
}
