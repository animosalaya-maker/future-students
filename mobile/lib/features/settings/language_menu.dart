import 'package:flutter/material.dart';

import '../../widgets/common.dart';

const languageNames = {'ar': 'العربية', 'en': 'English', 'tr': 'Türkçe'};

/// App bar button to switch language (also available before sign-in).
class LanguageMenuButton extends StatelessWidget {
  const LanguageMenuButton({super.key});
  @override
  Widget build(BuildContext context) => PopupMenuButton<String>(
        icon: const Icon(Icons.translate),
        tooltip: context.l.language,
        onSelected: (c) => context.session.setLocale(c),
        itemBuilder: (_) => [for (final e in languageNames.entries) PopupMenuItem(value: e.key, child: Text(e.value))],
      );
}
