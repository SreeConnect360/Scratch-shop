import 'dart:math';
import 'dart:ui' show lerpDouble;

import 'package:flutter/material.dart';

import '../../../app/theme/brand.dart';
import '../../../data/rules/size_chart.dart';
import '../../../data/rules/size_fit.dart';

final RegExp _pathPart = RegExp(r'[MLHVCQZ]|-?\d+(?:\.\d+)?');

/// Reads the drawings of the website: `M L H V C Q Z`, always with absolute positions.
Path readPath(String text) {
  final parts = _pathPart.allMatches(text).map((match) => match.group(0)!).toList();
  final path = Path();
  var (at, x, y, command) = (0, 0.0, 0.0, '');
  double next() => double.parse(parts[at++]);
  while (at < parts.length) {
    if (double.tryParse(parts[at]) == null) command = parts[at++];
    switch (command) {
      case 'M':
        (x, y) = (next(), next());
        path.moveTo(x, y);
      case 'L':
        (x, y) = (next(), next());
        path.lineTo(x, y);
      case 'H':
        x = next();
        path.lineTo(x, y);
      case 'V':
        y = next();
        path.lineTo(x, y);
      case 'C':
        final (a, b, c, d) = (next(), next(), next(), next());
        (x, y) = (next(), next());
        path.cubicTo(a, b, c, d, x, y);
      case 'Q':
        final (a, b) = (next(), next());
        (x, y) = (next(), next());
        path.quadraticBezierTo(a, b, x, y);
      default:
        path.close();
    }
  }
  return path;
}

Paint _line(Color color, double width) => Paint()
  ..color = color
  ..style = PaintingStyle.stroke
  ..strokeWidth = width
  ..strokeCap = StrokeCap.round
  ..strokeJoin = StrokeJoin.round;

void _dashes(Canvas canvas, Offset from, Offset to, Paint paint, {double dash = 3, double gap = 2.5}) {
  final length = (to - from).distance;
  final step = (to - from) / length;
  for (var at = 0.0; at < length; at += dash + gap) {
    canvas.drawLine(from + step * at, from + step * min(at + dash, length), paint);
  }
}

/// Numbers a body is drawn from, so that one body can grow into the next.
class _Shape {
  const _Shape(this.tall, this.chest, this.waist, this.hips, this.thigh, this.shoulders);

  factory _Shape.of(Body body) {
    final real = estimateBody(body);
    final usual = estimateBody(Body.average[body.department]!);
    final stretch = body.height / Body.average[body.department]!.height;
    final tall = _shortest + (body.height - Body.heights.min) / (Body.heights.max - Body.heights.min) * (_tallest - _shortest);
    final scale = tall / body.height;
    // A slim or broad build is drawn a little stronger than life, or a small drawing hides it.
    double drawn(Area area) {
      final middle = usual[area]! * stretch;
      return middle * pow(real[area]! / middle, _emphasis) * scale;
    }

    final chest = drawn(Area.chest) * .165;
    final hips = drawn(Area.hips) * .172;
    return _Shape(
      tall,
      chest,
      drawn(Area.waist) * .152,
      hips,
      min(drawn(Area.thigh) * .31, hips - 1),
      max(drawn(Area.chest) * (body.department == Department.men ? .215 : .198), chest + 3),
    );
  }

  static const double _shortest = 146;
  static const double _tallest = 198;
  static const double _emphasis = 1.7;

  final double tall;
  final double chest;
  final double waist;
  final double hips;
  final double thigh;
  final double shoulders;

  static _Shape lerp(_Shape a, _Shape b, double t) {
    double mix(double from, double to) => lerpDouble(from, to, t)!;
    return _Shape(mix(a.tall, b.tall), mix(a.chest, b.chest), mix(a.waist, b.waist), mix(a.hips, b.hips), mix(a.thigh, b.thigh), mix(a.shoulders, b.shoulders));
  }
}

class _ShapeTween extends Tween<_Shape> {
  _ShapeTween({super.end});

  @override
  _Shape lerp(double t) => _Shape.lerp(begin!, end!, t);
}

/// Grows, widens and narrows with the numbers. The part this piece covers is gold.
class BodyFigure extends StatelessWidget {
  const BodyFigure({super.key, required this.body, required this.wear});

