import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CityGenerator, type CityGeneratorProps } from '../CityGenerator';
import { alleyDefaults } from '../../cityGen/v2/blocks/alleyDetails';
import { resolveDetails } from '../../cityGen/v2/details/detailSettings';
import type { CityDetails } from '../../cityGen/types';
import { SHAPES } from '../../utils/rampShapes';

// CITY_GENERATOR's pages by themselves (docs/mockups/city-menu.html, all A). What they do to a city is in AdminPanel.test.tsx.

afterEach(cleanup);
const props = (over: Partial<CityGeneratorProps> = {}): CityGeneratorProps => ({
  layout: 'METROPOLIS', onLayout: vi.fn(), zoning: 'MIXED', onZoning: vi.fn(), mode: 'rect', onMode: vi.fn(),
  bounds: { min: { x: -100, z: -50 }, max: { x: 100, z: 50 } }, onBounds: vi.fn(), trail: [], onClearTrail: vi.fn(),
  seed: '', onSeed: vi.fn(), roads: true, onRoads: vi.fn(), neighborhoods: 'off', onNeighborhoods: vi.fn(), bridges: 'normal', onBridges: vi.fn(), overpasses: true, onOverpasses: vi.fn(),
  ramps: SHAPES, onRamps: vi.fn(),
  roundabouts: 'off', onRoundabouts: vi.fn(), water: 'NONE', onWater: vi.fn(), ponds: false, onPonds: vi.fn(),
  details: {}, active: resolveDetails({ layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false }), updateDetails: vi.fn(),
  onLocate: vi.fn(), steps: [], busy: false, changed: false, lookingAround: false, onLookAround: vi.fn(), onUndo: vi.fn(), undoing: false,
  onGenerate: vi.fn(), onRegenerate: vi.fn(), onClose: vi.fn(), ...over,
});
const tab = (name: string) => screen.getByRole('tab', { name });
const chosen = () => screen.getAllByRole('tab', { selected: true }).map(t => t.textContent).join();
const press = (setting: string, to: string) => fireEvent.click(within(screen.getByRole('group', { name: setting })).getByRole('button', { name: to }));
const report = { seed: 5137, rows: [{ label: 'Alleys', sites: [{ x: 1, z: 2 }, { x: 3, z: 4 }] }, { label: 'Overpass', sites: [], hint: 'No room.' }] };

