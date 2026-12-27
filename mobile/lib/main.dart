import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'app_config.dart';
import 'screens/shop_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized().deferFirstFrame(); // ShopScreen lets it go.
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp, DeviceOrientation.portraitDown]);
  runApp(const ReeVibesApp());
}

class ReeVibesApp extends StatelessWidget {
  const ReeVibesApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'ReeVibes',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(seedColor: AppConfig.gold, brightness: Brightness.dark),
          scaffoldBackgroundColor: AppConfig.dark,
        ),
        home: const ShopScreen(),
      );
}
