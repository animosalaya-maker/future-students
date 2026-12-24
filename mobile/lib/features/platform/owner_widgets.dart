import 'package:flutter/material.dart';
import 'package:intl/intl.dart' show DateFormat, NumberFormat;

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../l10n/app_localizations.dart';
import '../../widgets/common.dart';
import 'platform_api.dart';

/// Shared bits of the platform owner screens.

PlatformApi platformApi(BuildContext context) => PlatformApi(context.services.api);

/// Location of the owner section. Only a `super_admin` may open these routes.
bool isOwnerLocation(String loc) => loc == '/platform' || loc.startsWith('/platform/');

String fmtCount(num v, String locale) => NumberFormat.decimalPattern(locale).format(v);

String fmtMoney(num v, String locale) => NumberFormat.decimalPatternDigits(locale: locale, decimalDigits: v == v.roundToDouble() ? 0 : 2).format(v);

/// 0 = Sunday (server convention) → localized weekday name.
String weekdayName(int day, String locale) => DateFormat.EEEE(locale).format(DateTime(2023, 1, 1 + day));

Color institutionStatusColor(String status) => switch (status) {
  'pending' => Colors.orange.shade800,
  'rejected' => Colors.red.shade700,
  'active' => Colors.green.shade700,
  _ => Colors.blueGrey.shade600,
};

Color userStatusColor(String status) => switch (status) {
  'active' => Colors.green.shade700,
  'pending' => Colors.orange.shade800,
  _ => Colors.blueGrey.shade600,
};

class InstitutionStatusChip extends StatelessWidget {
  const InstitutionStatusChip(this.inst, {super.key});
  final PlatformInstitution inst;
  @override
  Widget build(BuildContext context) {
    final s = inst.displayStatus;
    return StatusChip(label: context.l.ownInstStatus(s), color: institutionStatusColor(s));
  }
}

class TypeChip extends StatelessWidget {
  const TypeChip(this.type, {super.key});
  final String type;
  @override
  Widget build(BuildContext context) => StatusChip(
    label: context.l.institutionType(type),
    color: type == 'university' ? Colors.deepPurple : Colors.blue.shade700,
    icon: type == 'university' ? Icons.account_balance_outlined : Icons.school_outlined,
  );
}

/// A big number with a label (overview grids).
class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, required this.icon, this.color, this.onTap});
  final String label;
  final String value;
  final IconData icon;
  final Color? color;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Card(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, color: color ?? t.colorScheme.primary),
              const Spacer(),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: AlignmentDirectional.centerStart,
                child: Text(
                  value,
                  style: t.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold, color: color),
                ),
              ),
              Flexible(child: Text(label, maxLines: 2, overflow: TextOverflow.ellipsis)),
            ],
          ),
        ),
      ),
    );
  }
}

class StatGrid extends StatelessWidget {
  const StatGrid({super.key, required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => GridView.count(
    crossAxisCount: MediaQuery.sizeOf(context).width > 600 ? 4 : 2,
    shrinkWrap: true,
    physics: const NeverScrollableScrollPhysics(),
    childAspectRatio: MediaQuery.sizeOf(context).width > 600 ? 1.25 : 1.55,
    children: children,
  );
}

/// Label / value rows; empty values are skipped.
class FactList extends StatelessWidget {
  const FactList(this.rows, {super.key});
  final List<(String, Object?)> rows;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final visible = rows.where((r) => r.$2 != null && (r.$2 is! String || (r.$2 as String).trim().isNotEmpty)).toList();
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        child: Column(
          children: [
            for (final (k, v) in visible)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 130,
                      child: Text(k, style: t.textTheme.bodyMedium?.copyWith(color: t.colorScheme.outline)),
                    ),
                    const SizedBox(width: 8),
                    Expanded(child: v is Widget ? v : SelectableText(v.toString())),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Text written left-to-right (emails, phones, codes) inside RTL screens.
class LtrText extends StatelessWidget {
  const LtrText(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Align(
    alignment: AlignmentDirectional.centerStart,
    child: SelectableText(text, textDirection: TextDirection.ltr),
  );
}

String whenText(AppLocalizations l, Object? ts) {
  if (ts == null) return l.ownNever;
  final s = displayTimestamp(ts, l.localeName);
  return s.isEmpty ? str(ts) : s;
}

String dayText(AppLocalizations l, Object? s) => s == null ? '' : displayApiDate(s, l.localeName);
