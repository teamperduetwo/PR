import { FileLoader, NoColorSpace, SRGBColorSpace, TextureLoader } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const ROOT = 'assets/';

/** Files shared by every piece. Each path is fetched and decoded once. */
export class AssetStore {
  constructor(renderer) {
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    this.cache = new Map();
    this.gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    this.textureLoader = new TextureLoader();
  }

  /**
   * A view of the store for one piece, which reports that piece's progress (0 to 1).
   * Paths are relative to public/assets/.
   */
  forPiece(onProgress) {
    let requested = 0;
    let done = 0;
    const track = (promise) => {
      requested += 1;
      return promise.then((value) => {
        done += 1;
        onProgress(done / requested);
        return value;
      });
    };
    return {
      gltf: (path) => track(this.#once('gltf', path, () => this.gltfLoader.loadAsync(ROOT + path))),
      texture: (path, { srgb = false } = {}) =>
        track(this.#once(srgb ? 'srgb' : 'linear', path, () => this.#texture(path, srgb))),
      json: (path) => track(this.#once('json', path, () => this.#file(path, 'json'))),
      binary: (path) => track(this.#once('binary', path, () => this.#file(path, 'arraybuffer'))),
      url: (path) => ROOT + path,
    };
  }

  /** Brings a file into the browser's cache. Nothing is decoded yet. */
  prefetch(path) {
    fetch(ROOT + path, { priority: 'low' }).then((response) => response.arrayBuffer()).catch(() => {});
  }

  #once(kind, path, load) {
    const key = `${kind}:${path}`;
    if (!this.cache.has(key)) this.cache.set(key, load());
    return this.cache.get(key);
  }

  async #texture(path, srgb) {
    const texture = await this.textureLoader.loadAsync(ROOT + path);
    texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    texture.anisotropy = Math.min(8, this.maxAnisotropy);
    return texture;
  }

  #file(path, responseType) {
    return new FileLoader().setResponseType(responseType).loadAsync(ROOT + path);
  }
}
