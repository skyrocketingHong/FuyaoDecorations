import type { DecorationPack } from "./catalog.js";
export interface ArtworkLayers {
  readonly base: string;
  readonly detail: string;
}
/** Transparent plates along the edges of the host. An effect ships only the sides it has artwork for. */
export interface ArtworkFrameLayers {
  readonly top?: string;
  readonly left?: string;
  readonly right?: string;
  readonly bottom?: string;
}
export declare const packs: readonly DecorationPack[];
export declare function artworkURL(id: string): string | undefined;
export declare function artworkLayers(id: string): ArtworkLayers | undefined;
export declare function artworkSceneLayers(id: string): Readonly<Record<string, string>> | undefined;
export declare function artworkFrameLayers(id: string): ArtworkFrameLayers | undefined;
