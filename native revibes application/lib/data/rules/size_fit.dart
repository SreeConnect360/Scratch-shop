import 'dart:math';

import '../../core/utils/json.dart';
import 'size_chart.dart';

enum FitPreference {
  close('Close', -0.5),
  designed('As designed', 0),
  relaxed('Relaxed', 0.7);

  const FitPreference(this.label, this.room);
  final String label;
  final double room;
}

/// Builds are -1, 0 or 1: smaller, average or larger than most people of this height and weight.
class Body {
  const Body({required this.department, required this.height, required this.weight, this.chest = 0, this.stomach = 0, this.hips = 0, this.legs = 0, this.preference = FitPreference.designed});

  static const ({int min, int max}) heights = (min: 140, max: 210);
  static const ({int min, int max}) weights = (min: 35, max: 160);
  static const Map<Department, Body> average = {
    Department.women: Body(department: Department.women, height: 160, weight: 58),
    Department.men: Body(department: Department.men, height: 173, weight: 70),
  };

  /// Null for anything that is not a complete, sensible profile.
  static Body? fromJson(Object? saved) {
    if (saved is! Map) return null;
    final department = Department.values.asNameMap()[saved['department']];
    final height = Read.whole(saved['height']);
    final weight = Read.whole(saved['weight']);
    if (department == null || height < heights.min || height > heights.max || weight < weights.min || weight > weights.max) return null;
    int build(String key) => saved[key] == -1 || saved[key] == 1 ? saved[key] as int : 0;
    return Body(
      department: department,
      height: height,
      weight: weight,
      chest: build('chest'),
      stomach: build('stomach'),
      hips: build('hips'),
      legs: build('legs'),
      preference: FitPreference.values.asNameMap()[saved['preference']] ?? FitPreference.designed,
    );
  }

  final Department department;
  final int height;
  final int weight;
  final int chest;
  final int stomach;
  final int hips;
  final int legs;
  final FitPreference preference;

  Body copyWith({int? height, int? weight, int? chest, int? stomach, int? hips, int? legs, FitPreference? preference}) => Body(
        department: department,
        height: height ?? this.height,
        weight: weight ?? this.weight,
        chest: chest ?? this.chest,
        stomach: stomach ?? this.stomach,
        hips: hips ?? this.hips,
        legs: legs ?? this.legs,
        preference: preference ?? this.preference,
      );

  Json toJson() => {
        'department': department.name, 'height': height, 'weight': weight, 'chest': chest, 'stomach': stomach, //
        'hips': hips, 'legs': legs, 'preference': preference.name,
      };
}

/// Measurements of a well-known body, and how fast each one grows when weight does.
const Map<Department, ({double height, double weight, double chest, double waist, double hips, double thigh})> _reference = {
  Department.women: (height: 165, weight: 60, chest: 90, waist: 72, hips: 97, thigh: 56.5),
  Department.men: (height: 178, weight: 75, chest: 98.5, waist: 83.5, hips: 98, thigh: 58),
};

/// Best guess of the body in cm. A tape measure is better, which the chart is for.
Map<Area, double> estimateBody(Body body) {
  final known = _reference[body.department]!;
  final fullness = body.weight / known.weight / (body.height / known.height);
  final isMan = body.department == Department.men;
  return {
    Area.chest: known.chest * pow(fullness, 0.55) + body.chest * 4,
    Area.waist: known.waist * pow(fullness, 0.8) + body.stomach * 4.5,
    Area.hips: known.hips * pow(fullness, 0.5) + body.hips * 4,
    Area.thigh: known.thigh * pow(fullness, 0.55) + body.legs * 2.5,
    Area.length: (isMan ? 70 : 62) + (body.height - known.height) * 0.3,
    Area.inseam: body.height * (isMan ? 0.455 : 0.46),
  };
}

