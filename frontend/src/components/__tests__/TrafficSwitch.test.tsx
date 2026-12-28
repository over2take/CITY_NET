import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { TrafficSwitch } from '../TrafficSwitch';

it('shows how much traffic there is, NORMAL until the server says, and says what the GM picks', () => {
  const onChange = vi.fn(), { rerender } = render(<TrafficSwitch onChange={onChange} />), on = () => screen.getAllByRole('button', { pressed: true }).map(b => b.textContent);
  expect(screen.getByRole('group', { name: 'TRAFFIC' })).toHaveTextContent('OFFQUIETNORMALBUSY');
  expect(on()).toEqual(['NORMAL']);
  fireEvent.click(screen.getByRole('button', { name: 'QUIET' }));
  expect(onChange).toHaveBeenCalledWith('QUIET');
  rerender(<TrafficSwitch level="OFF" onChange={onChange} />);
  expect(on()).toEqual(['OFF']);
});