describe('the pages', () => {
  it('each setting stands on one page, and tells what was picked', () => {
    const p = props();
    render(<CityGenerator {...p} />);
    expect(screen.queryByRole('group', { name: 'ROADS' })).toBeNull();
    press('AREA', 'DRAW_AREA');
    fireEvent.click(tab('STREETS'));
    expect(screen.queryByRole('group', { name: 'ZONING' })).toBeNull();
    press('ROADS', 'OFF'); press('NEIGHBORHOODS', 'MANY'); press('BRIDGES', 'HEAVY'); press('OVERPASSES', 'OFF'); press('ROUNDABOUTS', 'SPARSE'); press('WATER', 'LAKE'); press('PARK_PONDS', 'ON');
    expect([p.onMode, p.onRoads, p.onNeighborhoods, p.onBridges, p.onOverpasses, p.onRoundabouts, p.onWater, p.onPonds].map(f => vi.mocked(f as (v: unknown) => void).mock.calls))
      .toEqual([['draw'], [false], ['many'], ['heavy'], [false], ['sparse'], ['LAKE'], [true]].map(call => [call]));
  });

  it('offers neighborhoods for the 2.0 layouts, and says when an area has no room for them', () => {
    const big = { min: { x: -150, z: -150 }, max: { x: 150, z: 150 } }, row = (name: string) => within(screen.getByRole('group', { name }));
    const { rerender } = render(<CityGenerator {...props({ neighborhoods: 'normal', bounds: big })} />);
    fireEvent.click(tab('STREETS'));
    expect(row('NEIGHBORHOODS').getAllByRole('button', { name: /^(OFF|FEW|NORMAL|MANY)$/ }).map(b => [b.textContent, b.getAttribute('aria-pressed')]))
      .toEqual([['OFF', 'false'], ['FEW', 'false'], ['NORMAL', 'true'], ['MANY', 'false']]);
    expect(screen.queryByText(/TOO SMALL/)).toBeNull();
    // OVERPASSES goes with them.
    const overpasses = () => { for (const name of ['OFF', 'ON']) expect(row('OVERPASSES').getByRole('button', { name })).toBeEnabled(); expect(row('OVERPASSES').getByRole('button', { name: 'ON' })).toHaveAttribute('aria-pressed', 'true'); };
    overpasses();
    // In a small area it is an ordinary city.
    rerender(<CityGenerator {...props({ neighborhoods: 'normal' })} />);
    expect(row('NEIGHBORHOODS').getByText(/^THIS AREA IS TOO SMALL.* 280 × 280$/)).toBeInTheDocument();
    overpasses();
    // By the area drawn by hand too.
    const trail = [[-150, -150], [150, -150], [150, 150], [-150, 150]].map(([x, z]) => ({ x, z }));
    rerender(<CityGenerator {...props({ neighborhoods: 'normal', mode: 'draw', trail })} />);
    expect(screen.queryByText(/TOO SMALL/)).toBeNull();
    rerender(<CityGenerator {...props({ neighborhoods: 'normal', layout: 'RING', bounds: big })} />);
    expect(screen.queryByRole('group', { name: 'NEIGHBORHOODS' })).toBeNull();
  });

  it('keeps the shapes of the ramps behind a cog, each with its picture, and says in a line which are ticked', () => {
    const p = props(), { rerender } = render(<CityGenerator {...p} />), row = () => within(screen.getByRole('group', { name: 'OVERPASSES' }));
    fireEvent.click(tab('STREETS'));
    expect(row().getByText('RAMPS: ALL 5 SHAPES')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    const cog = () => screen.getByRole('button', { name: 'Details of OVERPASSES' });
    expect(cog()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(cog());
    expect(cog()).toHaveAttribute('aria-expanded', 'true');
    const ticks = screen.getAllByRole('checkbox');
    expect(ticks.map(t => (t as HTMLInputElement).checked)).toEqual([true, true, true, true, true]);
    expect(ticks.map(t => t.parentElement!.querySelectorAll('polyline').length)).toEqual([4, 6, 8, 2, 4]);
    fireEvent.click(screen.getByRole('checkbox', { name: /^CLOVERLEAF Eight ramps/ }));
    expect(p.onRamps).toHaveBeenLastCalledWith(['DIAMOND', 'TWO LOOPS', 'NEAR SIDE', 'TRUMPET']);
    // Always in the same order, however they are ticked.
    rerender(<CityGenerator {...p} ramps={['TRUMPET']} />);
    expect(row().getByText('RAMPS: TRUMPET')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /^DIAMOND/ }));
    expect(p.onRamps).toHaveBeenLastCalledWith(['DIAMOND', 'TRUMPET']);
    rerender(<CityGenerator {...p} ramps={[]} />);
    expect(row().getByText('NO RAMPS TICKED: THE HIGHWAY GETS NONE')).toBeInTheDocument();
    // Nothing to set while there is no highway to be.
    for (const off of [{ overpasses: false }, { roads: false }]) {
      rerender(<CityGenerator {...p} {...off} />);
      expect(screen.queryByRole('checkbox')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Details of OVERPASSES' })).toBeNull();
      expect(row().queryByText(/RAMPS/)).toBeNull();
    }
    rerender(<CityGenerator {...p} />);
    fireEvent.click(cog());
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('goes to PLAN when the page it was on is gone with the layout', () => {
    const { rerender } = render(<CityGenerator {...props()} />);
    fireEvent.click(tab('BLOCKS'));
    rerender(<CityGenerator {...props({ layout: 'RING' })} />);
    expect(chosen()).toBe('PLAN');
    expect(screen.queryByRole('tab', { name: 'BLOCKS' })).toBeNull();
  });

  it('opens on PLAN with the last city still under RESULT', () => {
    render(<CityGenerator {...props({ report })} />);
    expect(chosen()).toBe('PLAN');
    expect(tab('RESULT')).toBeEnabled();
  });

  it('leaves whoever has gone to another page there while the next city is made', () => {
    const { rerender } = render(<CityGenerator {...props()} />);
    rerender(<CityGenerator {...props({ report })} />);
    expect(chosen()).toBe('RESULT');
    fireEvent.click(tab('STREETS'));
    rerender(<CityGenerator {...props({ busy: true, steps: ['Generate city'] })} />);
    expect(chosen()).toBe('STREETS');
    expect(tab('RESULT')).toBeDisabled();
  });
});

describe('RESULT', () => {
  it('goes from one place to the next and around, and says why there are none of another', () => {
    const p = props({ report });
    render(<CityGenerator {...p} />);
    fireEvent.click(tab('RESULT'));
    const line = screen.getByRole('button', { name: '2 Alleys LOCATE' });
    for (const [at, words] of [[1, '1/2'], [3, '2/2'], [1, '1/2']] as const) {
      fireEvent.click(line);
      expect(p.onLocate).toHaveBeenLastCalledWith({ pos: [at, 0, at + 1], size: 24, overhead: true });
      expect(line).toHaveTextContent(words);
    }
    expect(screen.getByRole('button', { name: '0 Overpass' })).toBeDisabled();
    expect(screen.getByText('No room.')).toBeInTheDocument();
  });

  it('says so when every block setting was off', () => {
    render(<CityGenerator {...props({ report: { seed: 9, rows: [] } })} />);
    fireEvent.click(tab('RESULT'));
    expect(screen.getByText(/^Seed 9\. Nothing to count/)).toBeInTheDocument();
  });
});

describe('the area and the seed', () => {
  it('keeps the last size that fits while another is typed, and says what fits', () => {
    const p = props();
    render(<CityGenerator {...p} />);
    const width = screen.getByLabelText('WIDTH');
    for (const wrong of ['', '0.5', '1001']) {
      fireEvent.change(width, { target: { value: wrong } });
      expect(width).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText('DEPTH')).toHaveAttribute('aria-invalid', 'false');
      expect(screen.getByRole('alert')).toHaveTextContent('Enter 1 to 1,000.');
    }
    expect(p.onBounds).not.toHaveBeenCalled();
    fireEvent.change(width, { target: { value: '1000' } });
    expect(screen.queryByRole('alert')).toBeNull();
    const { min, max } = vi.mocked(p.onBounds).mock.calls[0][0];
    expect([min.x, max.x, min.z, max.z]).toEqual([-500, 500, -50, 50]);
    fireEvent.change(width, { target: { value: '' } });
    fireEvent.blur(width);
    expect(width).toHaveValue(200);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('has a size to type only for a rectangle, and a line to clear only once one is drawn', () => {
    const trail = [{ x: 0, z: 0 }, { x: 9, z: 0 }];
    const { rerender } = render(<CityGenerator {...props({ mode: 'draw', trail })} />);
    expect(screen.queryByLabelText('WIDTH')).toBeNull();
    expect(screen.queryByText('CLEAR_BOUNDARY')).toBeNull();
    expect(screen.getByRole('button', { name: 'LOOK_AROUND' })).toBeDisabled();
    rerender(<CityGenerator {...props({ mode: 'draw', trail: [...trail, { x: 9, z: 9 }] })} />);
    expect(screen.getByText('3 POINTS DRAWN')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'LOOK_AROUND' })).toBeEnabled();
  });

  it('sums up what is made next above the buttons, until something is changed', () => {
    const { rerender } = render(<CityGenerator {...props()} />);
    const line = () => screen.getByRole('status').textContent;
    expect(line()).toBe('200 × 100 · METROPOLIS · DRY · SEED RANDOM');
    rerender(<CityGenerator {...props({ seed: ' 731 ', water: 'COAST', layout: 'GRID', mode: 'draw' })} />);
    expect(line()).toBe('NO AREA · GRID · COAST · SEED 731');
    rerender(<CityGenerator {...props({ changed: true })} />);
    expect(line()).toBe('CHANGES PENDING · REGENERATE TO SEE THEM');
  });
});

describe('the buttons that stay', () => {
  it('are there on every page, and wait while a city is made', () => {
    const p = props({ report });
    const { rerender } = render(<CityGenerator {...p} />);
    const names = ['LOOK_AROUND', '⟲ UNDO', 'GENERATE_CITY_GRID', 'REGENERATE'];
    for (const page of ['PLAN', 'STREETS', 'BLOCKS', 'RESULT']) {
      fireEvent.click(tab(page));
      for (const name of names) expect(screen.getByRole('button', { name })).toBeEnabled();
    }
    for (const name of names) fireEvent.click(screen.getByRole('button', { name }));
    for (const f of [p.onLookAround, p.onUndo, p.onGenerate, p.onRegenerate]) expect(f).toHaveBeenCalledTimes(1);
    rerender(<CityGenerator {...props({ busy: true, steps: ['Clear generated area', 'Generate city'] })} />);
    expect(names.map(name => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled)).toEqual([false, true, true, true]);
    expect([...screen.getByRole('status', { name: 'City generation' }).children].map(c => c.textContent)).toEqual(['✓ Clear generated area', '… Generate city']);
  });

  it('keeps showing where it stopped, and nothing once it went well', () => {
    const steps = ['Generate city', 'Save roads'];
    const { rerender } = render(<CityGenerator {...props({ steps, failure: 'offline' })} />);
    expect([...screen.getByRole('alert', { name: 'City generation' }).children].map(c => c.textContent)).toEqual(['✓ Generate city', 'FAILED · Save roads — offline']);
    rerender(<CityGenerator {...props({ steps })} />);
    expect(screen.queryByText(/Save roads/)).toBeNull();
  });
});

describe('BLOCKS', () => {
  const blocks = (details: CityDetails, over: Partial<CityGeneratorProps> = {}) => {
    const p = props({ details, active: resolveDetails({ layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, ...details }), ...over });
    render(<CityGenerator {...p} />);
    fireEvent.click(tab('BLOCKS'));
    return { sent: () => vi.mocked(p.updateDetails).mock.calls.map(([patch]) => patch), open: (name: string) => fireEvent.click(screen.getByRole('button', { name: 'Details of ' + name })) };
  };
  const allOn: CityDetails = { parkingEnabled: true, openCourts: true, campusLayouts: true };
  const tick = (name: string) => fireEvent.click(screen.getByLabelText(name));
  const slide = (name: RegExp, value: string) => fireEvent.change(screen.getByRole('slider', { name }), { target: { value } });

  it('turns each on or off, keeping what was picked in it', () => {
    const { sent } = blocks({});
    press('ALLEYS', 'OFF'); press('PARKING', 'ON'); press('OPEN_COURTS', 'ON'); press('CAMPUSES', 'ON'); press('INFILL', '2'); press('OPEN_SPOTS', 'HALF');
    expect(sent()).toEqual([{ alleysEnabled: false }, { parkingEnabled: true }, { openCourts: true }, { campusLayouts: true }, { campusInfill: 2 }, { openSpots: 'half' }]);
    expect(screen.queryAllByRole('button', { name: /^Details of/ }).map(b => b.getAttribute('aria-label'))).toEqual(['Details of ALLEYS', 'Details of TERRACES']);
  });

  it('changes one detail and leaves the others beside it', () => {
    const { sent, open } = blocks({ ...allOn, courtKinds: { garden: false }, campusKinds: { twin: false } });
    open('ALLEYS'); tick('DELIVERY VEHICLES'); slide(/DETAIL DENSITY/, '30');
    open('PARKING'); tick('STREET LOTS'); slide(/STREET LOT/, '10'); tick('ALLEY PARKING'); tick('GARAGES'); slide(/GARAGE DENSITY/, '55');
    open('OPEN_COURTS'); tick('MARKET COURT');
    open('CAMPUSES'); tick('UNION SQUARE');
    open('TERRACES'); tick('LIGHTS');
    expect(sent()).toEqual([
      { alleyDetails: { ...alleyDefaults, vehicles: true } }, { alleyDetails: { ...alleyDefaults, density: 30 } },
      { streetLots: false }, { surfaceParkingDensity: 10 }, { alleyBays: false }, { parkingGarages: false }, { garageDensity: 55 },
      { courtKinds: { garden: false, market: false } }, { campusKinds: { twin: false, union: false } }, { courtDetail: 1 },
    ]);
  });

  it('shuts a cog when it is pressed again, and has nothing to slide when no alley detail is picked', () => {
    const { open } = blocks({ alleyDetails: { density: 40, markings: false, utility: false, bins: false, loading: false, vehicles: false } });
    open('ALLEYS');
    expect(screen.getByRole('slider', { name: /DETAIL DENSITY/ })).toBeDisabled();
    open('ALLEYS');
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('says what it needs, and has a button for each', () => {
    const p = props({ zoning: 'SLUMS', roads: false, active: resolveDetails({ layout: 'METROPOLIS', sectionType: 'SLUMS', excludeRoads: true }) });
    render(<CityGenerator {...p} />);
    fireEvent.click(tab('BLOCKS'));
    fireEvent.click(screen.getByRole('button', { name: 'SET ZONING TO MIXED' }));
    fireEvent.click(screen.getByRole('button', { name: 'TURN ROADS ON' }));
    expect(p.onZoning).toHaveBeenCalledWith('MIXED');
    expect(p.onRoads).toHaveBeenCalledWith(true);
  });
});
