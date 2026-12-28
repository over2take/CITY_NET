import { describe, it, expect } from 'vitest';
import { npcInitiativePortrait } from '../npcPortrait';

/** The tracker goes to every player, so a face the GM silhouetted never enters it. */
describe('npcInitiativePortrait', () => {
  const FACE = '/uploads/headshots/face.png';
  const CROP = '{"x":0.5}';

  it('keeps a portrait that is not silhouetted', () => {
    for (const off of [0, '0', null, undefined]) expect(npcInitiativePortrait(FACE, off)).toEqual({ portraitUrl: FACE });
    expect(npcInitiativePortrait(FACE, 0, CROP)).toEqual({ portraitUrl: FACE, portraitCrop: CROP });
  });

  it('drops a silhouetted one, its cut-out picture with it, so the row draws its NPC marker', () => {
    for (const on of [1, '1']) expect(npcInitiativePortrait(FACE, on, CROP)).toEqual({});
  });

  it('has nothing to give without a portrait', () => {
    expect(npcInitiativePortrait(null, 0, CROP)).toEqual({});
    expect(npcInitiativePortrait(undefined, 0)).toEqual({});
  });
});
