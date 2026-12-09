import '@testing-library/jest-dom';
import { afterEach } from 'vitest';

// Each test starts with this browser's storage empty: what one test leaves (a section closed, a band shut, a window's place)
// isn't the next one's (2026-12-09: the sheet's sections now remember being closed).
afterEach(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* no storage here */ } });
