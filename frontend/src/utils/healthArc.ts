import { discOf } from './photoDisc';

// Where a token's health is drawn: an arc right outside its edge, and any temporary health in a thinner one outside that. As far from every token and
// as wide on it, a photo or a shape, large or small (the user, 2026-12-27). Pure.

/** From the token's edge out, in the radius of a photo token's ring. */
const HEALTH = [0.05, 0.23] as const;
const TEMP = [0.26, 0.36] as const;

/** Each arc's inner and outer edge round a token reaching `reach` from its middle, and the `side` of the square they are drawn in, in the map's units. */
export const healthArc = (isBattleMap: boolean, reach: number) => {
  const round = ([a, b]: readonly [number, number]) => [reach + a * discOf(isBattleMap), reach + b * discOf(isBattleMap)] as const;
  const [health, temp] = [round(HEALTH), round(TEMP)];
  return { health, temp, side: temp[1] * 2.1 };
};
