import type { DecorationPack } from "./catalog.js";
export interface ArtworkLayers {
  readonly base: string;
  readonly detail: string;
}
export declare const packs: readonly DecorationPack[];
export declare function artworkURL(id: string): string | undefined;
export declare function artworkLayers(id: string): ArtworkLayers | undefined;
export declare function artworkSceneLayers(id: string): Readonly<Record<string, string>> | undefined;
