import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MapLoadingSign } from '../MapLoadingSign';
import type { MapLoad } from '../../utils/mapLoading';

const load: MapLoad = { kind: 'gm', name: 'NIGHT CITY', step: 'streets', buildings: 12, failed: false, shown: true };

describe('MapLoadingSign', () => {
  it('says what is done and what it is at', () => {
    render(<MapLoadingSign load={load} onTryAgain={vi.fn()} />);
    const sign = screen.getByRole('status', { name: 'The map is loading' });
    expect(sign).toHaveTextContent('LOADING NIGHT CITY✓ Put the saved map in place✓ Receive the map… Draw streets and water');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is not there until it is time, nor without a load', () => {
    const { rerender } = render(<MapLoadingSign load={{ ...load, shown: false }} onTryAgain={vi.fn()} />);
    expect(screen.queryByRole('status')).toBeNull();
    rerender(<MapLoadingSign load={null} onTryAgain={vi.fn()} />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says so when the server does not answer, with a way to ask again', async () => {
    const again = vi.fn();
    render(<MapLoadingSign load={{ ...load, step: 'receive', failed: true }} onTryAgain={again} />);
    expect(screen.getByRole('alert')).toHaveTextContent('FAILED · Receive the map: no answer from the server. Trying again.');
    await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
    expect(again).toHaveBeenCalledOnce();
  });
});
