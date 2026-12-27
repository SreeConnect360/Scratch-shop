import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  CatmullRomCurve3,
  PMREMGenerator,
  type MeshStandardMaterial,
  TubeGeometry,
  Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Garment, type GarmentHandle } from "./Garment";
import { createHangerGeometry } from "./garment-geometry";
import type { RailController } from "./rail-controller";
import { railY } from "./rail-math";
import { CAMERA_DISTANCE, CAMERA_FOV, RAIL_TOP, RESTING_RAIL, advanceRail } from "./rail-motion";
import type { RailProduct } from "./rail-products";

export interface RailSceneProps {
  products: RailProduct[];
  selected: number | null;
  controller: RailController;
  dark: boolean;
  reducedMotion: boolean;
  /** False while the rail is scrolled out of view. */
  active: boolean;
  onContextLost: () => void;
}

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
}: Pick<RailSceneProps, "products" | "selected" | "controller" | "reducedMotion">) {
  const handles = useRef<(GarmentHandle | null)[]>([]);
  const state = useRef(RESTING_RAIL);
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
  const requestFrame = useCallback(() => invalidate(), [invalidate]);

  useFrame(({ size }, delta) => {
    const frame = advanceRail(state.current, {
      controller,
      count: products.length,
      selected,
      size,
      delta,
      reducedMotion,
    });
    state.current = frame.state;

    frame.poses.forEach((pose, i) => {
      const handle = handles.current[i];
      if (!handle) return;
      handle.root.position.set(...pose.position);
      handle.root.rotation.z = pose.tilt;
      handle.turn.rotation.y = pose.turn;
      handle.sway.value = pose.sway;
      handle.tag.rotation.z = pose.tag.tilt;
      handle.tag.rotation.y = pose.tag.turn;
      handle.tag.position.x = pose.tag.x;
      handle.tag.position.z = pose.tag.z;
      handle.tag.scale.setScalar(pose.tag.scale);
      handle.setOpacity(pose.opacity);
    });

    if (railMaterial.current) railMaterial.current.opacity = 1 - frame.state.stage;
    if (!frame.state.isResting) invalidate();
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
      />
    </Canvas>
  );
}
