import { LoadingManager, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture, type WebGLRenderer } from "three";

/** CC0 textures from Poly Haven (see CREDITS.md and public/textures/SOURCES.json). */
export const TEXTURE_SETS = ["grass", "sand", "rock", "soil", "forestfloor", "roof", "thatch", "plaster", "stone", "planks", "bark"] as const;
export type TextureSet = (typeof TEXTURE_SETS)[number];

export interface Textures {
  readonly diff: Readonly<Record<TextureSet, Texture>>;
  readonly nor: Readonly<Record<TextureSet, Texture>>;
  readonly needles: Texture;
  readonly needlesAlpha: Texture;
  /** Resolves when every texture has loaded or failed (failures keep flat colours). */
  readonly ready: Promise<void>;
}

/** Start loading every texture. The returned objects are usable at once and fill in when loaded. */
export function loadTextures(renderer: WebGLRenderer, base = "./textures/"): Textures {
  let resolve: () => void = () => undefined;
  const ready = new Promise<void>((r) => (resolve = r));
  const manager = new LoadingManager(() => resolve(), undefined, (url) => console.warn(`[render] texture failed: ${url}`));
  const loader = new TextureLoader(manager);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const fallback = new TextureLoader();
  const load = (file: string, color: boolean) => {
    const url = base + file;
    // Some hosts (sandboxed previews) refuse images by URL but allow blob: images: retry that way.
    const t = loader.load(url, undefined, undefined, () => {
      fetch(url)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((blob) => {
          const blobUrl = URL.createObjectURL(blob);
          fallback.load(blobUrl, (loaded) => {
            t.image = loaded.image;
            t.needsUpdate = true;
            URL.revokeObjectURL(blobUrl);
          });
        })
        .catch((error: unknown) => console.warn(`[render] texture fallback failed: ${url}`, error));
    });
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.anisotropy = aniso;
    if (color) t.colorSpace = SRGBColorSpace;
    return t;
  };
  const diff = {} as Record<TextureSet, Texture>;
  const nor = {} as Record<TextureSet, Texture>;
  for (const s of TEXTURE_SETS) {
    diff[s] = load(`${s}_diff.jpg`, true);
    nor[s] = load(`${s}_nor.jpg`, false);
  }
  const needles = load("needles_diff.jpg", true);
  const needlesAlpha = load("needles_alpha.jpg", false);
  // If nothing is ever requested (no network at all), still settle.
  manager.onError = (url) => console.warn(`[render] texture failed: ${url}`);
  return { diff, nor, needles, needlesAlpha, ready };
}
