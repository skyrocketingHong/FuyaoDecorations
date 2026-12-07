export type DecorationCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const cornerChoices: Record<DecorationCorner, readonly DecorationCorner[]> = {
  "top-left": ["top-left", "top-right", "bottom-left", "bottom-right"],
  "top-right": ["top-right", "top-left", "bottom-right", "bottom-left"],
  "bottom-left": ["bottom-left", "bottom-right", "top-left", "top-right"],
  "bottom-right": ["bottom-right", "bottom-left", "top-right", "top-left"],
};

const artworkCorners = new Map<string, DecorationCorner>([
  ["fireworks", "top-right"], ["willow-rain", "top-right"],
  ["osmanthus-moon", "top-right"], ["magpie-bridge", "top-right"],
  ["lantern-court", "top-left"], ["vermilion-tower", "bottom-left"],
  ["dragon-regatta", "bottom-right"], ["harbour-shift", "bottom-right"],
  ["chrysanthemum-ridge", "bottom-right"], ["winter-village", "bottom-right"],
]);

const solarArtwork = new Set([
  "lichun", "yushui", "jingzhe", "chunfen", "qingming", "guyu", "lixia", "xiaoman",
  "mangzhong", "xiazhi", "xiaoshu", "dashu", "liqiu", "chushu", "bailu", "qiufen",
  "hanlu", "shuangjiang", "lidong", "xiaoxue", "daxue", "dongzhi", "xiaohan", "dahan",
]);

export function preferredDecorationCorner(id: string): DecorationCorner | undefined {
  if (id.startsWith("solar-") && solarArtwork.has(id.slice("solar-".length))) return "bottom-right";
  return artworkCorners.get(id);
}

export function shouldMirrorDecoration(id: string): boolean {
  return preferredDecorationCorner(id) !== undefined;
}

export function isOppositeDecorationSide(preferred: DecorationCorner, assigned: DecorationCorner): boolean {
  return preferred.endsWith("left") !== assigned.endsWith("left");
}

interface CornerRequest<T> {
  key: T;
  preferred: DecorationCorner;
  corners?: readonly DecorationCorner[];
}

/** Keep still-valid assignments, then fill free corners in request order. */
export function allocateDecorationCorners<T>(
  items: readonly CornerRequest<T>[], previous: ReadonlyMap<T, DecorationCorner>,
): Map<T, DecorationCorner> {
  const assigned = new Map<T, DecorationCorner>();
  const occupied = new Set<DecorationCorner>();
  for (const { key, preferred, corners = cornerChoices[preferred] } of items) {
    const corner = previous.get(key);
    if (corner && corners.includes(corner) && !occupied.has(corner)) {
      assigned.set(key, corner);
      occupied.add(corner);
    }
  }
  for (const { key, preferred, corners = cornerChoices[preferred] } of items) {
    if (assigned.has(key)) continue;
    const corner = corners.find(candidate => !occupied.has(candidate));
    if (corner) {
      assigned.set(key, corner);
      occupied.add(corner);
    }
  }
  return assigned;
}
