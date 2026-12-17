export type Box = { x: number; y: number; width: number; height: number };

/**
 * A Pixi hit area made of several boxes. Pixi prunes a container's children when the point is
 * outside the container's own `hitArea`, so an event whose hit area is its first cell cannot reach
 * a child that lies further right. Adding the child's box to the hit area lets the pointer reach it.
 * Edges follow Pixi's Rectangle: left and top are inside, right and bottom are not.
 */
export function unionHitArea(boxes: readonly Box[]): { contains(x: number, y: number): boolean } {
  return {
    contains: (x, y) =>
      boxes.some((b) => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height),
  };
}
