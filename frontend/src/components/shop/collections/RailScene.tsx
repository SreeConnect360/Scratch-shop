import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  CatmullRomCurve3,
  MathUtils,
  PMREMGenerator,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  TubeGeometry,
  Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Garment, type GarmentHandle } from "./Garment";
import { GARMENT_CENTRE_Y, createHangerGeometry } from "./garment-geometry";
import type { RailController } from "./rail-controller";
import { railGap, railY, slotX, spreadShift } from "./rail-math";
import type { RailProduct } from "./rail-products";

const CAMERA_DISTANCE = 7.7;
const CAMERA_FOV = 28;
const RAIL_TOP = 1.34;
/** Resting turn on the rail: almost side-on, like clothes in a wardrobe. */
const SIDE_ANGLE = -1.2;
/** Longest step taken at once, so a slow device drops frames instead of slowing down. */
const MAX_FRAME = 0.1;
const FIRST_FRAME = 1 / 60;
const SETTLED = 0.0006;
const WIDE_LAYOUT = 1.05;

const { damp, lerp } = MathUtils;

export interface RailSceneProps {
  products: RailProduct[];
  selected: number | null;
  controller: RailController;
  dark: boolean;
  reducedMotion: boolean;
  /** False while the rail is scrolled out of view. */
  active: boolean;
  onContextLost: () => void;
  /** Every garment has its photo, so the scene is worth showing. */
  onPainted: () => void;
}

interface GarmentMotion {
  open: number;
  focus: number;
  sway: number;
  swayVelocity: number;
  lastX: number;
  velocity: number;
}

const restingMotion = (): GarmentMotion => ({
  open: 0,
  focus: 0,
  sway: 0,
  swayVelocity: 0,
  lastX: 0,
  velocity: 0,
});

