import { useEffect, useState } from 'react';

// What this shopper may buy and sell of a custom system's own items (9d3e; approved mockup docs/mockups/spells-in-shops.html, all A), as the
// server works it out of their sheet (backend shops/spellTrade.js) and holds the checkout to: a spell outside their classes or
// in their book already, and what shops don't buy back. By name, in lower case.

/** A spell to this shopper: whose it is (by class name), why it isn't sold to them, or what to warn of. */
export interface SpellTrade { classes: string[]; no?: string; warn?: string }
export interface ShopTrade { buy: Record<string, SpellTrade>; sell: Record<string, string> }
export const NO_TRADE: ShopTrade = { buy: {}, sell: {} };

export const tradeKey = (name: unknown): string => String(name ?? '').trim().toLowerCase();

/**
 * Asked as the shop opens and again whenever `version` (the parts of the sheet it reads) changes. Until answered, or in a game with
 * none (`on` false), nothing is held back here: the server still refuses at the checkout.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
export function useShopTrade(socket: any, on: boolean, version: string): ShopTrade {
  const [trade, setTrade] = useState<ShopTrade>(NO_TRADE);
  useEffect(() => {
    if (!socket || !on) return undefined;
    let live = true;
    socket.emit('shopTrade', {}, (a: ({ ok: boolean } & Partial<ShopTrade>) | undefined) => {
      if (live && a?.ok) setTrade({ buy: a.buy ?? {}, sell: a.sell ?? {} });
    });
    return () => { live = false; };
  }, [socket, on, version]);
  return on ? trade : NO_TRADE;
}
