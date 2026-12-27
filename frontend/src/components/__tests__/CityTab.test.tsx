import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BuildCity, CityGenButton, CleanUp, MapSettings } from '../CityTab';
import { CITY_TOOL_HELP } from '../../utils/cityTools';

// The CITY tab's parts (2026-12-27). How AdminPanel wires them is in AdminPanel.test.tsx.
beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const button = (name: string | RegExp) => screen.getByRole('button', { name });

it('+ CITY_GEN is named by that alone and says what it makes', async () => {
  const onClick = vi.fn();
  render(<CityGenButton onClick={onClick} />);
  expect(button('+ CITY_GEN')).toHaveAccessibleDescription('Streets, water, bridges and buildings');
  await userEvent.click(button('+ CITY_GEN'));
  expect(onClick).toHaveBeenCalledTimes(1);
});

describe('BUILD_CITY', () => {
  const props = () => ({ onOpen: vi.fn(), planting: false, onPlanting: vi.fn(), trees: 5, onTrees: vi.fn(), signs: 3 });

  it('opens each tool, and each has its own ? beside it', async () => {
    const p = props();
    render(<BuildCity {...p} />);
    const tools = ['ADD_NEW_STRUCTURE', 'COMBINE_STRUCTURES', 'BLOCK_GEN', 'DRAW_ROADS', 'DRAW_WATER', 'MNG_DISTRICT', 'CUSTOM_SIGNS'] as const;
    for (const tool of tools) {
      const press = button(tool === 'CUSTOM_SIGNS' ? '+ CUSTOM_SIGNS (3)' : `+ ${tool}`);
      expect(within(press.parentElement!).getByRole('note')).toHaveAccessibleName(CITY_TOOL_HELP[tool]);
      await userEvent.click(press);
    }
    expect(p.onOpen.mock.calls.flat()).toEqual(tools);
    expect(within(button('PLANTING_TREES: OFF').parentElement!).getByRole('note')).toHaveAccessibleName(CITY_TOOL_HELP.PLANTING_TREES);
    expect(screen.getAllByRole('note')).toHaveLength(8);
    expect(button('BUILD_CITY')).toHaveTextContent('8 TOOLS');
  });

  it('trees: on and off, how many a click, and still said while the folder is shut', async () => {
    const p = props(), { rerender } = render(<BuildCity {...p} />);
    expect(screen.queryByRole('slider')).toBeNull();
    await userEvent.click(button('PLANTING_TREES: OFF'));
    rerender(<BuildCity {...p} planting />);
    fireEvent.change(screen.getByRole('slider', { name: /TREES_PER_CLICK: 5/ }), { target: { value: '12' } });
    await userEvent.click(button('PLANTING_TREES: ON'));
    expect([p.onPlanting.mock.calls.flat(), p.onTrees.mock.calls.flat()]).toEqual([[true, false], [12]]);
    await userEvent.click(button('BUILD_CITY'));
    expect(screen.queryByRole('slider')).toBeNull();
    expect(button('BUILD_CITY')).toHaveTextContent('PLANTING_TREES: ON');
  });
});