  final Body body;
  final Wear wear;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<_Shape>(
        tween: _ShapeTween(end: _Shape.of(body)),
        duration: context.isStill ? Duration.zero : const Duration(milliseconds: 420),
        curve: Motion.enter,
        builder: (_, shape, _) => CustomPaint(painter: _BodyPainter(shape, wear, context.brand), child: const SizedBox.expand()),
      );
}

class _BodyPainter extends CustomPainter {
  const _BodyPainter(this.shape, this.wear, this.brand);

  final _Shape shape;
  final Wear wear;
  final Brand brand;

  static const Size _box = Size(112, 222);
  static const double _middle = 58;
  static const double _floor = 212;
  static const int _ticks = 14;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = min(size.width / _box.width, size.height / _box.height);
    canvas
      ..translate((size.width - _box.width * scale) / 2, (size.height - _box.height * scale) / 2)
      ..scale(scale);
    final head = shape.tall / 8;
    final top = _floor - shape.tall;
    double at(double heads) => top + heads * head;
    _ruler(canvas, top);

    final arm = _line(brand.ink.withValues(alpha: .15), 5);
    for (final side in const [-1, 1]) {
      canvas.drawPath(
        Path()
          ..moveTo(_middle + side * (shape.shoulders - 1.5), at(1.5) + head * .3)
          ..quadraticBezierTo(_middle + side * (shape.shoulders + 4), at(2.3) + head * .4, _middle + side * (max(shape.shoulders, shape.hips) + 5), at(4.25)),
        arm,
      );
      _part(canvas, _leg(side, at, head), isWorn: wear != Wear.top);
    }
    _part(canvas, _torso(at, head), isWorn: wear != Wear.bottom);
    _part(canvas, Path()..addOval(Rect.fromCenter(center: Offset(_middle, at(.52)), width: head * .76, height: head)), isWorn: false);
  }

  void _ruler(Canvas canvas, double top) {
    final quiet = _line(brand.ink.withValues(alpha: .3), .8);
    canvas.drawLine(const Offset(8, 10), const Offset(8, _floor), quiet);
    for (var tick = 0; tick <= _ticks; tick++) {
      final y = _floor - tick * (_floor - 10) / _ticks;
      canvas.drawLine(Offset(8, y), Offset(tick.isEven ? 14 : 11, y), quiet);
    }
    _dashes(canvas, Offset(8, top), Offset(104, top), _line(brand.accent, 1), dash: 2.5);
    canvas.drawCircle(Offset(8, top), 2.2, Paint()..color = Gold.base);
  }

  void _part(Canvas canvas, Path path, {required bool isWorn}) => canvas
    ..drawPath(path, Paint()..color = isWorn ? Gold.base.withValues(alpha: .3) : brand.ink.withValues(alpha: .04))
    ..drawPath(path, _line(isWorn ? brand.accent : brand.ink.withValues(alpha: .45), 1));

  Path _torso(double Function(double heads) at, double head) {
    final (:chest, :waist, :hips, :shoulders) = (chest: shape.chest, waist: shape.waist, hips: shape.hips, shoulders: shape.shoulders);
    final (neckY, shoulderY, chestY, waistY, hipY, crotchY) = (at(1.18), at(1.5), at(2.3), at(3.25), at(4.05), at(4.45));
    double left(double half) => _middle - half;
    double right(double half) => _middle + half;
    // Down one side of the body and back up the other, so the outline is a single line.
    return Path()
      ..moveTo(right(head * .22), at(.92))
      ..cubicTo(right(head * .22), neckY + head * .1, right(shoulders * .55), shoulderY - head * .12, right(shoulders * .86), shoulderY)
      ..cubicTo(right(shoulders * 1.02), shoulderY + head * .08, right(shoulders), shoulderY + head * .35, right(chest), chestY)
      ..cubicTo(right(chest * .98), chestY + head * .45, right(waist), waistY - head * .4, right(waist), waistY)
      ..cubicTo(right(waist), waistY + head * .35, right(hips), hipY - head * .45, right(hips), hipY)
      ..quadraticBezierTo(right(hips * .55), crotchY, _middle, crotchY)
      ..quadraticBezierTo(left(hips * .55), crotchY, left(hips), hipY)
      ..cubicTo(left(hips), hipY - head * .45, left(waist), waistY + head * .35, left(waist), waistY)
      ..cubicTo(left(waist), waistY - head * .4, left(chest * .98), chestY + head * .45, left(chest), chestY)
      ..cubicTo(left(shoulders), shoulderY + head * .35, left(shoulders * 1.02), shoulderY + head * .08, left(shoulders * .86), shoulderY)
      ..cubicTo(left(shoulders * .55), shoulderY - head * .12, left(head * .22), neckY + head * .1, left(head * .22), at(.92));
  }

  Path _leg(int side, double Function(double heads) at, double head) {
    final (:thigh, :hips) = (thigh: shape.thigh, hips: shape.hips);
    final (hipY, crotchY) = (at(4.05), at(4.45));
    double x(double half) => _middle + side * half;
    return Path()
      ..moveTo(x(hips), hipY)
      ..cubicTo(x(hips * 1.02), crotchY + head * .5, x(thigh * 1.05), at(5.4), x(thigh * .8), at(6))
      ..cubicTo(x(thigh * .95), at(6.6), x(thigh * .7), at(7.2), x(thigh * .62), _floor - 3)
      ..quadraticBezierTo(x(thigh * .7), _floor, x(thigh * .45), _floor)
      ..quadraticBezierTo(x(thigh * .24), _floor, x(thigh * .28), _floor - 3)
      ..cubicTo(x(thigh * .2), at(7.1), x(thigh * .12), at(6.6), x(thigh * .22), at(6))
      ..cubicTo(x(thigh * .16), at(5.4), x(.6), at(5), _middle, crotchY)
      ..quadraticBezierTo(x(hips * .55), crotchY, x(hips), hipY)
      ..close();
  }

  @override
  bool shouldRepaint(_BodyPainter old) => old.shape != shape || old.wear != wear || old.brand != brand;
}

