import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../app_config.dart';

/// Shows an invoice. Scripts stay off: it is a document, not a page.
class DocumentScreen extends StatefulWidget {
  const DocumentScreen({super.key, required this.title, required this.html});

  final String title;
  final String html;

  @override
  State<DocumentScreen> createState() => _DocumentScreenState();
}

class _DocumentScreenState extends State<DocumentScreen> {
  late final WebViewController _page = WebViewController()
    ..setJavaScriptMode(JavaScriptMode.disabled)
    ..setBackgroundColor(Colors.white)
    ..loadHtmlString(widget.html);

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Colors.white,
        appBar: AppBar(title: Text(widget.title), backgroundColor: AppConfig.dark, foregroundColor: Colors.white),
        body: SafeArea(child: WebViewWidget(controller: _page)),
      );
}
