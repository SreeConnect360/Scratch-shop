import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../core/theme/app_colors.dart';

/// Native Screen rendering static pages (About Us, Terms, Privacy Policy, Help & Support).
class StaticPagesScreen extends StatelessWidget {
  final String title;

  const StaticPagesScreen({super.key, required this.title});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(
          title.toUpperCase(),
          style: GoogleFonts.outfit(fontSize: 14, fontWeight: FontWeight.bold, letterSpacing: 1.2),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'ReeVibes',
              style: GoogleFonts.playfairDisplay(
                color: AppColors.textPrimary,
                fontSize: 24,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Fashion for women and men',
              style: GoogleFonts.outfit(color: AppColors.gold, fontSize: 12, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 20),
            const Divider(color: AppColors.surfaceBorder),
            const SizedBox(height: 16),

            Text(
              'ReeVibes brings shirts, T-shirts, jeans, trousers and dresses together in one place and delivers them across India. Shipping is free on every order. Unworn pieces with their tags on can be returned within 7 days of delivery from My Orders.\n\nRead the full pages at:\nreevibes.com/terms\nreevibes.com/privacy\nreevibes.com/returns\nreevibes.com/shipping',
              style: GoogleFonts.outfit(color: AppColors.textSecondary, fontSize: 14, height: 1.6),
            ),
            const SizedBox(height: 24),

            Text(
              'CONTACT US',
              style: GoogleFonts.outfit(color: AppColors.gold, fontSize: 11, fontWeight: FontWeight.bold, letterSpacing: 1.2),
            ),
            const SizedBox(height: 8),
            Text(
              'Email: reevibes05@gmail.com',
              style: GoogleFonts.outfit(color: AppColors.textSecondary, fontSize: 13, height: 1.6),
            ),
          ],
        ),
      ),
    );
  }
}
