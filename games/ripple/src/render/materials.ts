import {
  AdditiveBlending,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  type IUniform,
  type Material,
  type Texture,
} from "three";
import type { Textures } from "./assets";

/** Shared clock for every swaying material. */
export const windTime: IUniform<number> = { value: 0 };

/**
 * Make a material sway in the wind: vertices move more the higher they are above the prop's
 * base (`strength` world units at height 1). Each instance gets its own phase.
 */
export function addWind<T extends Material>(m: T, strength: number): T {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTime;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWindTime;").replace(
      "#include <begin_vertex>",
      /* glsl */ `#include <begin_vertex>
      {
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;
        #endif
        float k = max(position.y, 0.0);
        float sway = sin(uWindTime * 1.6 + ph) * 0.7 + sin(uWindTime * 3.1 + ph * 1.7) * 0.3;
        transformed.x += sway * ${strength.toFixed(4)} * k * k;
        transformed.z += cos(uWindTime * 1.3 + ph) * ${(strength * 0.5).toFixed(4)} * k * k;
      }`,
    );
  };
  m.customProgramCacheKey = () => `wind${strength}`;
  return m;
}

function textured(map: Texture, normalMap: Texture, color = 0xffffff, roughness = 0.9, normalScale = 1): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map, normalMap, color, roughness, metalness: 0 });
  m.normalScale.set(normalScale, normalScale);
  return m;
}

export interface Materials {
  readonly bark: MeshStandardMaterial;
  readonly needles: MeshStandardMaterial;
  readonly needlesDepth: MeshDepthMaterial;
  readonly grass: MeshStandardMaterial;
  readonly wheat: MeshStandardMaterial;
  readonly plaster: MeshStandardMaterial;
  readonly stone: MeshStandardMaterial;
  readonly roof: MeshStandardMaterial;
  readonly thatch: MeshStandardMaterial;
  readonly wood: MeshStandardMaterial;
  readonly darkWood: MeshStandardMaterial;
  readonly glass: MeshStandardMaterial;
  readonly cloth: MeshStandardMaterial;
  readonly rock: MeshStandardMaterial;
  /** White, so instance colours show (villagers' family colours). */
  readonly tinted: MeshStandardMaterial;
  readonly skin: MeshStandardMaterial;
  readonly earth: MeshStandardMaterial;
  /** Echoes of buildings from an erased timeline. */
  readonly ghost: MeshBasicMaterial;
  /** Polished brass (the orrery, the clock), a lamp that glows, a clock face, awning cloth (tinted). */
  readonly brass: MeshStandardMaterial;
  readonly lamp: MeshBasicMaterial;
  readonly clockFace: MeshStandardMaterial;
  /** Flames: additive, so fire glows over whatever is behind it. */
  readonly flame: MeshBasicMaterial;
}

export function makeMaterials(tex: Textures): Materials {
  const needles = addWind(
    new MeshStandardMaterial({
      map: tex.needles,
      alphaMap: tex.needlesAlpha,
      alphaTest: 0.42,
      side: DoubleSide,
      roughness: 0.85,
      color: new Color(0.82, 0.95, 0.78),
    }),
    0.035,
  );
  const needlesDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, alphaMap: tex.needlesAlpha, alphaTest: 0.42 });
  return {
    bark: addWind(textured(tex.diff.bark, tex.nor.bark, 0xb8a898, 0.95), 0.012),
    needles,
    needlesDepth,
    grass: addWind(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.92 }), 0.5),
    wheat: addWind(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.8 }), 0.35),
    plaster: textured(tex.diff.plaster, tex.nor.plaster, 0xffffff, 0.95, 0.6),
    stone: textured(tex.diff.stone, tex.nor.stone, 0xf0ece6, 0.92),
    roof: textured(tex.diff.roof, tex.nor.roof, 0xffffff, 0.75),
    // The scanned thatch is grey and weathered; lift it towards fresh golden straw.
    thatch: (() => {
      const t = textured(tex.diff.thatch, tex.nor.thatch, 0xffffff, 0.98);
      t.color.setRGB(4.6, 3.4, 1.5);
      return t;
    })(),
    wood: textured(tex.diff.planks, tex.nor.planks, 0xd8c4a8, 0.85),
    darkWood: textured(tex.diff.planks, tex.nor.planks, 0x5e4635, 0.85),
    glass: new MeshStandardMaterial({ color: 0x1c2a33, roughness: 0.08, metalness: 0.4, envMapIntensity: 1.6 }),
    cloth: new MeshStandardMaterial({ color: 0xeee4cf, roughness: 0.95, side: DoubleSide }),
    rock: textured(tex.diff.rock, tex.nor.rock, 0xd8d4cc, 0.85, 1.4),
    tinted: new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    skin: new MeshStandardMaterial({ color: 0xe9b48f, roughness: 0.7 }),
    earth: textured(tex.diff.soil, tex.nor.soil, 0xc9b49a, 0.97),
    ghost: new MeshBasicMaterial({ color: 0x8fe3ff, transparent: true, opacity: 0.32, depthWrite: false, blending: AdditiveBlending }),
    brass: new MeshStandardMaterial({ color: 0xd0a648, roughness: 0.28, metalness: 0.9, envMapIntensity: 1.4 }),
    lamp: new MeshBasicMaterial({ color: 0xfff1b0 }),
    clockFace: new MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.6 }),
    flame: new MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.85, depthWrite: false, blending: AdditiveBlending }),
  };
}
