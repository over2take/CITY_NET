import { describe, it, expect } from 'vitest';
import { chatTime } from '../chatTime';

describe('chatTime', () => {
  it('is this computer\'s own clock, whatever the server\'s', () => {
    const at = new Date(2026, 11, 28, 18, 5, 9);
    expect(chatTime(at.toISOString())).toBe(at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    expect(chatTime(at.toISOString())).toMatch(/05/);
  });
  it('anything that isn\'t a time is left as it is', () => {
    expect(chatTime('12:00')).toBe('12:00');
  });
});
