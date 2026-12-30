import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GamePage } from '../../../utils/gamePages';

/** The GAME tab alone: a role lookup over the whole panel trips jsdom on its top tabs' button styles. */
export const gameTab = () => within(document.querySelector<HTMLElement>('.game-tab')!);

export const gamePage = (page: GamePage) => userEvent.click(gameTab().getByRole('tab', { name: page }));

/** The dashboard's GAME tab, open at a page, as in a browser that never opened it. */
export const openGameTab = async (page: GamePage = 'PLAY') => {
  window.localStorage.clear();
  await userEvent.click(screen.getByText('GAME'));
  if (page !== 'PLAY') await gamePage(page);
};

/** RULES with HOUSE RULES open, once the first of them is there. */
export const openHouseRules = async () => {
  await openGameTab('RULES');
  await userEvent.click(gameTab().getByRole('button', { name: 'HOUSE RULES' }));
};

/** A setting's row, by its name, and which of its choices is picked. */
export const settingRow = (name: string) => gameTab().getByRole('group', { name });
export const picked = (row: HTMLElement) => within(row).getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent;
export const pick = (row: HTMLElement, choice: string) => userEvent.click(within(row).getByRole('button', { name: choice }));
