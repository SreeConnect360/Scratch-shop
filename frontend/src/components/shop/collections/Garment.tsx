import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackSide,
  FrontSide,
  type Group,
  type Material,
  type MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from "three";
import { createClothGeometry, createHangerGeometry } from "./garment-geometry";
import {
  createTagTexture,
  disposeGarmentTextures,
  loadGarmentTextures,
  type GarmentTextures,
} from "./garment-textures";
import type { RailProduct } from "./rail-products";

/** Pixels fainter than this are outside a cut-out garment. */
const CUTOUT_EDGE = 0.5;
const PENDING_CLOTH = "#8b857b";

/** What the scene needs to move one garment every frame. */
export interface GarmentHandle {
  root: Group;
  turn: Group;
  tag: Group;
  sway: { value: number };
  setOpacity: (opacity: number) => void;
}

export type HangerGeometry = ReturnType<typeof createHangerGeometry>;

interface GarmentProps {
  product: RailProduct;
  index: number;
  hanger: HangerGeometry;
  register: (index: number, handle: GarmentHandle | null) => void;
  onReady: () => void;
  /** The photo is on the cloth, or is known to be missing. */
  onSettled: (index: number) => void;
}

/** Bends the cloth further the lower it hangs, so the hem trails behind the hanger. */
function bendWithSway(sway: { value: number }) {
  return (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uSway = sway;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uSway;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float hang = max(0.0, -position.y - 0.3);
        transformed.z += uSway * hang * hang * 0.32;
        transformed.z += uSway * hang * sin(position.x * 5.0 + position.y * 2.0) * 0.12;`,
      );
  };
}

function useGarmentTextures({ image, reverseImage }: RailProduct, onReady: () => void, onSettled: () => void) {
  const [textures, setTextures] = useState<GarmentTextures | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loaded: GarmentTextures | null = null;
    loadGarmentTextures({ image, reverseImage })
      .then((result) => {
        if (cancelled) return disposeGarmentTextures(result);
        loaded = result;
        setTextures(result);
      })
      // The garment still hangs as plain cloth, with its tag and its place in the panel.
      .catch((error) => {
        console.warn("[collections] photo unavailable:", error);
        if (!cancelled) onSettled();
      });
    return () => {
      cancelled = true;
      if (loaded) disposeGarmentTextures(loaded);
    };
  }, [image, reverseImage, onSettled]);

  useEffect(() => {
    onReady();
    if (textures) onSettled();
  }, [textures, onReady, onSettled]);
  return textures;
}

export function Garment({ product, index, hanger, register, onReady, onSettled }: GarmentProps) {
  const root = useRef<Group>(null);
  const turn = useRef<Group>(null);
  const tag = useRef<Group>(null);
  const settle = useCallback(() => onSettled(index), [onSettled, index]);
  const textures = useGarmentTextures(product, onReady, settle);
  const cutoutAspect = textures?.cutoutAspect ?? null;

  const cloth = useMemo(() => createClothGeometry(cutoutAspect), [cutoutAspect]);
  const tagTexture = useMemo(() => createTagTexture(product.price), [product.price]);
  const sway = useMemo(() => ({ value: 0 }), []);
  const bend = useMemo(() => bendWithSway(sway), [sway]);

  useEffect(
    () => () => {
      cloth.front.dispose();
      cloth.back.dispose();
    },
    [cloth],
  );
  useEffect(() => () => tagTexture.dispose(), [tagTexture]);

  useEffect(() => {
    if (!root.current || !turn.current || !tag.current) return;
    const group = root.current;
    register(index, {
      root: group,
      turn: turn.current,
      tag: tag.current,
      sway,
      setOpacity: (opacity) => {
        group.visible = opacity > 0.01;
        group.traverse((node) => {
          const material = (node as { material?: Material }).material as
            | MeshStandardMaterial
            | undefined;
          if (!material) return;
          material.opacity = opacity;
          // Keep the cut-out edge in step, or the whole garment drops out halfway through a fade.
          if (material.alphaTest > 0) material.alphaTest = CUTOUT_EDGE * Math.max(opacity, 0.02);
          const transparent = opacity < 0.995;
          if (material.transparent !== transparent) {
            material.transparent = transparent;
            material.needsUpdate = true;
          }
        });
      },
    });
    return () => register(index, null);
  }, [index, register, sway]);

  const lining = textures?.lining ?? PENDING_CLOTH;
  const alphaTest = cutoutAspect ? CUTOUT_EDGE : 0;
  // Changing which maps a material uses means compiling a new shader, so remount instead.
  const clothKey = textures ? textures.front.uuid : "pending";

  return (
    <group ref={root}>
      <group ref={turn}>
        <mesh geometry={hanger.wood} scale={[1, 1, 0.62]} position-y={0}>
          <meshStandardMaterial color="#b98552" roughness={0.42} metalness={0.02} />
        </mesh>
        <mesh geometry={hanger.hook}>
          <meshStandardMaterial color="#c9ccd1" roughness={0.22} metalness={0.95} />
        </mesh>

        <group key={clothKey}>
          <mesh geometry={cloth.front}>
            <meshStandardMaterial
              map={textures?.front ?? null}
              color={textures ? "#ffffff" : PENDING_CLOTH}
              alphaTest={alphaTest}
              roughness={0.88}
              side={FrontSide}
              onBeforeCompile={bend}
            />
          </mesh>
          <mesh geometry={cloth.back}>
            <meshStandardMaterial
              map={textures?.back ?? null}
              color={textures?.back ? "#ffffff" : lining}
              alphaTest={alphaTest}
              roughness={0.92}
              side={FrontSide}
              onBeforeCompile={bend}
            />
          </mesh>
          {/* Inside of the cloth, seen through the neckline and under the hem. */}
          {!cutoutAspect &&
            [cloth.front, cloth.back].map((geometry) => (
              <mesh key={geometry.uuid} geometry={geometry}>
                <meshStandardMaterial
                  color={lining}
                  roughness={0.95}
                  side={BackSide}
                  onBeforeCompile={bend}
                />
              </mesh>
            ))}
        </group>
      </group>

      {/* Clipped to the hook, clear of the shoulders of a side-on garment. */}
      <group ref={tag} position={[0.03, -0.03, 0.06]}>
        <mesh position={[0, -0.115, 0]}>
          <planeGeometry args={[0.165, 0.23]} />
          <meshStandardMaterial map={tagTexture} roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
}
