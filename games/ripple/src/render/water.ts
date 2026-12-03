import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  type IUniform,
} from "three";
import type { HeightField } from "./heightfield";

const DEPTH_RANGE = 2.2;
const DEPTH_TEXELS = 160;
const RIVER_WIDTH = 0.62;

/** Shared look of all water: waves, sky reflection, sun glints, depth colour and shore foam. */
function waterMaterial(uniforms: Record<string, IUniform>, kind: "ocean" | "river" | "pond"): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    defines: kind === "river" ? { RIVER: 1 } : kind === "pond" ? { RIVER: 1, POND: 1 } : {},
    vertexShader: /* glsl */ `
      attribute float aS;
      varying vec3 vW;
      varying vec2 vUv;
      varying float vS;
      void main() {
        vUv = uv;
        vS = aS;
        vec4 local = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
        #endif
        vec4 w = modelMatrix * local;
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir, uSunColor, uSkyTop, uSkyHorizon, uDeep, uShallow, uFogColor;
      uniform sampler2D tDepth;
      uniform vec2 uDepthMin, uDepthSize;
      uniform float uFogNear, uFogFar;
      varying vec3 vW;
      varying vec2 vUv;
      varying float vS;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      // Height of the wave field (sum of travelling waves plus noise ripples).
      float waves(vec2 p, float t) {
        float h = 0.0;
        h += sin(dot(p, vec2(0.8, 0.6)) * 1.3 + t * 1.1) * 0.5;
        h += sin(dot(p, vec2(-0.5, 0.9)) * 2.1 + t * 1.6) * 0.25;
        h += sin(dot(p, vec2(0.95, -0.3)) * 3.7 + t * 2.3) * 0.12;
        h += (vnoise(p * 4.0 + t * 0.6) + vnoise(p * 7.3 - t * 0.9) - 1.0) * 0.18;
        return h;
      }
      void main() {
        vec2 p = vW.xz;
        float t = uTime;
        #if defined(RIVER) && !defined(POND)
          // The river flows along its length: ripples scroll with it.
          p = vec2(vUv.x * 2.0, vUv.y * 0.9 - t * 0.55);
        #endif
        float e = 0.05;
        float h0 = waves(p, t);
        vec3 n = normalize(vec3(-(waves(p + vec2(e, 0.0), t) - h0) / e * 0.06, 1.0, -(waves(p + vec2(0.0, e), t) - h0) / e * 0.06));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, n);
        float fres = 0.02 + 0.6 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 sky = mix(uSkyHorizon, uSkyTop, clamp(R.y * 1.6, 0.0, 1.0));
        float spec = pow(max(dot(R, uSunDir), 0.0), 420.0) * 1.3 + pow(max(dot(R, uSunDir), 0.0), 40.0) * 0.12;
        float depth = 1.0;
        float foam = 0.0;
        #ifdef RIVER
          depth = 0.22;
        #else
          depth = texture2D(tDepth, (vW.xz - uDepthMin) / uDepthSize).r;
          // Surf: foam bands that lap at the shore.
          float shore = 1.0 - smoothstep(0.0, 0.1, depth);
          float bands = smoothstep(0.55, 1.0, sin(depth * 60.0 - t * 2.2 + vnoise(p * 3.0) * 4.0) * 0.5 + 0.5);
          foam = shore * (0.55 + 0.45 * bands) * smoothstep(0.35, 0.7, vnoise(p * 6.0 + t * 0.4) + 0.3);
        #endif
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 0.6, depth));
        vec3 col = mix(body, sky, fres) + uSunColor * spec;
        col = mix(col, vec3(0.95, 0.97, 1.0), foam);
        float alpha = mix(0.35, 0.93, smoothstep(0.0, 0.35, depth));
        alpha = max(alpha, fres * 0.9);
        alpha = max(alpha, foam);
        #ifdef POND
          alpha = 0.85 * smoothstep(1.0, 0.75, length(vUv - 0.5) * 2.0);
        #elif defined(RIVER)
          float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          // Fade out where the river meets the sea, so the two waters blend.
          alpha = mix(0.0, 0.82, edge) * (1.0 - smoothstep(0.86, 0.98, vS));
        #endif
        float fog = smoothstep(uFogNear, uFogFar, length(cameraPosition - vW));
        col = mix(col, uFogColor, fog);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Ocean around the island, the river ribbon, and pond pools. */
export class Water {
  readonly ocean: Mesh;
  readonly river: Mesh | null;
  readonly uniforms: Record<string, IUniform>;
  readonly pondMaterial: ShaderMaterial;

  constructor(field: HeightField, sunDir: Vector3, center: Vector2, extent: number) {
    // Depth below sea level around the island, for colour, transparency and surf.
    const size = extent * 2;
    const min = new Vector2(center.x - extent, center.y - extent);
    const data = new Uint8Array(DEPTH_TEXELS * DEPTH_TEXELS);
    for (let j = 0; j < DEPTH_TEXELS; j++) {
      for (let i = 0; i < DEPTH_TEXELS; i++) {
        const x = min.x + ((i + 0.5) / DEPTH_TEXELS) * size;
        const z = min.y + ((j + 0.5) / DEPTH_TEXELS) * size;
        const d = Math.max(0, -field.height(x, z)) / DEPTH_RANGE;
        data[j * DEPTH_TEXELS + i] = Math.round(Math.min(1, d) * 255);
      }
    }
    const depthTex = new DataTexture(data, DEPTH_TEXELS, DEPTH_TEXELS, RedFormat, UnsignedByteType);
    depthTex.magFilter = LinearFilter;
    depthTex.minFilter = LinearFilter;
    depthTex.needsUpdate = true;

    const base = {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uSunColor: { value: new Color(1.0, 0.92, 0.78) },
      uSkyTop: { value: new Color(0.25, 0.47, 0.75) },
      uSkyHorizon: { value: new Color(0.42, 0.58, 0.72) },
      uDeep: { value: new Color(0.02, 0.17, 0.27) },
      uShallow: { value: new Color(0.12, 0.5, 0.52) },
      uFogColor: { value: new Color(0.7, 0.8, 0.88) },
      uFogNear: { value: 45 },
      uFogFar: { value: 140 },
      tDepth: { value: depthTex },
      uDepthMin: { value: min },
      uDepthSize: { value: new Vector2(size, size) },
    };
    this.uniforms = base;
    // Rivers and ponds share time, sun and sky with the sea, but have their own shallow colour.
    const fresh = { ...base, uShallow: { value: new Color(0.16, 0.42, 0.42) } };

    const oceanGeo = new PlaneGeometry(400, 400, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    this.ocean = new Mesh(oceanGeo, waterMaterial(base, "ocean"));
    this.ocean.renderOrder = 2;

    this.river = field.river ? new Mesh(riverGeometry(field), waterMaterial(fresh, "river")) : null;
    if (this.river) this.river.renderOrder = 3;
    this.pondMaterial = waterMaterial(fresh, "pond");
  }

  setTime(t: number): void {
    const u = this.uniforms.uTime;
    if (u) u.value = t;
  }
}

/** A ribbon following the river curve at its water level, widening towards the sea. */
function riverGeometry(field: HeightField): BufferGeometry {
  const curve = field.river;
  if (!curve) return new BufferGeometry();
  const segments = 160;
  const pos: number[] = [];
  const uv: number[] = [];
  const along: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k <= segments; k++) {
    const s = k / segments;
    const p = curve.getPoint(s);
    const tan = curve.getTangent(s);
    const side = new Vector3(-tan.z, 0, tan.x).normalize();
    const w = RIVER_WIDTH * (0.55 + 0.6 * s);
    const y = field.levelAt(s);
    for (const sgn of [-1, 1]) {
      pos.push(p.x + side.x * w * sgn, y, p.z + side.z * w * sgn);
      uv.push(sgn < 0 ? 0 : 1, s * curve.getLength());
      along.push(s);
    }
    if (k < segments) {
      const a = k * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("aS", new BufferAttribute(new Float32Array(along), 1));
  g.setIndex(idx);
  return g;
}