typedef _Mark = ({Offset from, Offset to, Offset at});

const Map<Wear, String> _outlines = {
  Wear.top: 'M36 12 Q50 24 64 12 L84 22 L96 54 L82 60 L76 44 V118 H24 V44 L18 60 L4 54 L16 22 Z',
  Wear.bottom: 'M26 8 H74 L82 142 H58 L50 56 L42 142 H18 Z',
  Wear.dress: 'M36 8 Q50 22 64 8 L70 34 L66 56 L88 142 H12 L34 56 L30 34 Z',
};
const Map<Wear, List<_Mark>> _marks = {
  Wear.top: [
    (from: Offset(24, 50), to: Offset(76, 50), at: Offset(50, 50)),
    (from: Offset(24, 84), to: Offset(76, 84), at: Offset(50, 84)),
    (from: Offset(90, 14), to: Offset(90, 118), at: Offset(90, 90)),
  ],
  Wear.bottom: [
    (from: Offset(26, 14), to: Offset(74, 14), at: Offset(50, 14)),
    (from: Offset(23, 42), to: Offset(77, 42), at: Offset(50, 42)),
    (from: Offset(21, 66), to: Offset(51, 66), at: Offset(34, 66)),
    (from: Offset(54, 60), to: Offset(61, 140), at: Offset(58, 104)),
  ],
  Wear.dress: [
    (from: Offset(30, 32), to: Offset(70, 32), at: Offset(50, 32)),
    (from: Offset(34, 56), to: Offset(66, 56), at: Offset(50, 56)),
    (from: Offset(27, 84), to: Offset(73, 84), at: Offset(50, 84)),
  ],
};

/// Shows where each numbered measurement is taken.
class MeasureDiagram extends StatelessWidget {
  const MeasureDiagram(this.wear, {super.key});

  final Wear wear;

  @override
  Widget build(BuildContext context) => AspectRatio(aspectRatio: 100 / 150, child: CustomPaint(painter: _DiagramPainter(wear, context.brand)));
}

class _DiagramPainter extends CustomPainter {
  const _DiagramPainter(this.wear, this.brand);

  final Wear wear;
  final Brand brand;

  static const double _dot = 7.5;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100);
    final outline = readPath(_outlines[wear]!);
    canvas
      ..drawPath(outline, Paint()..color = brand.ink.withValues(alpha: .04))
      ..drawPath(outline, _line(brand.ink.withValues(alpha: .45), 1.4));
    for (final (index, (:from, :to, :at)) in _marks[wear]!.indexed) {
      _dashes(canvas, from, to, _line(brand.accent, 1.3));
      canvas.drawCircle(at, _dot, Paint()..color = Gold.base);
      final number = TextPainter(
        text: TextSpan(text: '${index + 1}', style: const TextStyle(fontSize: 10, height: 1, fontWeight: FontWeight.w700, color: Gold.ink)),
        textDirection: TextDirection.ltr,
      )..layout();
      number.paint(canvas, at - Offset(number.width / 2, number.height / 2));
      number.dispose();
    }
  }

  @override
  bool shouldRepaint(_DiagramPainter old) => old.wear != wear || old.brand != brand;
}

