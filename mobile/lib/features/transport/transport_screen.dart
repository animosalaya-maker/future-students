import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/dates.dart';
import '../../core/models.dart';
import '../../widgets/common.dart';
import '../fees/fees_screen.dart';
import 'transport_model.dart';

Color busStatusColor(String? s) => switch (s) {
      'boarded' => Colors.blue.shade700,
      'dropped_off' => Colors.green.shade700,
      'absent' => Colors.red.shade700,
      _ => Colors.grey.shade600,
    };

/// "الباص": each child's bus, route, stop and today's trips (`GET /transport/my`).
class TransportScreen extends StatefulWidget {
  const TransportScreen({super.key, this.studentId});
  final String? studentId;
  @override
  State<TransportScreen> createState() => _TransportScreenState();
}

class _TransportScreenState extends State<TransportScreen> {
  @override
  void initState() {
    super.initState();
    selectChildFromLink(context, widget.studentId);
  }

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    return Scaffold(
      appBar: AppBar(title: Text(l.bus)),
      body: StudentScope(
        builder: (context, sid) => RemoteView(
          cacheKey: 'transport.$sid',
          load: () => context.services.api.get('/transport/my', query: {'student_id': sid}),
          isEmpty: (d) => asList(d).isEmpty,
          emptyText: l.noBus,
          emptyIcon: Icons.directions_bus_outlined,
          builder: (context, data, reload) => ListView(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 32),
            children: [for (final r in asList(data)) BusCard(data: r)],
          ),
        ),
      ),
    );
  }
}

class BusCard extends StatelessWidget {
  const BusCard({super.key, required this.data});
  final Map<String, dynamic> data;

  @override
  Widget build(BuildContext context) {
    final l = context.l;
    final t = Theme.of(context);
    if (data['route'] == null) return Card(child: ListTile(leading: const Icon(Icons.directions_walk), title: Text(l.noBus)));
    final route = asMap(data['route']);
    final bus = asMap(data['bus']);
    final stop = asMap(data['stop']);
    final trips = asList(data['trips']);
    final sum = summarizeTrips(trips);
    final phone = str(bus['driver_phone']);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              const Icon(Icons.directions_bus, size: 32),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(str(route['name']), style: t.textTheme.titleMedium),
                  if (bus.isNotEmpty) Text([str(bus['name']), str(bus['plate'])].where((e) => e.isNotEmpty).join(' • ')),
                ]),
              ),
            ]),
            const Divider(height: 24),
            Text('${l.busStop}: ${str(stop['name'])}', style: const TextStyle(fontWeight: FontWeight.w600)),
            if (stop['pickup_time'] != null) Text('${l.pickupTime}: ${formatTimeOfDay(stop['pickup_time'])}'),
            if (stop['dropoff_time'] != null) Text('${l.dropoffTime}: ${formatTimeOfDay(stop['dropoff_time'])}'),
            if (bus['driver_name'] != null) Text('${l.driver}: ${str(bus['driver_name'])}'),
            if (bus['escort_name'] != null) Text('${l.busEscort}: ${str(bus['escort_name'])}'),
            if (phone.isNotEmpty)
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  onPressed: () => launchUrl(Uri(scheme: 'tel', path: phone)),
                  icon: const Icon(Icons.phone),
                  label: Text(l.callDriver),
                ),
              ),
          ]),
        ),
      ),
      SectionTitle(l.todayTrips),
      if (sum.isEmpty)
        Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(l.noTripsToday))
      else
        for (final trip in trips)
          Card(
            child: ListTile(
              leading: Icon(trip['direction'] == 'to_school' ? Icons.school_outlined : Icons.home_outlined),
              title: Text(l.tripDirection(str(trip['direction']))),
              subtitle: Text([
                l.tripStatus(str(trip['status'])),
                if (trip['started_at'] != null) displayTimestamp(trip['started_at'], l.localeName),
                for (final e in asList(trip['events']))
                  e['kind'] == 'delay' ? l.busDelay(toInt(e['delay_minutes']) ?? 0, str(e['message'])) : str(e['message']),
              ].where((e) => e.isNotEmpty).join('\n')),
              trailing: trip['my_status'] == null
                  ? null
                  : StatusChip(label: l.riderStatus(str(trip['my_status'])), color: busStatusColor(str(trip['my_status']))),
            ),
          ),
      if (route['stops'] is List) ...[
        SectionTitle(l.routeStops),
        for (final s in asList(route['stops']))
          ListTile(
            dense: true,
            leading: Icon(s['id'] == stop['id'] ? Icons.place : Icons.circle_outlined, color: s['id'] == stop['id'] ? t.colorScheme.primary : null, size: 20),
            title: Text(str(s['name']), style: s['id'] == stop['id'] ? const TextStyle(fontWeight: FontWeight.bold) : null),
            trailing: Text([formatTimeOfDay(s['pickup_time']), formatTimeOfDay(s['dropoff_time'])].where((e) => e.isNotEmpty).join(' / ')),
          ),
      ],
    ]);
  }
}
