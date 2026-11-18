import data from './data/rooms.json';

type RoomJson = { cam: number | null; neighbors: string[]; distToSecurity: number };
const raw = data.rooms as Record<string, RoomJson>;

/** Room names in rooms.json order. Index 0..5 = cameras 1..6, 6 = security. */
export const ROOM_NAMES = Object.keys(raw);
export const ROOM_COUNT = ROOM_NAMES.length;
export const SECURITY = ROOM_NAMES.indexOf('security');

const index = (name: string): number => {
  const i = ROOM_NAMES.indexOf(name);
  if (i < 0) throw new Error(`rooms.json: unknown room "${name}"`);
  return i;
};

export const NEIGHBORS: number[][] = ROOM_NAMES.map((n) => raw[n].neighbors.map(index));
export const DIST_TO_SECURITY: number[] = ROOM_NAMES.map((n) => raw[n].distToSecurity);
export const roomIndex = index;

/** Neighbours strictly closer to Security (the "step toward Security" moves). */
export const CLOSER: number[][] = NEIGHBORS.map((nb, r) =>
  nb.filter((n) => DIST_TO_SECURITY[n] < DIST_TO_SECURITY[r]),
);
