import '../models/product.dart';
import 'product_groups.dart';

/// What is measured depends on where a piece is worn.
enum Wear {
  top([Area.chest, Area.waist, Area.length], 'Tops size chart'),
  bottom([Area.waist, Area.hips, Area.thigh, Area.inseam], 'Bottoms size chart'),
  dress([Area.chest, Area.waist, Area.hips], 'Dress size chart');

  const Wear(this.areas, this.chartTitle);
  final List<Area> areas;
  final String chartTitle;
}

enum Department { women, men }

enum Area {
  chest('Chest', 'Around the fullest part, tape level under the arms.'),
  waist('Waist', 'Around the narrowest part, without pulling the tape in.'),
  hips('Hips', 'Around the fullest part of your seat, feet together.'),
  thigh('Thigh', 'Around the widest part of one leg, just below the seat.'),
  length('Length', 'Of the piece itself, from the shoulder down to the hem.'),
  inseam('Inside leg', 'From the top of the inside leg down to the ankle.');

  const Area(this.label, this.howTo);
  final String label;
  final String howTo;

  bool get isLengthwise => this == length || this == inseam;
}

/// Smallest and largest body, in cm, that a size is made for. Lengths have one number.
typedef CmRange = (double low, double high);

class SizeRow {
  const SizeRow(this.size, this.ranges);
  final String size;
  final Map<Area, CmRange> ranges;
}

const List<String> _letters = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const Map<String, String> _otherNames = {'2XL': 'XXL', '3XL': 'XXXL'};

/// Where one size ends the next begins, so each line is a list of edges.
const Map<Department, Map<Area, List<double>>> _edges = {
  Department.men: {
    Area.chest: [86, 91, 96, 101, 107, 114, 122, 130],
    Area.waist: [71, 76, 81, 86, 92, 99, 107, 115],
    Area.hips: [85, 90, 95, 100, 106, 113, 121, 129],
    Area.thigh: [50, 53, 56, 59, 62.5, 66.5, 71, 75.5],
  },
  Department.women: {
    Area.chest: [78, 83, 88, 93, 99, 106, 114, 122],
    Area.waist: [60, 65, 70, 75, 81, 88, 96, 104],
    Area.hips: [85, 90, 95, 100, 106, 113, 121, 129],
    Area.thigh: [49, 52, 55, 58, 61.5, 65.5, 70, 74.5],
  },
};
const Map<Department, double> _topLength = {Department.men: 66, Department.women: 58};
const Map<Department, double> _inseam = {Department.men: 81, Department.women: 76};
const double _lengthStep = 2;
const double cmPerInch = 2.54;

/// Trousers sized in inches are named after the waist. The other lines grow with it.
const Map<Department, ({int from, double hips, double hipsStep, double thigh, double thighStep})> _byInches = {
  Department.men: (from: 32, hips: 98, hipsStep: 2, thigh: 58, thighStep: 1.3),
  Department.women: (from: 28, hips: 97, hipsStep: 2.2, thigh: 56.5, thighStep: 1.3),
};
const int _smallestInches = 22;
const int _largestInches = 50;

CmRange _around(double middle, [double half = 2.5]) => ((middle - half).roundToDouble(), (middle + half).roundToDouble());

SizeRow? _letterRow(String size, Wear wear, Department department) {
  final name = size.toUpperCase();
  final index = _letters.indexOf(_otherNames[name] ?? name);
  if (index < 0) return null;
  CmRange between(Area area) => (_edges[department]![area]![index], _edges[department]![area]![index + 1]);
  final length = _topLength[department]! + index * _lengthStep;
  final inseam = _inseam[department]!;
  return SizeRow(size, {
    for (final area in wear.areas)
      area: switch (area) { Area.length => (length, length), Area.inseam => (inseam, inseam), _ => between(area) },
  });
}

SizeRow? _inchRow(String size, Department department) {
  final inches = RegExp(r'^\d{2}$').hasMatch(size) ? int.parse(size) : 0;
  if (inches < _smallestInches || inches > _largestInches) return null;
  final known = _byInches[department]!;
  final steps = inches - known.from;
  final inseam = _inseam[department]!;
  return SizeRow(size, {
    Area.waist: _around(inches * cmPerInch),
    Area.hips: _around(known.hips + steps * known.hipsStep),
    Area.thigh: _around(known.thigh + steps * known.thighStep, 1.5),
    Area.inseam: (inseam, inseam),
  });
}

Wear wearOf(Product product) {
  final groups = {groupName(product.category), groupName(product.type)};
  if (groups.contains('Bottoms')) return Wear.bottom;
  return groups.contains('Dresses') ? Wear.dress : Wear.top;
}

/// Pieces for everyone follow the men's chart, as unisex clothing usually does.
Department departmentOf(Product product) => product.gender == 'Women' ? Department.women : Department.men;

/// The chart for the sizes this piece comes in, smallest first. Empty when a size has no measurements, like "Free size".
List<SizeRow> sizeChartOf(Product product) {
  final wear = wearOf(product);
  final department = departmentOf(product);
  final rows = [
    for (final size in {for (final stock in product.sizeStock) stock.size.trim()})
      _letterRow(size, wear, department) ?? (wear == Wear.bottom ? _inchRow(size, department) : null),
  ];
  if (rows.contains(null)) return const [];
  final main = wear.areas.first;
  return rows.nonNulls.toList()..sort((a, b) => a.ranges[main]!.$1.compareTo(b.ranges[main]!.$1));
}

String _number(double value) => value == value.roundToDouble() ? value.toInt().toString() : value.toString();

String formatRange(CmRange range, {required bool inInches}) {
  String shown(double cm) => inInches ? _number((cm / cmPerInch * 2).round() / 2) : cm.round().toString();
  final (low, high) = range;
  return low == high ? shown(low) : '${shown(low)}–${shown(high)}';
}
