import { afterEach, describe, expect, it, vi } from 'vitest';
import { askToClear, clearMap, mapUnsaved } from '../clearMap';

const w = window as { hasUnsavedChanges?: boolean };
afterEach(() => { vi.unstubAllGlobals(); delete w.hasUnsavedChanges; });

describe('emptying the map', () => {
  it('asks once, and about what is not saved before that; nothing goes until the last yes', () => {
    for (const [unsaved, questions] of [[false, ['CLEAR_ACTIVE_MAP?/PURGE_MAP']], [true, ['UNSAVED_CHANGES_DETECTED. PROCEED_WITH_NEW_MAP?/PROCEED', 'CLEAR_ACTIVE_MAP?/PURGE_MAP']]] as const) {
      const asked: string[] = [], clear = vi.fn();
      let yes = () => {};
      askToClear(unsaved, (question, button, go) => { asked.push(`${question}/${button}`); yes = go; }, clear);
      for (let i = 0; i < questions.length; i++) { expect(clear).not.toHaveBeenCalled(); yes(); }
      expect(asked).toEqual(questions);
      expect(clear).toHaveBeenCalledTimes(1);
    }
  });

  it('knows whether something is not saved', () => {
    expect(mapUnsaved()).toBe(false);
    w.hasUnsavedChanges = true;
    expect(mapUnsaved()).toBe(true);
  });

  it('says whether the server did it, and only then that nothing is unsaved', async () => {
    const cleared = vi.fn();
    window.addEventListener('clearUnsavedChanges', cleared);
    const say = vi.spyOn(console, 'error').mockImplementation(() => {});
    const answer = vi.fn();
    vi.stubGlobal('fetch', answer);
    answer.mockResolvedValueOnce({ ok: false });
    expect(await clearMap('gm')).toBe(false);
    answer.mockRejectedValueOnce(new Error('gone'));
    expect(await clearMap('gm')).toBe(false);
    expect(cleared).not.toHaveBeenCalled();
    answer.mockResolvedValueOnce({ ok: true });
    expect(await clearMap('gm')).toBe(true);
    expect(cleared).toHaveBeenCalledTimes(1);
    expect(answer).toHaveBeenLastCalledWith('/api/maps/clear', { method: 'POST', headers: { Authorization: 'Bearer gm' } });
    window.removeEventListener('clearUnsavedChanges', cleared);
    say.mockRestore();
  });
});
