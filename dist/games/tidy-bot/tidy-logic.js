const SHOP_LIMIT = 11.3;
const CLEANER_RADIUS = 0.38;
const PLAYER_SPEED = 4.2;

export function moveCleaner(position, direction, deltaSeconds, shelves) {
  const length = Math.hypot(direction.x, direction.z);
  if (!length) return { ...position };

  const dx = direction.x / length * PLAYER_SPEED * deltaSeconds;
  const dz = direction.z / length * PLAYER_SPEED * deltaSeconds;
  let x = Math.max(-SHOP_LIMIT, Math.min(SHOP_LIMIT, position.x + dx));
  let z = Math.max(-SHOP_LIMIT, Math.min(SHOP_LIMIT, position.z + dz));

  if (shelves.some(shelf =>
    x > shelf.x - shelf.width / 2 - CLEANER_RADIUS &&
    x < shelf.x + shelf.width / 2 + CLEANER_RADIUS &&
    position.z > shelf.z - shelf.depth / 2 - CLEANER_RADIUS &&
    position.z < shelf.z + shelf.depth / 2 + CLEANER_RADIUS
  )) x = position.x;

  if (shelves.some(shelf =>
    x > shelf.x - shelf.width / 2 - CLEANER_RADIUS &&
    x < shelf.x + shelf.width / 2 + CLEANER_RADIUS &&
    z > shelf.z - shelf.depth / 2 - CLEANER_RADIUS &&
    z < shelf.z + shelf.depth / 2 + CLEANER_RADIUS
  )) z = position.z;

  return { x, z };
}

export function cleanNearbySpots(position, spots, radius = 0.7) {
  let cleanedNow = 0;
  for (const spot of spots) {
    if (spot.cleaned || Math.hypot(spot.x - position.x, spot.z - position.z) > radius) continue;
    spot.cleaned = true;
    cleanedNow++;
  }
  return cleanedNow;
}