/// How much each part decides. Lengths are shown, but do not change the size.
const Map<Wear, Map<Area, double>> _weights = {
  Wear.top: {Area.chest: 0.7, Area.waist: 0.3},
  Wear.bottom: {Area.waist: 0.6, Area.hips: 0.3, Area.thigh: 0.1},
  Wear.dress: {Area.chest: 0.4, Area.waist: 0.35, Area.hips: 0.25},
};
const double _lengthSize = 5;
const double _tightIsWorse = 1.2;
const double _idealWithin = 0.45;
const double _farOff = 1.1;
const List<String> _girthWords = ['Tight', 'Close', 'Ideal', 'Roomy', 'Loose'];
const List<String> _lengthWords = ['Very short', 'Short', 'Ideal', 'Long', 'Very long'];

class AreaFit {
  const AreaFit(this.area, this.ease, this.word);
  final Area area;

  /// In sizes: below zero is too small, above zero too big.
  final double ease;
  final String word;
}

class SizeFit {
  const SizeFit(this.size, this.match, this.areas);
  final String size;
  final int match;
  final List<AreaFit> areas;
}

class SizeAdvice {
  const SizeAdvice({required this.best, required this.fits, required this.position, required this.explanation});
  final SizeFit best;
  final List<SizeFit> fits;

  /// Where the shopper stands between the sizes: 1.5 is halfway from the second to the third.
  final double position;
  final String explanation;
}

String _describe(double ease, Area area) {
  final words = area.isLengthwise ? _lengthWords : _girthWords;
  if (ease.abs() <= _idealWithin) return words[2];
  if (ease < 0) return ease < -_farOff ? words[0] : words[1];
  return ease > _farOff ? words[4] : words[3];
}

SizeFit _rate(SizeRow row, Wear wear, Map<Area, double> measured, double room) {
  var lost = 0.0;
  final areas = <AreaFit>[];
  for (final MapEntry(key: area, value: (low, high)) in row.ranges.entries) {
    final middle = (low + high) / 2;
    final ease = (middle - measured[area]!) / (area.isLengthwise ? _lengthSize : high - low);
    final off = area.isLengthwise ? 0.0 : ease - room;
    lost += (_weights[wear]![area] ?? 0) * off.abs() * (off < 0 ? _tightIsWorse : 1);
    areas.add(AreaFit(area, ease, _describe(ease, area)));
  }
  return SizeFit(row.size, (98 - lost * 42).clamp(20, 98).round(), areas);
}

/// Place on the line of sizes where nothing would be too small or too big.
double _position(List<SizeFit> fits, Wear wear, double room) {
  final eases = [
    for (final fit in fits) fit.areas.fold(0.0, (sum, area) => sum + (_weights[wear]![area.area] ?? 0) * (area.ease - room)),
  ];
  if (eases.first >= 0) return max(-1, -eases.first);
  final next = eases.indexWhere((ease) => ease >= 0);
  if (next < 0) return eases.length - 1 + min(1, -eases.last);
  return next - eases[next] / (eases[next] - eases[next - 1]);
}

String _explain(List<SizeFit> fits, int best, double position) {
  String name(int index) => fits[index].size;
  if (position < -0.6) return '${name(0)} is our smallest size here, and it may feel roomy on you.';
  if (position > fits.length - 1 + 0.6) return '${name(fits.length - 1)} is our largest size here, and it may feel tight on you.';
  final other = position > best ? best + 1 : best - 1;
  if ((position - best).abs() <= 0.25 || other < 0 || other >= fits.length) return '${name(best)} is made for measurements like yours.';
  return other > best
      ? 'You are between ${name(best)} and ${name(other)}. ${name(best)} sits closer, ${name(other)} gives more room.'
      : 'You are between ${name(other)} and ${name(best)}. ${name(best)} gives more room, ${name(other)} sits closer.';
}

SizeAdvice? adviseSize(List<SizeRow> chart, Wear wear, Body body) {
  if (chart.isEmpty) return null;
  final measured = estimateBody(body);
  final fits = [for (final row in chart) _rate(row, wear, measured, body.preference.room)];
  final position = _position(fits, wear, body.preference.room);
  final best = position.round().clamp(0, fits.length - 1);
  return SizeAdvice(best: fits[best], fits: fits, position: position, explanation: _explain(fits, best, position));
}

String toFeet(int cm) {
  final inches = (cm / cmPerInch).round();
  return '${inches ~/ 12}′${inches % 12}″';
}

int toPounds(int kg) => (kg * 2.2046).round();