function StudioLight({ dark }: { dark: boolean }) {
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = generator.fromScene(room, 0.04);
    scene.environment = target.texture;
    invalidate();
    return () => {
      scene.environment = null;
      target.dispose();
      room.dispose();
      generator.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(() => {
    scene.environmentIntensity = dark ? 0.36 : 0.44;
    invalidate();
  }, [scene, dark, invalidate]);

  return (
    <>
      <ambientLight intensity={dark ? 0.5 : 0.62} />
      <directionalLight position={[-3, 4, 7]} intensity={dark ? 1.4 : 1.25} />
      <directionalLight position={[6, 2, 3]} intensity={0.45} color="#f1dcb4" />
    </>
  );
}

function RailRow({
  products,
  selected,
  controller,
  reducedMotion,
  onPainted,
}: Pick<RailSceneProps, "products" | "selected" | "controller" | "reducedMotion" | "onPainted">) {
  const handles = useRef<(GarmentHandle | null)[]>([]);
  const motions = useRef<GarmentMotion[]>([]);
  const stage = useRef(0);
  const spin = useRef(0);
  const resting = useRef(true);
  const railMaterial = useRef<MeshStandardMaterial>(null);
  const invalidate = useThree((state) => state.invalidate);

  const hanger = useMemo(createHangerGeometry, []);
  const rail = useMemo(() => {
    const points = Array.from({ length: 25 }, (_, i) => {
      const x = i - 12;
      return new Vector3(x, railY(x), 0);
    });
    return new TubeGeometry(new CatmullRomCurve3(points), 120, 0.021, 12);
  }, []);
  useEffect(
    () => () => {
      hanger.wood.dispose();
      hanger.hook.dispose();
      rail.dispose();
    },
    [hanger, rail],
  );

  useEffect(() => {
    controller.wake = () => invalidate();
    return () => {
      controller.wake = () => {};
    };
  }, [controller, invalidate]);
  useEffect(() => invalidate(), [selected, products, invalidate]);

  const register = useCallback((index: number, handle: GarmentHandle | null) => {
    handles.current[index] = handle;
  }, []);
  const settled = useRef(new Set<number>());
  const settle = useCallback(
    (index: number) => {
      settled.current.add(index);
      if (settled.current.size >= products.length) onPainted();
    },
    [products.length, onPainted],
  );
  const requestFrame = useCallback(() => invalidate(), [invalidate]);

  useFrame(({ camera, size }, delta) => {
    // After a rest, delta covers the whole idle time rather than one frame.
    const dt = resting.current ? FIRST_FRAME : Math.min(delta, MAX_FRAME);
    const ease = (from: number, to: number, speed: number) =>
      reducedMotion ? to : damp(from, to, speed, dt);

    const perspective = camera as PerspectiveCamera;
    const viewHeight = 2 * Math.tan(MathUtils.degToRad(perspective.fov / 2)) * CAMERA_DISTANCE;
    const viewWidth = (viewHeight * size.width) / size.height;
    const count = products.length;
    const gap = railGap(count, viewWidth);
    controller.viewWidth = viewWidth;
    controller.gap = gap;
    controller.offset = ease(controller.offset, controller.targetOffset, 9);
    stage.current = ease(stage.current, selected === null ? 0 : 1, 7);
    spin.current = ease(spin.current, controller.spin, 11);

    let unrest =
      Math.abs(spin.current - controller.spin) +
      Math.abs(controller.offset - controller.targetOffset) +
      Math.abs(stage.current - (selected === null ? 0 : 1));

    const current = products.map((_, i) => motions.current[i] ?? restingMotion());
    const eased = current.map((motion, i) => {
      const openTarget = selected === null && controller.hovered === i ? 1 : 0;
      const focusTarget = selected === i ? 1 : 0;
      const open = ease(motion.open, openTarget, 7);
      const focus = ease(motion.focus, focusTarget, 5);
      unrest += Math.abs(open - openTarget) + Math.abs(focus - focusTarget);
      return { ...motion, open, focus };
    });
    const openAmounts = eased.map((motion) => motion.open);

    const wide = size.width / size.height > WIDE_LAYOUT;
    const closeUp = wide
      ? { x: -viewWidth * 0.13, z: 1.9, centre: -0.1 }
      : { x: 0, z: 0.55, centre: -0.08 };

    motions.current = eased.map((motion, i) => {
      const x = slotX(i, count, gap) + controller.offset + spreadShift(i, openAmounts);
      const velocity = dt > 0 ? (x - motion.lastX) / dt : 0;
      const push = reducedMotion ? 0 : MathUtils.clamp(motion.velocity - velocity, -3, 3);
      const swayVelocity =
        (motion.swayVelocity + push * 0.34) * Math.exp(-3.2 * dt) - motion.sway * 46 * dt;
      const sway = reducedMotion ? 0 : MathUtils.clamp(motion.sway + swayVelocity * dt, -0.5, 0.5);
      unrest += Math.abs(sway) * 0.2 + Math.abs(swayVelocity) * 0.05;

      const handle = handles.current[i];
      if (handle) {
        const { focus, open } = motion;
        const lift = Math.sin(focus * Math.PI) * 0.12;
        handle.root.position.set(
          lerp(x, closeUp.x, focus),
          lerp(RAIL_TOP + railY(x), closeUp.centre - GARMENT_CENTRE_Y * 0.98, focus) + lift,
          lerp(open * 0.3, closeUp.z, focus),
        );
        handle.root.rotation.z = sway * 0.32 * (1 - focus);
        handle.turn.rotation.y = lerp(SIDE_ANGLE * (1 - open), spin.current, focus);
        handle.sway.value = sway * (1 - focus * 0.6);
        handle.tag.rotation.z = sway * 1.4;
        handle.tag.rotation.y = -0.35 + open * 0.35;
        handle.tag.position.x = lerp(0.03, 0.13, open);
        handle.tag.position.z = lerp(0.06, 0.12, open);
        handle.tag.scale.setScalar(Math.max(0.001, 1 - focus));
        handle.setOpacity(Math.max(focus, 1 - stage.current));
      }
      return { ...motion, sway, swayVelocity, velocity, lastX: x };
    });

    if (railMaterial.current) railMaterial.current.opacity = 1 - stage.current;
    resting.current = unrest <= SETTLED;
    if (!resting.current) invalidate();
  });

  return (
    <>
      <mesh geometry={rail} position={[0, RAIL_TOP, 0]}>
        <meshStandardMaterial
          ref={railMaterial}
          color="#c8a96a"
          roughness={0.24}
          metalness={0.92}
          transparent
        />
      </mesh>
      {products.map((product, index) => (
        <Garment
          key={product.id}
          product={product}
          index={index}
          hanger={hanger}
          register={register}
          onReady={requestFrame}
          onSettled={settle}
        />
      ))}
    </>
  );
}

export default function RailScene({
  products,
  selected,
  controller,
  dark,
  reducedMotion,
  active,
  onContextLost,
  onPainted,
}: RailSceneProps) {
  // Leaving the page also drops the context; only a loss while on screen is a failure.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return (
    <Canvas
      flat
      dpr={[1, 2]}
      frameloop={active ? "demand" : "never"}
      camera={{ position: [0, 0, CAMERA_DISTANCE], fov: CAMERA_FOV, near: 1, far: 30 }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", () => {
          if (mounted.current && gl.domElement.isConnected) onContextLost();
        });
      }}
      aria-hidden
    >
      <StudioLight dark={dark} />
      <RailRow
        products={products}
        selected={selected}
        controller={controller}
        reducedMotion={reducedMotion}
        onPainted={onPainted}
      />
    </Canvas>
  );
}
