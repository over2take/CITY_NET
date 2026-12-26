import * as THREE from 'three';
import { openPicture } from './cutPicture';
import { artKey, type SignArt } from './signArt';
import { cellOf, SHEET } from './sheet';

/** The shared image with the GM's own pictures in their places. It is only made once there are some: a map without any uses the app's image as it is. */
export class DressedSheet {
  private canvas?: HTMLCanvasElement;
  private g?: CanvasRenderingContext2D;
  private texture?: THREE.Texture;
  private readonly hung = new Map<string, string>();
  private readonly base: THREE.Texture;
  private readonly ready: (texture: THREE.Texture) => THREE.Texture;

  constructor(base: THREE.Texture, ready: (texture: THREE.Texture) => THREE.Texture) {
    this.base = base;
    this.ready = ready;
  }

  /** The image to draw with and the pictures that are on it. One that can't be had is left out, and that sign keeps the app's. Undefined when
   * newer ones were asked for in the meantime. */
  async wear(art: SignArt[], still: () => boolean): Promise<{ sheet: THREE.Texture; art: SignArt[] } | undefined> {
    const fresh = art.filter(a => this.hung.get(artKey(a)) !== a.url), opened = new Map((await Promise.all(fresh.map(a => openPicture(a.url).then(p => [artKey(a), p] as const, () => undefined)))).filter(p => p !== undefined));
    if (!still()) return undefined;
    const here = art.filter(a => opened.has(artKey(a)) || this.hung.get(artKey(a)) === a.url), wanted = new Set(here.map(artKey));
    if (!this.canvas) {
      if (!here.length) return { sheet: this.base, art: [] };
      this.canvas = document.createElement('canvas');
      this.canvas.width = SHEET.width;
      this.canvas.height = SHEET.height;
      this.g = this.canvas.getContext('2d') ?? undefined;
      if (!this.g) { this.canvas = undefined; return { sheet: this.base, art: [] }; }
      this.g.drawImage(this.base.image as CanvasImageSource, 0, 0);
      this.texture = this.ready(new THREE.CanvasTexture(this.canvas));
    }
    const place = (key: string, picture?: CanvasImageSource) => {
      const [kind, cell] = key.split(':'), { x, y, width, height } = cellOf(kind as SignArt['kind'], Number(cell));
      this.g!.clearRect(x, y, width, height);
      if (picture) this.g!.drawImage(picture, x, y, width, height);
      else this.g!.drawImage(this.base.image as CanvasImageSource, x, y, width, height, x, y, width, height);
      this.texture!.needsUpdate = true;
    };
    for (const key of this.hung.keys()) if (!wanted.has(key)) { place(key); this.hung.delete(key); }
    for (const a of here) {
      const picture = opened.get(artKey(a));
      if (picture) { place(artKey(a), picture); this.hung.set(artKey(a), a.url); }
    }
    return { sheet: this.texture!, art: here };
  }

  dispose() {
    this.texture?.dispose();
    // A canvas this big is given back at once, not whenever the browser gets to it.
    if (this.canvas) this.canvas.width = this.canvas.height = 0;
    this.canvas = this.g = this.texture = undefined;
    this.hung.clear();
  }
}