describe('MAP_SETTINGS', () => {
  const props = () => ({ scale: 5, onScale: vi.fn(async () => {}), onSidewalks: vi.fn(), onMeshLines: vi.fn(), onSignage: vi.fn(), onSignDensity: vi.fn(), onStreetLights: vi.fn() });

  it('says the scale and what is on, and passes on each box and the density', async () => {
    const p = props(), { rerender } = render(<MapSettings {...p} />);
    expect(button('MAP_SETTINGS')).toHaveTextContent('5 FT · 2 ON');
    for (const name of ['SIDEWALKS', 'SIGNAGE', 'STREET LIGHTS', 'MESH LINES']) await userEvent.click(screen.getByRole('checkbox', { name }));
    expect([p.onSidewalks, p.onSignage, p.onStreetLights, p.onMeshLines].map(f => f.mock.calls.flat())).toEqual([[false], [true], [false], [true]]);
    rerender(<MapSettings {...p} sidewalks={false} streetLights={false} signage signDensity={2} />);
    expect(button('MAP_SETTINGS')).toHaveTextContent('5 FT · SIGNAGE');
    fireEvent.change(screen.getByRole('slider', { name: 'SIGN_DENSITY: 2.0' }), { target: { value: '3.5' } });
    expect(p.onSignDensity).toHaveBeenCalledWith(3.5);
    rerender(<MapSettings {...p} sidewalks={false} streetLights={false} meshLines />);
    expect(button('MAP_SETTINGS')).toHaveTextContent('5 FT · MESH LINES');
  });

  it('the scale is typed or slid and changes at APPLY, 5 when it is no number', async () => {
    const p = props(), { rerender } = render(<MapSettings {...p} />);
    const box = () => screen.getByRole('spinbutton'), said = (n: string) => screen.getByText(`GLOBAL MAP SCALE (FT/UNIT): ${n}`);
    await userEvent.click(button('APPLY'));
    expect(p.onScale).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('slider', { name: /GLOBAL MAP SCALE/ }), { target: { value: '8' } });
    expect(box()).toHaveValue(8);
    fireEvent.change(box(), { target: { value: '7.5' } });
    said('7.5');
    expect(p.onScale).not.toHaveBeenCalled();
    await userEvent.click(button('APPLY'));
    expect(p.onScale).toHaveBeenLastCalledWith(7.5);
    // Then what the server has is what shows.
    rerender(<MapSettings {...p} scale={9} />);
    await waitFor(() => said('9'));
    fireEvent.change(box(), { target: { value: '' } });
    await userEvent.click(button('APPLY'));
    expect(p.onScale).toHaveBeenLastCalledWith(5);
  });
});

describe('CLEAN_UP', () => {
  const props = () => ({ selecting: false, onSelecting: vi.fn(), picked: 0, onDeletePicked: vi.fn(), onPurgeRoads: vi.fn(), onPurgeWater: vi.fn(), onClearMap: vi.fn() });

  it('starts shut, stays as it was left, and each button does its own thing', async () => {
    const p = props(), first = render(<CleanUp {...p} />);
    expect(screen.queryByText('PURGE_ROADS')).toBeNull();
    await userEvent.click(button('CLEAN_UP'));
    first.unmount();
    render(<CleanUp {...p} />);
    for (const name of ['BATCH_SELECT_DELETE', 'PURGE_ROADS', 'PURGE_ALL_WATER', 'CLEAR_MAP'] as const) {
      expect(within(button(name).parentElement!).getByRole('note')).toHaveAccessibleName(CITY_TOOL_HELP[name]);
      await userEvent.click(button(name));
    }
    expect([p.onSelecting, p.onPurgeRoads, p.onPurgeWater, p.onClearMap].map(f => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
    expect(p.onSelecting).toHaveBeenCalledWith(true);
    expect(screen.queryByText(/DELETE_SELECTED/)).toBeNull();
  });

  it('buildings picked: how many, deleted or let go, and said while shut; CLEAR_MAP waits for a map that is loading', async () => {
    const p = props(), { rerender } = render(<CleanUp {...p} selecting picked={2} />);
    expect(button('CLEAN_UP')).toHaveTextContent('2 SELECTED');
    await userEvent.click(button('CLEAN_UP'));
    await userEvent.click(button('DELETE_SELECTED (2)'));
    await userEvent.click(button('CANCEL_SELECTION'));
    expect(p.onDeletePicked).toHaveBeenCalledTimes(1);
    expect(p.onSelecting).toHaveBeenCalledWith(false);
    expect(button('CLEAR_MAP')).toBeEnabled();
    rerender(<CleanUp {...p} busy />);
    expect(button('CLEAR_MAP')).toBeDisabled();
    expect(button('CLEAN_UP')).not.toHaveTextContent('SELECTED');
  });
});