enum ShapeArea {
  chest('Chest', ['Slimmer', 'Average', 'Broader']),
  stomach('Stomach', ['Flatter', 'Average', 'Rounder']),
  hips('Hips', ['Narrower', 'Average', 'Fuller']),
  legs('Thighs', ['Slimmer', 'Average', 'Fuller']);

  const ShapeArea(this.label, this.words);
  final String label;
  final List<String> words;

  static List<ShapeArea> askedFor(Wear wear) => switch (wear) {
        Wear.top => const [chest, stomach],
        Wear.bottom => const [stomach, hips, legs],
        Wear.dress => const [chest, stomach, hips],
      };
}

String _shapeDrawing(ShapeArea area, int build) {
  switch (area) {
    case ShapeArea.chest:
      final half = 11 + build * 2.5;
      final (l, r) = (24 - half, 24 + half);
      return 'M${l - 3} 14 C$l 20 $l 24 ${l + 1} 28 L16.5 42 H31.5 L${r - 1} 28 C$r 24 $r 20 ${r + 3} 14 C${r - 2} 10 29 11 28 6 H20 C19 11 ${l + 2} 10 ${l - 3} 14 Z '
          'M${l + 2.5} 24 Q19 28 24 25 Q29 28 ${r - 2.5} 24';
    case ShapeArea.stomach:
      final out = 31 + build * 5;
      return 'M19 6 C15 14 20 26 17 42 H29 C${out + 2} 34 $out 22 29 16 C28 12 27 9 27 6 Z';
    case ShapeArea.hips:
      final half = 13 + build * 3.5;
      final (l, r) = (24 - half, 24 + half);
      return 'M16 6 C18 14 $l 18 $l 27 C$l 34 ${l + 2} 38 ${l + 3} 42 H22.5 L24 32 L25.5 42 H${r - 3} C${r - 2} 38 $r 34 $r 27 C$r 18 30 14 32 6 Z';
    case ShapeArea.legs:
      final thigh = 11 + build * 2.5;
      return [
        for (final side in const [-1, 1])
          'M24 10 H${24 + side * 11} C${24 + side * (thigh + 4)} 20 ${24 + side * thigh} 28 ${24 + side * 8} 42 H${24 + side * 3.5} C${24 + side * 3} 28 ${24 + side * 1.5} 20 24 14 Z',
      ].join(' ');
  }
}

String _pieceDrawing(Wear wear, FitPreference preference) {
  final half = 8 + switch (preference) { FitPreference.close => -2.5, FitPreference.designed => 0.0, FitPreference.relaxed => 3.0 };
  final (l, r) = (20 - half, 20 + half);
  return switch (wear) {
    Wear.bottom => 'M13 5 H27 L${r + 1} 36 H22.5 L20 16 L17.5 36 H${l - 1} Z',
    Wear.dress => 'M15 4 Q20 9 25 4 L${r - 2} 16 L${r + 5} 36 H${l - 5} L${l + 2} 16 Z',
    Wear.top => 'M15 6 Q20 10 25 6 L${r + 6} 11 L${r + 4} 18 L$r 16 V34 H$l V16 L${l - 4} 18 L${l - 6} 11 Z',
  };
}

/// A small line drawing of a part of the body or of a piece of clothing.
class Glyph extends StatelessWidget {
  Glyph.shape(ShapeArea area, int build, {super.key})
      : _drawing = _shapeDrawing(area, build),
        _box = 48;
  Glyph.piece(Wear wear, FitPreference preference, {super.key})
      : _drawing = _pieceDrawing(wear, preference),
        _box = 40;

  final String _drawing;
  final double _box;

  @override
  Widget build(BuildContext context) => CustomPaint(size: const Size.square(48), painter: _GlyphPainter(_drawing, _box, context.brand.ink));
}

class _GlyphPainter extends CustomPainter {
  const _GlyphPainter(this.drawing, this.box, this.ink);

  final String drawing;
  final double box;
  final Color ink;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / box);
    final path = readPath(drawing);
    canvas
      ..drawPath(path, Paint()..color = Gold.base.withValues(alpha: .15))
      ..drawPath(path, _line(ink, 1.4));
  }

  @override
  bool shouldRepaint(_GlyphPainter old) => old.drawing != drawing || old.ink != ink;
}
