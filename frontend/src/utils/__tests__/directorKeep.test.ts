import { describe, it, expect, vi, afterEach } from 'vitest';
import { isDirecting, keepDirector, keptDirector } from '../directorKeep';
import { DEFAULT_DIRECTOR_STATE, type DirectorState } from '../../types';

/** The stream's settings through a reload of the GM's page (2026-12-24). */

const set: DirectorState = {
  cameraMode: 'mirror', letterbox: true, sceneTitle: 'NIGHT MARKET', visibility: { showHealthBars: false, showPlayerNames: true, showRoads: true },
  target: { pos: [1, 2, 3], lookAt: [4, 5, 6] }, battleMap: { locationId: 7, floorIndex: 1 }, selectedLocationId: 9, selectedBridgeId: 4,
};

describe('the stream\'s settings', () => {
  afterEach(() => vi.restoreAllMocks());

  it('are the usual in a new tab, which has set nothing', () => expect([keptDirector(), isDirecting()]).toEqual([DEFAULT_DIRECTOR_STATE, false]));

  it('come back after a reload, but not where the feed was, which the GM has left', () => {
    keepDirector(set);
    expect(isDirecting()).toBe(true);
    expect(keptDirector()).toEqual({ ...set, target: null, battleMap: null, selectedLocationId: null, selectedBridgeId: null });
  });

  it('are the usual where what was kept makes no sense, or storage is refused', () => {
    for (const bad of ['{', 'null', '{"cameraMode":"upside-down","letterbox":"yes","sceneTitle":4}']) {
      sessionStorage.setItem('citynet_director', bad);
      expect(keptDirector(), bad).toEqual(DEFAULT_DIRECTOR_STATE);
    }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('refused'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('refused'); });
    expect(() => keepDirector(set)).not.toThrow();
    expect([keptDirector(), isDirecting()]).toEqual([DEFAULT_DIRECTOR_STATE, false]);
  });
});
