import React, { useDeferredValue, useEffect, useState } from 'react';
import { TerminalWindow } from './TerminalWindow';
import {
  buildingTypeIn, onlyBuysIn, shelvedIn, boughtIn, catalogueById, typeLabel, catalogueLabel, itemTypeOfShelf, buysIn, ownShopIn, type ShopStock,
} from '../data/buildingTypes';
import {
  SETTLE_BALANCE, SETTLE_DEBT, refusalText, buybackValue,
  type Settle, type RefusalReason,
} from '../data/shopRules';
import { ownedItems, sellableAt, BOOK_SYSTEM } from '../sheets/ownedItems';
import { installedNames, itemsWorkedOn } from '../sheets/gearItems';
import { customTemplate } from '../sheets/customTemplates';
import { uploadedIn, type UploadedEntry } from '../sheets/uploadedCatalogues';
import { placeUploaded, destinationOf } from '../sheets/shopPlacement';
import { placeBook, asBookRow, type BookRow } from '../sheets/bookPlacement';
import { columnsFor } from '../sheets/catalogueSchema';
import { EmptyShopSteps } from './EmptyShopSteps';
import { findWords, hasEvery } from '../sheets/findWords';
import { pickColumnsOf, withPick, pickedIn, type Picks } from '../sheets/shelfPicks';
import { CWN_CYBERWARE, type CwnCyberPreset } from '../sheets/cwnCyberwarePresets';
import { CWN_WEAPONS, type CwnWeaponPreset } from '../sheets/cwnWeaponPresets';
import { readStash } from '../sheets/cwnWeaponStash';
import { encLimits } from '../sheets/cwnEncumbrance';
import { CWN_PHARMACEUTICALS, pharmaByName, type Pharmaceutical } from '../sheets/cwnPharma';
import { CWN_ARMOR, acText, OBSOLETE_TECH, type ArmorPreset } from '../sheets/cwnArmorPresets';
import { CWN_GEAR, encText, ENC_FOOTNOTE, type GearItem } from '../sheets/cwnGearPresets';
import { CWN_ARMOR_MODS, CWN_WEAPON_MODS, type GearMod } from '../sheets/cwnGearMods';
import { VEHICLE_FITTINGS, type VehicleFitting } from '../sheets/vehicleFittings';
import { VEHICLE_WEAPONS, type VehicleWeapon } from '../sheets/vehicleWeapons';
import { VEHICLE_PRESETS, type VehiclePreset } from '../sheets/vehiclePresets';
import {
  readInventory,
} from '../sheets/inventory';
import { CWN_WEAPON_ROWS, CWN_VEHICLE_ROWS } from '../sheets/templates/cities_without_number';
import { usePlayerSheet } from '../hooks/usePlayerSheet';
import { useShopTrade, tradeKey, type SpellTrade } from '../hooks/useShopTrade';
import { ToggleSwitch } from './ToggleSwitch';
import { useWords, asLabel, todaysWords, type WordLookup } from '../sheets/words';
import {
  addBuy, stepBuy, sellCounts, cartTotals, cartTotalsIn, groupSells, slotsWanted, cartCarry,
  type CartBuy, type CartSell, type CurrencyTotal,
} from './shopCart';
import { currenciesFor, catalogueCurrencyFor, formatAmount, type BankCurrencyAccount, type Currency } from '../sheets/currencies';
import { cartRefusal, shortQuestion } from '../sheets/moneyText';
import { readWords } from '../sheets/wordFormulas';
import { workedOn } from '../sheets/choicesShown';

// A shop: what the building carries, and a way to take a piece away with you.
//
// **Everything goes through the cart.** + CART on the BUY list or the SELL list only adds a
// line to it; CHECK OUT settles the lot on the server in one go (backend/shops/checkout.js)
// - the account moves once, by the difference, and either every line goes through or none
// does. The money is the server's business: this window sends catalogues, ids and counts,
// and the prices are looked up on the other side. It prints prices, but it does not get to
// name them, and if the server's total differs from the one on screen nothing is charged.
//
// Bought things are written onto the sheet only once the checkout is paid, one at a time
// so each placement sees the one before it. The gap that leaves is the opposite one - a
// disconnect between the charge and the write loses the item rather than the money - which
// is the safer way round but is still a gap. Sold things are taken off the sheet by the
// server itself, before it pays.
//
// Buying is still not installing. A bought augment lands in the same "not yet placed on
// the body" list an import lands in, because buying is a transaction and installing is
// surgery with strain and a doctor's roll behind it.
//
// No stock is kept: a shop never runs out.
//
// Buying and selling are separate folders rather than two buttons on a row, because they are
// not two halves of one list. Buying reads the shop's stock; selling reads what *you* are
// carrying, which will be more than augments - gear, weapons, a car. A SELL button beside
// a shop's catalogue would be offering to sell you something you may not own.
//
// Every price is the book's. A per-store markup is one of the open questions, and a street
// doc being cheaper than a corp clinic is very much the genre - but inventing a number
// here would bake in an answer nobody chose.
//
// **A shop shows one shelf at a time, with a tab per catalogue it carries.** Most
// storefronts in the rules trade in more than one table - a gun shop sells guns and the
// mods that go on them - and the shelves are long enough that stacking two of them in one
// scroll would bury both. When a shop carries only one, no tab row is drawn: a single tab
// is a label pretending to be a control.

interface Props {
  /** The building being shopped in, for the title. */
  name: string;
  /** Which building, so the server can check this shop really stocks what was asked for. */
  locationId: number;
  /**
   * What this shop pays for second-hand goods, already resolved from the location's own
   * rate and the global one. Shown here; worked out again by the server when it pays.
   */
  buybackPct: number;
  buildingType: string;
  /**
   * The game being played, which decides what is on the shelves and where it lands.
   *
   * Cities Without Number shops sell from the book, with its own rules for where things go
   * - a weapon arrives Stowed, a Tank carries its immunity note. Every other system's shops
   * carry only what the GM uploaded, placed into that system's own sheet rows.
   */
  system: string;
  /**
   * Whether the viewer runs the game. An admin opening an empty shop is told how to stock
   * it; a player is only told that the GM does.
   */
  isAdmin?: boolean;
  /** Opens SHOP_CATALOGUES, for the admin's stocking steps. */
  onOpenCatalogues?: () => void;
  /** The shopper's own sheet: where a bought piece lands, and what a sold one comes from. */
  socket: any;
  userName: string | null;
  onClose: () => void;
  /** The building's picture for the corner, as its own window shows it. */
  preview?: React.ReactNode;
}

type Tab = 'buy' | 'sell' | 'cart';

const mono = (size: number): React.CSSProperties => ({
  fontFamily: 'monospace', fontSize: size, letterSpacing: 1,
});

const cell: React.CSSProperties = {
  padding: '3px 6px', borderBottom: '1px solid var(--dark-green)', textAlign: 'left',
};

/** Prices are printed the same way on every shelf, whatever the shelf is selling. */
const credits = (n: number): string => (n === 0 ? 'N/A' : `${n.toLocaleString()}cr`);

/** How long a checkout waits for the server before saying it got no answer. */
/** How many of a shelf's rows are drawn at a time (8n3): every built-in shelf is shorter, a GM's long catalogue a page at a time. */
export const SHELF_PAGE = 200;

export const CHECKOUT_TIMEOUT_MS = 15_000;

/** Credits with a sign, for the cart: a total can be nothing, or the shop paying you. */
const money = (n: number): string => `${n < 0 ? '-' : ''}${Math.abs(n).toLocaleString()}cr`;

/**
 * Money in a custom system's own currency (3c2b4), written its way ("15 gp", "-$4.34"); today's
 * credits where there is none. `moneyIn` is signed, for the cart; `priceIn` is a shelf price, which
 * like credits() reads N/A rather than free for nothing.
 */
const moneyIn = (c: Currency | null, n: number): string => (c ? formatAmount(c, n) : money(n));
const priceIn = (c: Currency | null, n: number): string => (c ? (n === 0 ? 'N/A' : formatAmount(c, n)) : credits(n));

/** Why a line can't go in this shopper's cart, in its button's place, or (9d3e) what to know before it does. */
const NotForYou = ({ why }: { why: string }) => <span style={{ color: 'var(--warning)', fontSize: 9, letterSpacing: 0, marginRight: 6 }}>{why}</span>;

/** One currency's part of a checkout in a custom system's currencies, for the receipt. */
interface ReceiptCurrency {
  currency: Currency;
  net: number;
  balance: number;
  debt: number;
  settled?: Settle;
}

/** What a checkout came to, kept to show as a receipt. */
interface CartReceipt {
  at: Date;
  /** `currency`: the line's, in a custom system's currencies; absent with today's single money. */
  buys: { label: string; qty: number; price: number; currency?: Currency | null }[];
  sells: { label: string; each: number; installed: boolean; currency?: Currency | null }[];
  buyTotal: number;
  payout: number;
  net: number;
  balance: number;
  debt: number;
  settled?: Settle;
  fromBody: number;
  /** Each currency the checkout touched, the main one first; in place of the totals above. */
  currencies?: ReceiptCurrency[];
}

const stamp = (d: Date) => {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

/**
 * A checkout, set out like a receipt: the shop and the time, every line, the total, and
 * where the money went. Formal on purpose - it is the record of money changing hands.
 */
function Receipt({ receipt: r, shop, word = todaysWords }: { receipt: CartReceipt; shop: string; word?: WordLookup }) {
  const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 12 };
  const rule: React.CSSProperties = { borderTop: '1px dashed var(--dark-green)', margin: '6px 0' };
  const whereOf = (net: number, settled?: Settle) => (net > 0
    ? settled === 'debt' ? 'PAID FROM YOUR ACCOUNT, THE REST TAKEN AS DEBT' : 'PAID FROM YOUR ACCOUNT'
    : net < 0 ? 'PAID INTO YOUR ACCOUNT' : 'NOTHING CHANGED HANDS');
  const where = whereOf(r.net, r.settled);
  /** Several currencies each get a total; one keeps today's TOTAL line. */
  const several = (r.currencies?.length ?? 0) > 1;
  return (
    <div data-testid="cart-receipt" style={{ ...mono(10), letterSpacing: 0, border: '1px solid var(--green)', padding: '8px 10px', marginBottom: 10, color: 'var(--green)' }}>
      <div style={{ ...row, fontWeight: 'bold' }}>
        <span>RECEIPT · {(shop || word('shop', 'singular', 'SHOP')).toUpperCase()}</span>
        <span>{stamp(r.at)}</span>
      </div>
      <div style={rule} />
      {r.buys.length > 0 && <div style={{ opacity: 0.8 }}>BOUGHT</div>}
      {r.buys.map((b) => (
        <div key={`b-${b.label}`} style={row}>
          <span>&nbsp;&nbsp;{b.label}{b.qty > 1 ? ` ×${b.qty}` : ''}</span>
          <span>{moneyIn(b.currency ?? null, b.price * b.qty)}</span>
        </div>
      ))}
      {r.sells.length > 0 && <div style={{ opacity: 0.8 }}>SOLD</div>}
      {r.sells.map((x, i) => (
        <div key={`s-${i}`} style={row}>
          <span>&nbsp;&nbsp;{x.label}{x.installed ? ' ⚕' : ''}</span>
          <span>{moneyIn(x.currency ?? null, -x.each)}</span>
        </div>
      ))}
      <div style={rule} />
      {r.currencies ? r.currencies.map((c) => (
        <div key={c.currency.id} data-testid={`receipt-total-${c.currency.id}`}>
          <div style={{ ...row, fontWeight: 'bold' }}>
            <span>{several ? `TOTAL · ${c.currency.name.toUpperCase()}` : 'TOTAL'}</span><span>{moneyIn(c.currency, c.net)}</span>
          </div>
          <div style={{ opacity: 0.8 }}>{whereOf(c.net, c.settled)}</div>
          <div style={{ opacity: 0.8 }}>
            BALANCE {moneyIn(c.currency, c.balance)}{c.debt > 0 ? ` · DEBT ${moneyIn(c.currency, c.debt)}` : ''}
          </div>
        </div>
      )) : (
        <>
          <div style={{ ...row, fontWeight: 'bold' }}><span>TOTAL</span><span>{money(r.net)}</span></div>
          <div style={{ opacity: 0.8 }}>{where}</div>
          <div style={{ opacity: 0.8 }}>
            BALANCE {money(r.balance)}{r.debt > 0 ? ` · DEBT ${money(r.debt)}` : ''}
          </div>
        </>
      )}
      {r.fromBody > 0 && (
        <div style={{ color: 'var(--warning)', marginTop: 4 }}>
          ⚕ {r.fromBody === 1 ? 'A piece' : `${r.fromBody} pieces`} of installed cyberware came out.
          Ask your GM about the surgery roll.
        </div>
      )}
    </div>
  );
}

/**
 * Sorting a shop's shelf.
 *
 * Three states per column, not two: a shelf has a natural order - the book's, which groups
 * pistols with pistols - and once you have sorted by price there is otherwise no way back
 * to it short of closing the window.
 *
 * The first click goes whichever way is useful for that kind of column. Names want A-Z;
 * prices, damage and magazines want the biggest first, because nobody opens a gun shop
 * wondering what the cheapest thing is.
 */
type SortDir = 'asc' | 'desc' | null;

interface SortState { key: string; dir: SortDir }

const nextSort = (state: SortState, key: string, firstDir: SortDir): SortState => {
  if (state.key !== key) return { key, dir: firstDir };
  if (state.dir === firstDir) return { key, dir: firstDir === 'asc' ? 'desc' : 'asc' };
  return { key: '', dir: null };
};

const sortArrow = (state: SortState, key: string): string =>
  state.key !== key || !state.dir ? '' : state.dir === 'asc' ? ' ▲' : ' ▼';

/** How a column is sorted, as a screen reader says it on its head (8a7c1): ascending, descending, or none. */
const ariaSort = (state: SortState, key: string): 'ascending' | 'descending' | 'none' =>
  state.key !== key ? 'none' : state.dir === 'asc' ? 'ascending' : 'descending';

/**
 * Sort a copy, or hand back the original order untouched.
 *
 * A numeric column compares as numbers - "10/30" and "100/300" sort as strings in an
 * order nobody wants, and an empty cell is not a zero, so blanks are kept at the bottom
 * whichever way the column is pointing.
 */
function applySort<T>(
  rows: T[],
  state: SortState,
  columns: Record<string, ShelfColumn<T>>,
): T[] {
  const col = columns[state.key];
  if (!col || !state.dir) return rows;
  const dir = state.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = col.value(a);
    const y = col.value(b);
    const xBlank = x === '' || x === null || x === undefined;
    const yBlank = y === '' || y === null || y === undefined;
    if (xBlank && yBlank) return 0;
    if (xBlank) return 1;
    if (yBlank) return -1;
    if (col.numeric) return ((Number(x) || 0) - (Number(y) || 0)) * dir;
    return String(x).localeCompare(String(y)) * dir;
  });
}

/**
 * One column on a shelf.
 *
 * `value` is what the column sorts on; `render` is what it draws, and defaults to the
 * value. Keeping both on one object is what stops a column sorting by one thing while
 * showing another - the bug that is invisible until somebody sorts by a column whose cell
 * was formatted separately.
 */
interface ShelfColumn<T> {
  label: string;
  value: (row: T) => string | number;
  render?: (row: T) => React.ReactNode;
  numeric?: boolean;
  first: SortDir;
  align?: 'right';
  /** Book prose: clip to this many pixels and put the whole thing on hover. */
  clip?: number;
}

/**
 * A catalogue as a shop can show it.
 *
 * Everything a shelf needs is on this object, so adding the next catalogue is writing one
 * of these rather than another branch in the render. Before this existed there were three
 * near-identical tables in this file, each with its own copy of the filter box, the
 * scroller, the sortable header and the BUY column; the fourth would have been a fourth
 * copy, and there are now eight.
 */
interface Shelf<T> {
  id: ShopStock;
  rows: T[];
  columns: Record<string, ShelfColumn<T>>;
  rowKey: (row: T) => string;
  /** Whether a row matches the filter box. Lowercased query, never empty. */
  matches: (row: T, q: string) => boolean;
  buy: (row: T) => void;
  /** A row that is on the shelf to be read rather than bought. */
  buyable?: (row: T) => boolean;
  /** Counts a BUY press this visit, so the button has visible effect. */
  countKey?: (row: T) => string;
  /** The amber line: what BUY actually does on this shelf. */
  notice: string;
  filterHint: string;
  /** An optional grey line under the filter, for something the table cannot say itself. */
  note?: React.ReactNode;
  /** Extra controls above the table - the weapon kind toggles are the only ones so far. */
  controls?: React.ReactNode;
}

/**
 * A shelf of whatever kind (8a7c2): each holds rows of its own sort, read only through its own columns and matcher, so the
 * shop can handle every shelf it carries together without knowing what is on them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyShelf = Shelf<any>;

export function ShopWindow({
  name, locationId, buildingType, system, buybackPct: pct, socket, userName, onClose,
  isAdmin = false, onOpenCatalogues, preview,
}: Props) {
  /** Whether this game's shops sell from the CWN book. Nobody else's do. */
  const book = system === BOOK_SYSTEM;
  const [pos, setPos] = useState({ x: 140, y: 90 });
  // A shop that sells nothing and buys anything opens on SELL (8a7b3a).
  const [tab, setTab] = useState<Tab>(() => (onlyBuysIn(system, buildingType) ? 'sell' : 'buy'));
  const [filter, setFilter] = useState('');
  // A custom system's own words for the shop, money, the GM and characters; today's text otherwise.
  const word = useWords(system);
  const gm = word('gm', 'short', 'GM');
  const shopWord = word('shop', 'singular', 'shop');
  const SHOP = word('shop', 'singular', 'SHOP').toUpperCase();
  const moneyWord = word('money', 'plural', 'credits');
  const CHARACTER = word('character', 'singular', 'CHARACTER').toUpperCase();
  const characterWord = word('character', 'singular', 'character');
  /** Narrows the sell list, the way the buy side's filter narrows a shelf. */
  const [sellFilter, setSellFilter] = useState('');

  const { sheet, handleFieldChange, handleFieldsChange, encumbranceEnforced, overdraftAllowed } =
    usePlayerSheet(socket, userName);
  /**
   * The sheet as it is now, for a placement that runs when a receipt arrives.
   *
   * A purchase is placed after a round trip, and the render that sent it may be several
   * sheet changes old by then - two quick buys would otherwise both see the same free row.
   */
  const sheetNow = React.useRef(sheet);
  sheetNow.current = sheet;

  /**
   * What the buyer has, straight from the server's own broadcast.
   *
   * Not read off the sheet. The sheet carries cash as a linked field that mirrors this,
   * but a shop deciding whether somebody can afford something should be looking at the
   * account rather than at a copy of it.
   */
  const [account, setAccount] = useState<{ balance: number; debt: number } | null>(null);
  /** Every currency's account under a custom system with its own, by id (3c2b4). */
  const [accountsById, setAccountsById] = useState<Record<string, { balance: number; debt: number }>>({});

  useEffect(() => {
    if (!socket || !userName) return;
    const onBank = (info: { username: string; balance: number; debt: number; currencies?: BankCurrencyAccount[] }) => {
      if (info && info.username === userName) {
        setAccount({ balance: Number(info.balance) || 0, debt: Number(info.debt) || 0 });
        setAccountsById(Object.fromEntries((info.currencies ?? []).map((a) => [a.id, { balance: Number(a.balance) || 0, debt: Number(a.debt) || 0 }])));
      }
    };
    socket.on('bankUpdate', onBank);
    socket.emit('requestBankBalance', { username: userName });
    return () => { socket.off?.('bankUpdate', onBank); };
  }, [socket, userName]);

  /**
   * A custom system's own currencies, the first the main one; none in a built-in system, whose
   * shop keeps today's credits. Each catalogue is priced in its own (decided with the user,
   * 2026-10-02), and each account is the one the bank last told; the main one's is the balance
   * every update carries, before an update lists the rest.
   */
  const currencies = currenciesFor(system);
  const inCurrencies = currencies.length > 0;
  const currencyOf = (catalogue: string | null): Currency | null => (inCurrencies ? catalogueCurrencyFor(system, catalogue ?? '') : null);
  const accountsIn: Record<string, { balance: number; debt: number }> = Object.fromEntries(currencies.map((c, i) => [
    c.id, accountsById[c.id] ?? (i === 0 && account ? account : { balance: 0, debt: 0 }),
  ]));

  /** Why the last thing tried did not happen, cleared as soon as anything else does. */
  const [refused, setRefused] = useState<string | null>(null);
  const [sort, setSort] = useState<SortState>({ key: '', dir: null });
  /**
   * Which kinds of weapon to show.
   *
   * Split on the SKILL rather than on the book's table, because the book's melee table
   * also holds grenades and a thrown grenade is not a melee weapon. Shoot is ranged;
   * Stab and Punch are not.
   *
   * One on narrows to it. Both on, or both off, means no opinion - which is the same
   * thing, so it shows everything either way rather than an empty shelf.
   */
  const [kinds, setKinds] = useState({ ranged: false, melee: false });
  /** A type's shelf narrowed by its PICK ONE columns (8a7c3): a word per column, none for ALL. */
  const [picks, setPicks] = useState<Picks>({});

  // The app's types, or one of the game's own shops (8a7b3a).
  const type = buildingTypeIn(system, buildingType);
  // Without the catalogues this game turned off.
  // A shelf a type is named like only while lines are on it (8a7a2).
  const catalogues = shelvedIn(buildingType, system, (c) => uploadedIn(c).length > 0);
  /** The tab somebody pressed, if they have pressed one. Not necessarily the open shelf. */
  const [picked, setPicked] = useState<ShopStock | null>(null);

  /**
   * Which shelf is open: the one picked, or the first with something on it (a clinic whose drugs are the game's own opened
   * on the app's empty PHARMACEUTICALS and said 0 LINES, 2026-12-29), or the first this shop carries. The book stocks them all.
   *
   * Worked out during the render rather than kept in step by an effect. The effect version
   * was wrong in a way that showed: changing which building the window is pointed at
   * rendered once with the PREVIOUS shop's shelf - a general store showing fourteen lines
   * of armor, header and all - and only corrected on the following tick.
   *
   * Deriving it also covers the shop being retyped underneath an open window for free,
   * rather than as a second case to remember.
   */
  const shelfId: ShopStock | null =
    picked && catalogues.includes(picked) ? picked
      : (book ? undefined : catalogues.find((c) => uploadedIn(c).length > 0)) ?? catalogues[0] ?? null;

  // ────────────────────────────────────────────────────────────────── the cart ───

  /**
   * What is being bought and sold, until CHECK OUT or the window closes.
   *
   * Nothing moves until checkout: + CART on either list only adds a line here. Kept in the
   * window rather than anywhere longer-lived, so closing the shop empties it - the simple
   * rule, and the player's call.
   */
  const [cartBuys, setCartBuys] = useState<CartBuy[]>([]);
  const [cartSells, setCartSells] = useState<CartSell[]>([]);
  /** Something went into the cart while it was not open: its folder blinks until it is. */
  const [cartNews, setCartNews] = useState(false);
  const nextSellUid = React.useRef(0);

  /** Unique per shelf row, for the "in the cart" count on its button. */
  const cartKey = (catalogue: string, itemId: string) => `${catalogue}/${itemId}`;

  /** How many weapon rows are empty. */
  const freeWeaponRows = (data: Record<string, unknown>): number => {
    let n = 0;
    for (let i = 1; i <= CWN_WEAPON_ROWS; i += 1) if (!String(data[`weapon${i}_name`] ?? '').trim()) n += 1;
    return n;
  };

  /**
   * Put one of something in the cart.
   *
   * The shelf hands over what to write onto the sheet for one of it; nothing is written
   * here. It runs once per unit after checkout is paid - paid for, then owned, as buying
   * one at a time always was.
   */
  const purchase = (
    catalogue: ShopStock, itemId: string, label: string, price: number, place: () => void,
    extra: { enc?: number; slot?: 'weapon' | 'vehicle' } = {},
  ) => {
    if (!sheet) { setRefused('No character sheet loaded.'); return; }
    setRefused(null);
    setCartBuys((c) => addBuy(c, {
      key: cartKey(catalogue, itemId), catalogue, itemId, label, price, place,
      enc: extra.enc ?? 0, slot: extra.slot,
    }));
    if (tab !== 'cart') setCartNews(true);
  };

  // ─────────────────────────────────────────────────────────────── selling ───

  /**
   * What this character owns that this shop would take.
   *
   * Derived from the sheet every render rather than kept anywhere. The server derives the
   * same list from the same sheet when it pays, which is what stops the two disagreeing -
   * see the note at the top of ownedItems.ts.
   */
  // A custom system's items installed (7e4c) stay on the sheet, never sold: the server refuses them too.
  const installed = sheet ? installedNames(customTemplate(system)?.items, itemsWorkedOn(sheet.data as Record<string, unknown>)) : new Set<string>();
  const owned = sheet ? ownedItems(sheet.data as Record<string, unknown>, system).filter((l) => !installed.has(l.label.trim().toLowerCase())) : [];
  // What it buys back (8a7b1b): what it sells, or with BUYS ANYTHING every priced thing.
  const sellable = sellableAt(owned, boughtIn(buildingType, system, catalogues));
  const sellQuery = sellFilter.trim().toLowerCase();
  /** The sell list as shown: narrowed by its filter. Totals still count the whole list. */
  const shownSellable = sellQuery ? sellable.filter((l) => l.label.toLowerCase().includes(sellQuery)) : sellable;

  // What the server would refuse this shopper (9d3e): a spell not for their classes or in their book, a thing shops don't buy back.
  const traded = (sheet?.data ?? {}) as Record<string, unknown>;
  const trade = useShopTrade(socket, !!sheet && !!customTemplate(system)?.items, JSON.stringify([traded.inventory, traded._choices, traded._learned, traded._worked]));
  /** One of a spells' shelf's lines to this shopper, or undefined for anything else. */
  const spellTrade = (shelfOfIt: string, name: unknown): SpellTrade | undefined => (itemTypeOfShelf(system, shelfOfIt)?.cast === 'pools' ? trade.buy[tradeKey(name)] : undefined);
  /** FOR ME (answer 5A): a spells' shelf narrowed to what they may buy. */
  const [forMe, setForMe] = useState(false);

  /** How many of each owned line are in the cart to be sold, by line key. */
  const basket = sellCounts(cartSells);

  /**
   * Put one more of an owned line in the cart to sell, or take the last one back out.
   *
   * Never past what they own: a cart that says three when they own two is a question they
   * should never be asked. Each one sold is its own cart line, so installed chrome can be
   * marked on exactly the piece that is installed.
   */
  const stage = (key: string, delta: number) => {
    const line = sellable.find((l) => l.key === key);
    if (!line) return;
    setRefused(null);
    setReceipt(null);
    if (delta < 0) {
      setCartSells((c) => {
        const i = c.map((s) => s.line.key).lastIndexOf(key);
        return i < 0 ? c : c.filter((_, n) => n !== i);
      });
      return;
    }
    const unit = basket[key] ?? 0;
    if (unit >= line.qty) return;
    // The server empties a line in the order its places are listed; so does this.
    let skip = unit;
    let installed = false;
    for (const at of line.at) {
      if (skip < at.qty) { installed = !!at.placed; break; }
      skip -= at.qty;
    }
    nextSellUid.current += 1;
    const uid = nextSellUid.current;
    setCartSells((c) => [...c, {
      uid, line, installed,
      each: line.unitPrice === null ? 0 : buybackValue(line.unitPrice, pct),
    }]);
    if (tab !== 'cart') setCartNews(true);
  };

  // ────────────────────────────────────────────────────────────────── checkout ───

  const totals = cartTotals(cartBuys, cartSells);
  const cartCount = cartBuys.reduce((n, l) => n + l.qty, 0) + cartSells.length;
  /**
   * What the character would carry after checkout. CWN counts encumbrance and nobody else
   * does, so no other game shows the meter. Past the limit is shown in red always, and
   * stops the checkout only where the table's house rule enforces it.
   */
  const carry = book && sheet ? cartCarry(sheet.data as Record<string, unknown>, cartBuys, cartSells) : null;
  const carryBlocks = !!carry && encumbranceEnforced && carry.over;

  /** Short of the total, overdraft allowed: how to cover it is asked once, here. */
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  /**
   * A total the server worked out differently from the one on screen, because a price
   * changed while the cart sat here. Shown to the player; checking out again agrees to it.
   */
  const [repriced, setRepriced] = useState<number | null>(null);
  /** The same in a custom system's currencies: the server's total for each currency it repriced. */
  const [repricedIn, setRepricedIn] = useState<Record<string, number>>({});
  /** How each currency the cart is short in is to be covered, as the player picked it. */
  const [settleIn, setSettleIn] = useState<Record<string, Settle>>({});
  /**
   * The cart's totals in a custom system's currencies (3c2b4): one per currency it touches, the
   * main one first, each with its shortfall and the ways that currency allows covering it. Worked
   * out as the server will (shopCart.ts cartTotalsIn); none with today's single money.
   */
  const perCurrency: CurrencyTotal[] = inCurrencies
    ? cartTotalsIn(cartBuys, cartSells, currencies, currencyOf, accountsIn, repricedIn) : [];
  /** What the checkout's answer is read against, as it is now rather than when it was sent. */
  const moneyNow = React.useRef({ perCurrency, currencies, currencyOf });
  moneyNow.current = { perCurrency, currencies, currencyOf };
  /** What the last checkout came to, itemised, until something else happens. */
  const [receipt, setReceipt] = useState<CartReceipt | null>(null);
  /**
   * Another shop opened into this same window starts clean. Its shelves are different, so a
   * cart from the last one would only be refused at checkout, and its receipt is not this
   * shop's. Closing the window does the same by throwing the state away.
   */
  const shopSeen = React.useRef(locationId);
  useEffect(() => {
    if (shopSeen.current === locationId) return;
    shopSeen.current = locationId;
    setCartBuys([]);
    setCartSells([]);
    setReceipt(null);
    setCartNews(false);
    setRefused(null);
  }, [locationId]);
  /**
   * Bought things still to be written onto the sheet, one per render so each sees the last: only where the server didn't
   * place them itself (8n6b; an older server that doesn't answer `placed`). It places them in the checkout now.
   */
  const [placing, setPlacing] = useState<Array<() => void>>([]);
  const checkoutTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (checkoutTimer.current) clearTimeout(checkoutTimer.current); }, []);
  const cartNow = React.useRef({ buys: cartBuys, sells: cartSells });
  cartNow.current = { buys: cartBuys, sells: cartSells };

  // Changing the cart makes an agreed new total meaningless: it is worked out afresh.
  useEffect(() => { setRepriced(null); setRepricedIn({}); setSettleIn({}); setAsking(false); }, [cartBuys, cartSells]);

  const checkout = (settle?: Settle) => {
    if (!cartCount || busy) return;
    if (carryBlocks) {
      setRefused('Too much to carry — take something out of the cart, or sell something with it.');
      return;
    }
    if (inCurrencies) {
      // A currency short with no way to cover it refuses the whole cart, named; one that can be
      // covered is asked about, all of them at once, before anything is sent.
      const hopeless = perCurrency.find((t) => t.short && !t.options.length);
      if (hopeless) { setRefused(cartRefusal('funds', hopeless)); return; }
      const shorts = perCurrency.filter((t) => t.short);
      if (!shorts.every((t) => settleIn[t.currency.id])) { setAsking(true); return; }
      send(
        Object.fromEntries(shorts.map((t) => [t.currency.id, settleIn[t.currency.id]])),
        Object.fromEntries(perCurrency.map((t) => [t.currency.id, t.net])),
      );
      return;
    }
    const net = repriced ?? totals.net;
    const balance = account?.balance ?? 0;
    if (net > balance && !settle) {
      if (!overdraftAllowed) {
        setRefused(`Not enough ${moneyWord} — the cart comes to ${money(net)} and you have ${money(balance)}.`);
        return;
      }
      // Asked rather than assumed. Debt and a negative balance are different problems.
      setAsking(true);
      return;
    }
    send(settle, net);
  };

  /** Send the cart, with how any shortfall is covered and the total the player was shown. */
  const send = (settle: Settle | Record<string, Settle> | undefined, expectedNet: number | Record<string, number>) => {
    setAsking(false);
    setRefused(null);
    setReceipt(null);
    setBusy(true);
    /**
     * No answer at all is its own case. A server still running code from before the cart
     * has no checkout to answer with, and the window used to sit on CHECKING OUT forever.
     * It cannot know whether anything was charged, so it says to look rather than guess.
     */
    if (checkoutTimer.current) clearTimeout(checkoutTimer.current);
    checkoutTimer.current = setTimeout(() => {
      checkoutTimer.current = null;
      setBusy(false);
      setRefused(`The ${shopWord} did not answer. Check your balance before trying again — if the server was just updated, it needs restarting.`);
    }, CHECKOUT_TIMEOUT_MS);
    socket?.emit('checkoutShop', {
      locationId,
      buys: cartBuys.map(({ catalogue, itemId, qty }) => ({ catalogue, itemId, qty })),
      sells: groupSells(cartSells),
      settle,
      expectedNet,
      // What is bought placed by the server, in the checkout (8n6a): in the game that took the money, nothing left to
      // place once it answers (found by the two-games journey, 2026-11-23).
      place: true,
    });
  };

  const clearCart = () => {
    setCartBuys([]);
    setCartSells([]);
    setRefused(null);
  };

  useEffect(() => {
    if (!socket) return;
    const onCheckout = (res: {
      ok: boolean; reason?: RefusalReason | 'total_changed' | 'no_room' | 'not_for_them' | 'not_bought'; net?: number; buyTotal?: number;
      payout?: number; balance?: number; debt?: number; settled?: Settle; fromBody?: number;
      buys?: { catalogue: string; itemId: string; qty: number; price: number }[];
      /** In a custom system's currencies: the one a refusal is about, and each one's outcome. */
      currency?: string;
      currencies?: Record<string, { net: number; balance: number; debt: number; settled?: Settle }>;
      /** The server placed what was bought (8n6a); and why not, where it wouldn't fit. */
      placed?: boolean; message?: string;
    }) => {
      if (checkoutTimer.current) { clearTimeout(checkoutTimer.current); checkoutTimer.current = null; }
      setBusy(false);
      const now = moneyNow.current;
      if (!res.ok) {
        // A refusal about one currency says so in it, with the server's own total for it.
        const about = res.currency ? now.perCurrency.find((t) => t.currency.id === res.currency) : undefined;
        if (about) {
          const net = res.net === undefined ? about.net : Number(res.net) || 0;
          if (res.reason === 'total_changed') setRepricedIn((r) => ({ ...r, [about.currency.id]: net }));
          const said = cartRefusal(String(res.reason), { ...about, net });
          if (said) { setRefused(said); return; }
        }
        // Something bought wouldn't fit on the sheet (8n6a): the server's reason, refused before anything was charged.
        if (res.reason === 'no_room') { setRefused(`${res.message || 'There is no room on your sheet for that.'} Nothing was charged.`); return; }
        // A spell not for them, or something shops don't buy back (9d3e): the server's own words.
        if ((res.reason === 'not_for_them' || res.reason === 'not_bought') && res.message) { setRefused(`${res.message} Nothing was bought or sold.`); return; }
        if (res.reason === 'total_changed') {
          setRepriced(Number(res.net) || 0);
          setRefused(`Prices changed while this sat in the cart — it now comes to ${money(Number(res.net) || 0)}. Check it, then CHECK OUT again.`);
        } else {
          setRefused(refusalText(word)[res.reason as RefusalReason] ?? 'The checkout did not go through. Nothing was charged.');
        }
        return;
      }
      const { buys, sells } = cartNow.current;
      // Only now does any of it exist. Paid for, then owned: placed by the server already (8n6b), or here by an older one's.
      if (res.placed !== true) setPlacing(buys.flatMap((l) => Array.from({ length: l.qty }, () => l.place)));
      // In a custom system's currencies, every line in its catalogue's and a total for each
      // currency the checkout touched, the main one first.
      const outcome = res.currencies;
      const lineCurrency = (catalogue: string | null) => (outcome ? now.currencyOf(catalogue) : undefined);
      setReceipt({
        at: new Date(),
        buys: buys.map((l) => ({
          label: l.label, qty: l.qty,
          price: res.buys?.find((b) => b.catalogue === l.catalogue && b.itemId === l.itemId)?.price ?? l.price,
          ...(outcome ? { currency: lineCurrency(l.catalogue) } : {}),
        })),
        sells: sells.map((s) => ({
          label: s.line.label, each: s.each, installed: s.installed,
          ...(outcome ? { currency: lineCurrency(s.line.catalogue) } : {}),
        })),
        ...(outcome ? {
          currencies: now.currencies.filter((c) => outcome[c.id]).map((c) => ({
            currency: c, net: Number(outcome[c.id].net) || 0, balance: Number(outcome[c.id].balance) || 0,
            debt: Number(outcome[c.id].debt) || 0, settled: outcome[c.id].settled,
          })),
        } : {}),
        buyTotal: Number(res.buyTotal) || 0,
        payout: Number(res.payout) || 0,
        net: Number(res.net) || 0,
        balance: Number(res.balance) || 0,
        debt: Number(res.debt) || 0,
        settled: res.settled,
        fromBody: Number(res.fromBody) || 0,
      });
      setCartBuys([]);
      setCartSells([]);
      setRefused(null);
    };
    socket.on('shopCheckout', onCheckout);
    return () => { socket.off?.('shopCheckout', onCheckout); };
  }, [socket]);

  useEffect(() => {
    if (!placing.length) return;
    placing[0]();
    setPlacing((p) => p.slice(1));
  }, [placing]);

  // ---------------------------------------------------------------- weapons

  /**
   * How many of a weapon the character already has, carried or stashed.
   *
   * Counted off the sheet rather than off what was clicked this visit, so deleting one
   * from the sheet is reflected on the shelf. The shop is showing what you own, not what
   * you have pressed.
   */
  const ownedCount = (weaponName: string): number => {
    if (!sheet) return 0;
    const data = sheet.data as Record<string, unknown>;
    let n = readStash(data).filter((x) => x.name === weaponName).length;
    for (let i = 1; i <= CWN_WEAPON_ROWS; i += 1) {
      if (String(data[`weapon${i}_name`] ?? '').trim() === weaponName) n += 1;
    }
    return n;
  };

  /**
   * Why this weapon cannot be bought, or null.
   *
   * Two limits, and the second only where the table asked for it. A shop that took the
   * money and quietly dropped the gun would be worse than one that says no.
   */
  const refuseReason = (w: CwnWeaponPreset): string | null => {
    if (!sheet) return 'No character sheet loaded.';
    const data = sheet.data as Record<string, unknown>;
    // Counting what the cart already wants, or two guns would be sold into one free slot.
    if (freeWeaponRows(data) - slotsWanted(cartBuys, 'weapon') <= 0) {
      return `No free weapon slot — all ${CWN_WEAPON_ROWS} are full or already in the cart. Stash one first.`;
    }
    if (encumbranceEnforced) {
      // It arrives Stowed, so it is the Stowed allowance it has to fit inside - after
      // everything else in the cart has arrived too.
      const used = cartCarry(data, cartBuys, cartSells).stowed;
      const max = encLimits(data).stowed;
      const cost = Number(w.enc) || 0;
      if (used + cost > max) {
        return `Too much to carry — ${w.name} is ${cost} Enc and you have ${Math.max(0, max - used)} of ${max} Stowed free.`;
      }
    }
    return null;
  };

  /**
   * Bought weapons go into a carried row, Stowed.
   *
   * You are walking out of the shop with it. Stowed rather than Readied because it is in
   * a bag until you decide otherwise, which is also the more forgiving of the two limits.
   */
  const buyWeapon = (w: CwnWeaponPreset) => {
    // Checked before the money moves: a full weapon rack is a reason not to sell, not
    // something to discover after the account has been debited.
    const why = refuseReason(w);
    if (why) { setRefused(why); return; }
    purchase('weapons', w.id, w.name, w.price, () => placeFromBook('weapons', w), { enc: Number(w.enc) || 0, slot: 'weapon' });
  };

  const weaponShelf: Shelf<CwnWeaponPreset> = {
    id: 'weapons',
    rows: CWN_WEAPONS,
    rowKey: (w) => w.id,
    columns: {
      name: { label: 'NAME', value: (w) => w.name, first: 'asc' },
      dmg: { label: 'DMG', value: (w) => w.dmg, render: (w) => w.dmg || '—', first: 'asc' },
      // The first number is what matters: 10/80 is a short-range weapon whatever its long is.
      range: {
        label: 'RANGE', value: (w) => Number(w.range.split('/')[0]) || 0, numeric: true,
        first: 'desc', render: (w) => w.range || '—',
      },
      mag: {
        label: 'MAG', value: (w) => Number(w.mag) || 0, numeric: true, first: 'desc',
        align: 'right', render: (w) => w.mag || '—',
      },
      enc: { label: 'ENC', value: (w) => Number(w.enc) || 0, numeric: true, first: 'asc', align: 'right' },
      price: { label: 'PRICE', value: (w) => w.price, numeric: true, first: 'desc', align: 'right', render: (w) => credits(w.price) },
      note: { label: 'NOTE', value: (w) => w.note, first: 'asc' },
      // Its own column, because hanging it off the BUY button moved the button every time
      // somebody bought something.
      owned: {
        label: 'OWNED', value: (w) => ownedCount(w.name), numeric: true, first: 'desc',
        align: 'right', render: (w) => (ownedCount(w.name) > 0 ? `x${ownedCount(w.name)}` : ''),
      },
    },
    matches: (w, q) =>
      w.name.toLowerCase().includes(q) || w.note.toLowerCase().includes(q)
      || w.category.includes(q),
    buy: buyWeapon,
    notice: 'GOES INTO A WEAPON SLOT, STOWED',
    filterHint: 'Filter by name, note or kind',
    // RANGE and MAG are shown and not bought: the sheet has no field for either, and
    // picking a rifle without knowing its range is not a choice. Said here rather than
    // discovered when they fail to appear.
    note: 'Range and magazine are printed for reference — the sheet has nowhere to keep them yet.',
    controls: (
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBottom: 6 }}>
        {(['ranged', 'melee'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`utility-btn ${kinds[k] ? 'active' : ''}`}
            aria-pressed={kinds[k]}
            onClick={() => setKinds((s) => ({ ...s, [k]: !s[k] }))}
            style={{ ...mono(12), padding: '2px 10px', letterSpacing: 1 }}
          >{k.toUpperCase()}</button>
        ))}
      </div>
    ),
  };

  // ---------------------------------------------------------- pharmaceuticals

  /**
   * How many doses of a drug the character owns.
   *
   * Read off the inventory, stash included: the shelf is showing what you own, and a box
   * of stims in a locker is still yours. That is deliberately wider than what the sheet
   * will let you inject, which is the carried rows only.
   */
  const ownedDoses = (drugId: string): number => {
    if (!sheet) return 0;
    return readInventory(sheet.data as Record<string, unknown>)
      .filter((item) => pharmaByName(item.name)?.id === drugId)
      .reduce((n, item) => n + item.qty, 0);
  };

  /**
   * A dose goes into the inventory, because that is what a dose is.
   *
   * No refusal here, unlike the gun shop. That one had to say no because weapon slots are
   * finite; drugs are pocket-sized, the book's own rule is that any reasonable number of
   * such things can be carried, and there is nothing for a purchase to fail against.
   */
  const pharmaShelf: Shelf<Pharmaceutical> = {
    id: 'pharmaceuticals',
    rows: CWN_PHARMACEUTICALS,
    rowKey: (p) => p.id,
    columns: {
      name: {
        label: 'NAME', value: (p) => p.label, first: 'asc',
        render: (p) => (
          <>
            {p.label}
            {/* The book's @: you cannot simply walk in and buy this one. */}
            {p.rare && <span style={{ color: 'var(--warning)' }} title="Needs a Contact to obtain"> @</span>}
            {/* Four of these are poisons. Worth knowing at the counter rather than after
                you have swallowed one yourself. */}
            {p.hostile && (
              <span style={{ color: 'var(--danger)' }} title="Hostile — administered to someone else"> ☠</span>
            )}
          </>
        ),
      },
      price: { label: 'PRICE', value: (p) => p.cost, numeric: true, first: 'desc', align: 'right', render: (p) => credits(p.cost) },
      // "None" is a real answer and a useful one to sort to the top - it means anyone can
      // administer it. Sorted as -1 so it lands below Heal-0 rather than being read as blank.
      heal: {
        label: 'HEAL', value: (p) => (p.heal === null ? -1 : p.heal), numeric: true,
        first: 'asc', align: 'right', render: (p) => (p.heal === null ? '—' : `Heal-${p.heal}`),
      },
      lasts: {
        label: 'LASTS', value: (p) => p.duration, first: 'asc',
        render: (p) => (p.duration === 'instant' ? '—' : p.duration),
      },
      // Clipped to one line with the whole thing on hover. These are the book's paragraphs,
      // not the one-liners the cyberware shelf carries - Reset's runs to four hundred
      // characters, and a row that tall makes the shelf unreadable.
      effect: { label: 'EFFECT', value: (p) => p.effect, first: 'asc', clip: 340 },
      owned: {
        label: 'OWNED', value: (p) => ownedDoses(p.id), numeric: true, first: 'desc',
        align: 'right', render: (p) => (ownedDoses(p.id) > 0 ? `x${ownedDoses(p.id)}` : ''),
      },
    },
    matches: (p, q) => p.label.toLowerCase().includes(q) || p.effect.toLowerCase().includes(q),
    buy: (p) => purchase('pharmaceuticals', p.id, p.label, p.cost, () => placeFromBook('pharmaceuticals', p)),
    notice: 'A DOSE GOES INTO YOUR INVENTORY, STOWED',
    filterHint: 'Filter by name or effect',
    // Said on the shelf, because the table sells sixteen and the sheet rolls with three.
    // A player choosing Psycho should know what they are getting.
    note: 'Boneshaker, Olympus and Avalanche change a number the app rolls with. The rest '
      + 'carry their text for the table to rule on.',
  };

  // -------------------------------------------------------------- cyberware

  const cyberShelf: Shelf<CwnCyberPreset> = {
    id: 'cyberware',
    rows: CWN_CYBERWARE,
    rowKey: (c) => c.id,
    columns: {
      name: { label: 'NAME', value: (c) => c.name, first: 'asc' },
      type: { label: 'TYPE', value: (c) => c.type, first: 'asc', render: (c) => c.type.toUpperCase() },
      strain: { label: 'STRAIN', value: (c) => c.strain, numeric: true, first: 'asc', align: 'right' },
      price: { label: 'PRICE', value: (c) => c.price, numeric: true, first: 'desc', align: 'right', render: (c) => credits(c.price) },
      effect: { label: 'EFFECT', value: (c) => c.effect, first: 'asc' },
    },
    matches: (c, q) => c.name.toLowerCase().includes(q) || c.effect.toLowerCase().includes(q),
    countKey: (c) => c.id,
    // Unplaced: owning a piece and having it in your body are two different facts (bookPlacement.ts).
    buy: (item) => purchase('cyberware', item.id, item.name, item.price, () => placeFromBook('cyberware', item)),
    notice: 'GOES INTO YOUR AUGMENTS, UNPLACED — BUYING IS NOT SURGERY',
    filterHint: 'Filter by name or effect',
  };

  // ------------------------------------------------------------------ armor

  /** How many of a named thing the inventory is holding, stash included. */
  const ownedNamed = (label: string): number => {
    if (!sheet) return 0;
    return readInventory(sheet.data as Record<string, unknown>)
      .filter((item) => item.name === label)
      .reduce((n, item) => n + item.qty, 0);
  };

  const GROUP_LABEL: Record<ArmorPreset['group'], string> = {
    civilian: 'CIVILIAN', suit: 'SUIT', accessory: 'ACCESSORY',
  };

  /**
   * Armor goes into the inventory rather than onto the AC fields.
   *
   * The same split the ripperdoc uses: buying a thing and wearing it are two decisions,
   * you can only wear one set at a time, and the sheet's armor fields are the player's to
   * set. A shop that overwrote your AC because you bought a spare jacket would be wrong.
   */
  const armorShelf: Shelf<ArmorPreset> = {
    id: 'armor',
    rows: CWN_ARMOR,
    rowKey: (a) => a.id,
    columns: {
      name: {
        label: 'NAME', value: (a) => a.label, first: 'asc',
        render: (a) => (
          <>
            {a.label}
            {/* The book's @: needs a Contact or some other special opportunity. */}
            {a.rare && <span style={{ color: 'var(--warning)' }} title="Needs a Contact to purchase"> @</span>}
            {/* The book's H: -1 to every Sneak and Exert check, and they stack. */}
            {a.heavy && <span style={{ color: 'var(--danger)' }} title="Heavy — -1 to Sneak and Exert"> H</span>}
          </>
        ),
      },
      group: { label: 'KIND', value: (a) => a.group, first: 'asc', render: (a) => GROUP_LABEL[a.group] },
      // Accessories add rather than set, so "+2" and "12" are different kinds of number
      // and the shelf has to say which it is printing.
      rac: { label: 'R.AC', value: (a) => a.rangedAc, numeric: true, first: 'desc', align: 'right', render: (a) => acText(a, 'ranged') },
      mac: { label: 'M.AC', value: (a) => a.meleeAc, numeric: true, first: 'desc', align: 'right', render: (a) => acText(a, 'melee') },
      soak: { label: 'SOAK', value: (a) => a.soak, numeric: true, first: 'desc', align: 'right' },
      enc: { label: 'ENC', value: (a) => a.enc, numeric: true, first: 'asc', align: 'right' },
      tt: {
        label: 'TT', value: (a) => a.traumaTargetMod, numeric: true, first: 'desc', align: 'right',
        render: (a) => (a.traumaTargetMod ? `+${a.traumaTargetMod}` : '—'),
      },
      subtle: {
        label: 'SUBTLE?', value: (a) => (a.subtle ? 'Subtle' : 'Obvious'), first: 'asc',
        render: (a) => (
          <span style={{ color: a.subtle ? 'var(--cyan)' : 'var(--grid-section)' }}>
            {a.subtle ? 'SUBTLE' : 'OBVIOUS'}
          </span>
        ),
      },
      price: { label: 'PRICE', value: (a) => a.cost, numeric: true, first: 'desc', align: 'right', render: (a) => credits(a.cost) },
      owned: {
        label: 'OWNED', value: (a) => ownedNamed(a.label), numeric: true, first: 'desc',
        align: 'right', render: (a) => (ownedNamed(a.label) > 0 ? `x${ownedNamed(a.label)}` : ''),
      },
    },
    matches: (a, q) => a.label.toLowerCase().includes(q) || a.group.includes(q),
    buy: (a) => purchase('armor', a.id, a.label, a.cost, () => placeFromBook('armor', a), { enc: Number(a.enc) || 0 }),
    notice: 'GOES INTO YOUR INVENTORY, STOWED — IT DOES NOT SET YOUR AC',
    filterHint: 'Filter by name or kind',
    note: (
      <>
        Buying does not set your AC — armor goes into your inventory and the sheet&apos;s
        armor fields stay yours. NS accessories cannot be added to suit armor.
        {' '}<span style={{ color: 'var(--warning)' }}>{OBSOLETE_TECH.label}:</span>{' '}
        {OBSOLETE_TECH.effect} Not on the shelf, because the penalties are rolled after the
        sale.
      </>
    ),
  };

  // ------------------------------------------------------------------- gear

  const gearShelf: Shelf<GearItem> = {
    id: 'gear',
    rows: CWN_GEAR,
    rowKey: (g) => g.id,
    columns: {
      name: { label: 'NAME', value: (g) => g.label, first: 'asc' },
      price: { label: 'PRICE', value: (g) => g.cost, numeric: true, first: 'desc', align: 'right', render: (g) => credits(g.cost) },
      enc: { label: 'ENC', value: (g) => g.enc, numeric: true, first: 'asc', align: 'right', render: encText },
      note: { label: 'NOTE', value: (g) => g.note, first: 'asc', clip: 380 },
      owned: {
        label: 'OWNED', value: (g) => ownedNamed(g.label), numeric: true, first: 'desc',
        align: 'right', render: (g) => (ownedNamed(g.label) > 0 ? `x${ownedNamed(g.label)}` : ''),
      },
    },
    matches: (g, q) => g.label.toLowerCase().includes(q) || g.note.toLowerCase().includes(q),
    buy: (g) => purchase('gear', g.id, g.label, g.cost, () => placeFromBook('gear', g), { enc: g.encNote ? 0 : Number(g.enc) || 0 }),
    notice: 'GOES INTO YOUR INVENTORY, STOWED',
    filterHint: 'Filter by name or what it does',
    note: ENC_FOOTNOTE,
  };

  // ------------------------------------------------------------------- mods

  /**
   * The two mod tables, p58 and p59.
   *
   * One shelf builder for both: they are one page in the book split in half, they share an
   * interface, and the only thing that differs is which list and which shop.
   *
   * A bought mod goes into the inventory as a part. Fitting it is a Fix check at a bench,
   * not something a counter does, and the sheet already owns where a fitted mod lives.
   */
  const modShelf = (id: ShopStock, rows: GearMod[], fits: string): Shelf<GearMod> => ({
    id,
    rows,
    rowKey: (m) => m.id,
    columns: {
      name: { label: 'NAME', value: (m) => m.label, first: 'asc' },
      skill: { label: 'SKILL', value: (m) => m.skill, first: 'asc' },
      price: { label: 'PRICE', value: (m) => m.cost, numeric: true, first: 'desc', align: 'right', render: (m) => credits(m.cost) },
      // Tech 0 is "anyone can source the parts", which is worth showing as a word rather
      // than as a zero that reads like a missing value.
      tech: {
        label: 'TECH', value: (m) => m.tech, numeric: true, first: 'asc', align: 'right',
        render: (m) => (m.tech ? `TL${m.tech}` : '—'),
      },
      effect: { label: 'EFFECT', value: (m) => m.effect, first: 'asc', clip: 360 },
      requires: {
        label: 'FITS', value: (m) => m.requires ?? '', first: 'asc',
        render: (m) => (
          <span style={{ color: 'var(--grid-section)' }}>{m.requires ?? 'any'}</span>
        ),
      },
      owned: {
        label: 'OWNED', value: (m) => ownedNamed(m.label), numeric: true, first: 'desc',
        align: 'right', render: (m) => (ownedNamed(m.label) > 0 ? `x${ownedNamed(m.label)}` : ''),
      },
    },
    matches: (m, q) => m.label.toLowerCase().includes(q) || m.effect.toLowerCase().includes(q),
    buy: (m) => purchase(id, m.id, m.label, m.cost, () => placeFromBook(id, m)),
    notice: 'GOES INTO YOUR INVENTORY, UNFITTED',
    filterHint: 'Filter by name or effect',
    note: `Buying a mod is not fitting it — that is a ${fits} check at a bench, and the `
      + 'sheet is where a fitted mod goes. A given mod can only be added once to any one item.',
  });

  // --------------------------------------------------------------- vehicles

  /**
   * How many vehicle slots are empty.
   *
   * A slot is free when it has no name. The sheet writes the preset's label into the name
   * on selection, so "has a name" and "has a vehicle" are the same question.
   */
  const freeVehicleSlots = (data: Record<string, unknown>): number => {
    let n = 0;
    for (let i = 1; i <= CWN_VEHICLE_ROWS; i += 1) if (!String(data[`vehicle${i}_name`] ?? '').trim()) n += 1;
    return n;
  };

  /** How many of a preset the character already has parked, by type rather than by name. */
  const ownedVehicles = (preset: VehiclePreset): number => {
    if (!sheet) return 0;
    const data = sheet.data as Record<string, unknown>;
    let n = 0;
    for (let i = 1; i <= CWN_VEHICLE_ROWS; i += 1) {
      if (String(data[`vehicle${i}_type`] ?? '') === preset.id) n += 1;
    }
    return n;
  };

  /**
   * A bought vehicle fills a vehicle slot on the sheet.
   *
   * This shelf was left out of the first pass on the grounds that a vehicle is its own
   * sheet rather than a row - which was wrong. It is the same move the gun shop already
   * makes: find the first free numbered slot and write the block into it (bookPlacement.ts). `presetFields`
   * is the sheet's own function for exactly this, the one the TYPE dropdown calls, so the
   * shop cannot fill a vehicle in differently from the sheet.
   *
   * The * and ** vehicles carry an immunity instead of an Armour Rating, and the note is
   * where that rule lives. A Tank bought without it would silently lose the line that says
   * small arms cannot hurt it.
   */
  const buyVehicle = (preset: VehiclePreset) => {
    if (!sheet) { setRefused('No character sheet loaded.'); return; }
    // Checked before the money moves, like the weapon rack.
    if (freeVehicleSlots((sheet.data ?? {}) as Record<string, unknown>) - slotsWanted(cartBuys, 'vehicle') <= 0) {
      setRefused(
        `No free vehicle slot — all ${CWN_VEHICLE_ROWS} are full or already in the cart. Clear one on the sheet first.`,
      );
      return;
    }
    purchase('vehicles', preset.id, preset.label, preset.cost, () => placeFromBook('vehicles', preset), { slot: 'vehicle' });
  };

  const vehicleShelf: Shelf<VehiclePreset> = {
    id: 'vehicles',
    rows: VEHICLE_PRESETS,
    rowKey: (v) => v.id,
    columns: {
      name: { label: 'NAME', value: (v) => v.label, first: 'asc' },
      price: { label: 'PRICE', value: (v) => v.cost, numeric: true, first: 'desc', align: 'right', render: (v) => credits(v.cost) },
      spd: { label: 'SPD', value: (v) => v.spd, numeric: true, first: 'desc', align: 'right' },
      // Null armor is an immunity rather than a zero - the note column carries the rule.
      armor: {
        label: 'AR', value: (v) => (v.armor === null ? '' : v.armor), numeric: true,
        first: 'desc', align: 'right', render: (v) => (v.armor === null ? '*' : v.armor),
      },
      ac: { label: 'AC', value: (v) => v.ac, numeric: true, first: 'desc', align: 'right' },
      hp: { label: 'HP', value: (v) => v.hp, numeric: true, first: 'desc', align: 'right' },
      tt: { label: 'TT', value: (v) => v.tt, numeric: true, first: 'desc', align: 'right' },
      crew: { label: 'CREW', value: (v) => v.crew, numeric: true, first: 'desc', align: 'right' },
      // Hardpoints are not gunners: a Tank is crew 3 with 3 mounts and can never drive and
      // man every gun at once. Worth seeing before you buy one.
      hrdpt: { label: 'HRD', value: (v) => v.hrdpt, numeric: true, first: 'desc', align: 'right' },
      // What the hull has to spend on the fittings and mounts sold on the next tab along.
      pow: { label: 'POW', value: (v) => v.pow, numeric: true, first: 'desc', align: 'right' },
      mass: { label: 'MASS', value: (v) => v.mass, numeric: true, first: 'desc', align: 'right' },
      size: { label: 'SIZE', value: (v) => v.size, first: 'asc' },
      owned: {
        label: 'OWNED', value: ownedVehicles, numeric: true, first: 'desc',
        align: 'right', render: (v) => (ownedVehicles(v) > 0 ? `x${ownedVehicles(v)}` : ''),
      },
    },
    matches: (v, q) => v.label.toLowerCase().includes(q) || v.art.includes(q) || v.size.toLowerCase() === q,
    buy: buyVehicle,
    notice: `FILLS ONE OF YOUR ${CWN_VEHICLE_ROWS} VEHICLE SLOTS`,
    filterHint: 'Filter by name, kind or size',
    note: 'AR shown as * is an immunity rather than a rating — the rule goes into that '
      + "vehicle's notes when you buy it. POW and MASS are the budget its fittings and "
      + 'mounts spend, and HRD is how many Heavy weapons it can mount, not how many it can crew.',
  };

  const fittingShelf: Shelf<VehicleFitting> = {
    id: 'vehicle_fittings',
    rows: VEHICLE_FITTINGS,
    rowKey: (f) => f.id,
    columns: {
      name: { label: 'NAME', value: (f) => f.label, first: 'asc' },
      price: { label: 'PRICE', value: (f) => f.cost, numeric: true, first: 'desc', align: 'right', render: (f) => credits(f.cost) },
      power: { label: 'POW', value: (f) => f.power, numeric: true, first: 'asc', align: 'right' },
      mass: { label: 'MASS', value: (f) => f.mass, numeric: true, first: 'asc', align: 'right' },
      size: { label: 'MIN', value: (f) => f.minSize, first: 'asc' },
      effect: { label: 'EFFECT', value: (f) => f.effect, first: 'asc', clip: 360 },
      owned: {
        label: 'OWNED', value: (f) => ownedNamed(f.label), numeric: true, first: 'desc',
        align: 'right', render: (f) => (ownedNamed(f.label) > 0 ? `x${ownedNamed(f.label)}` : ''),
      },
    },
    matches: (f, q) => f.label.toLowerCase().includes(q) || f.effect.toLowerCase().includes(q),
    buy: (f) => purchase('vehicle_fittings', f.id, f.label, f.cost, () => placeFromBook('vehicle_fittings', f)),
    notice: 'GOES INTO YOUR INVENTORY, UNFITTED',
    filterHint: 'Filter by name or effect',
    note: 'POW and MASS are what the fitting costs the vehicle once installed, and MIN is '
      + 'the smallest hull that can take it. The vehicle sheet is where it gets fitted.',
  };

  const vehicleWeaponShelf: Shelf<VehicleWeapon> = {
    id: 'vehicle_weapons',
    rows: VEHICLE_WEAPONS,
    rowKey: (w) => w.id,
    columns: {
      name: { label: 'NAME', value: (w) => w.label, first: 'asc' },
      dmg: { label: 'DMG', value: (w) => w.dmg ?? '', first: 'asc', render: (w) => w.dmg || '—' },
      trauma: { label: 'TRAUMA', value: (w) => w.trauma ?? '', first: 'asc', render: (w) => w.trauma || '—' },
      range: { label: 'RANGE', value: (w) => w.range ?? '', first: 'asc', render: (w) => w.range || '—' },
      mag: {
        label: 'MAG', value: (w) => w.mag ?? '', numeric: true, first: 'desc', align: 'right',
        render: (w) => w.mag ?? '—',
      },
      // A hardpoint weapon with no price is one the book does not sell separately, which
      // credits() already prints as N/A rather than as free.
      price: {
        label: 'PRICE', value: (w) => w.cost ?? '', numeric: true, first: 'desc',
        align: 'right', render: (w) => (w.cost === undefined ? '—' : credits(w.cost)),
      },
      power: { label: 'POW', value: (w) => w.power, numeric: true, first: 'asc', align: 'right' },
      mass: { label: 'MASS', value: (w) => w.mass, numeric: true, first: 'asc', align: 'right' },
      size: { label: 'MIN', value: (w) => w.minSize, first: 'asc' },
      owned: {
        label: 'OWNED', value: (w) => ownedNamed(w.label), numeric: true, first: 'desc',
        align: 'right', render: (w) => (ownedNamed(w.label) > 0 ? `x${ownedNamed(w.label)}` : ''),
      },
    },
    matches: (w, q) => w.label.toLowerCase().includes(q) || (w.note ?? '').toLowerCase().includes(q),
    // A weapon the book prices as part of a hull rather than over a counter.
    buyable: (w) => w.cost !== undefined,
    buy: (w) => purchase('vehicle_weapons', w.id, w.label, w.cost ?? 0, () => placeFromBook('vehicle_weapons', w)),
    notice: 'GOES INTO YOUR INVENTORY, UNMOUNTED',
    filterHint: 'Filter by name or note',
    note: 'A line with no price is not sold separately — it comes with the hull. Mounting '
      + 'happens on the vehicle sheet, against its hardpoints and power.',
  };

  // ------------------------------------------------------- any other system

  /**
   * Write a placement onto the sheet.
   *
   * One field goes through the single-field save, which is the one that takes an array -
   * the cyberware table is one. Several go as one batch, because a dozen single saves fired
   * together race and all but the last are lost.
   */
  const applyPatch = (patch: Record<string, unknown>) => {
    const entries = Object.entries(patch);
    if (entries.length === 1) handleFieldChange?.(entries[0][0], entries[0][1] as never);
    else if (entries.length) handleFieldsChange?.(patch as Record<string, string | number>);
  };

  /**
   * One of a CWN book item, placed on the sheet as it stands now, the way its shelf places it
   * (sheets/bookPlacement.ts, which GIVE ITEM's server placement is held to). Runs once per unit
   * after checkout is paid; a full rack was refused before the money moved.
   */
  const placeFromBook = (catalogue: ShopStock, row: { id: string }) => {
    const placed = placeBook(catalogue, row as BookRow, (sheetNow.current?.data ?? {}) as Record<string, unknown>);
    if (!placed.ok) return;
    setRefused(null);
    applyPatch(placed.patch);
  };

  /**
   * A shelf of whatever the GM uploaded, for a system with no book on this side.
   *
   * The columns are the ones the catalogue file has for this system, so the shelf shows
   * exactly what the GM typed in. Where a bought item goes is `placeUploaded`'s business,
   * read from the system's own sheet template.
   */
  const uploadedShelf = (id: ShopStock): Shelf<UploadedEntry> => {
    // A type's shelf (8a7a2): the type's own columns, by their names, then the words.
    const itemType = itemTypeOfShelf(system, id);
    const typeColumns = itemType ? itemType.columns.map((c) => c.id) : [];
    const labelOf = (col: string) => itemType?.columns.find((c) => c.id === col)?.label ?? col.replace(/_/g, ' ').toUpperCase();
    const extra = itemType ? [...typeColumns, 'description'] : columnsFor(system, id).columns.slice(2);
    const rows = uploadedIn(id);
    const ownedOf = (e: UploadedEntry) => owned.find((l) => l.key === `${id}/${e.id}`)?.qty ?? 0;
    const columns: Record<string, ShelfColumn<UploadedEntry>> = {
      name: { label: 'NAME', value: (e) => e.name, first: 'asc' },
      // In the catalogue's own currency where the system has currencies (3c2b4).
      price: { label: 'PRICE', value: (e) => e.price, numeric: true, first: 'desc', align: 'right', render: (e) => priceIn(currencyOf(id), e.price) },
    };
    // What a type's columns hold that isn't a word or a number, in words (9d3e): CLASSES by name, a MARK yes, ITEMS NEEDED by name and how
    // many; on a spell, what the server says of its classes.
    const gameItems = customTemplate(system)?.items?.list ?? [];
    const said = (e: UploadedEntry, col: string): string => {
      const v = e.fields[col] as unknown;
      const column = itemType?.columns.find((c) => c.id === col) as { kind?: string; classes?: { id: string; label: string }[] } | undefined;
      if (column?.kind === 'classes') return (Array.isArray(v) ? v : []).map((id) => (column.classes ?? []).find((c) => c.id === id)?.label ?? String(id)).join(', ').toUpperCase() || (itemType?.cast === 'pools' ? 'ANYONE' : '');
      if (v === true) return 'YES';
      if (Array.isArray(v)) return v.map((n: { item?: string; count?: number }) => `${gameItems.find((i) => i.id === n?.item)?.label ?? n?.item ?? ''} ×${n?.count ?? 1}`).join(', ');
      // A {formula} in an item's words, as the shopper reads it (2026-12-22).
      if (col === 'description') return readWords(String(v ?? ''), workedOn(sheet?.data as Record<string, unknown> | undefined).words);
      return String(v ?? '');
    };
    for (const col of extra) {
      const cells = rows.map((e) => said(e, col)).filter(Boolean);
      // Sorted as numbers only when every filled cell is one - "3d6" is not.
      const numeric = cells.length > 0 && cells.every((v) => Number.isFinite(Number(v)));
      columns[col] = {
        label: labelOf(col).toUpperCase(),
        value: (e) => (numeric ? Number(e.fields[col]) || 0 : said(e, col)),
        render: (e) => said(e, col) || '—',
        numeric,
        first: numeric ? 'desc' : 'asc',
        ...(numeric ? { align: 'right' as const } : {}),
        ...(col === 'effect' || col === 'description' ? { clip: 360 } : {}),
      };
    }
    // A shelf of spells (9d3e): LEVEL 0 a cantrip.
    if (itemType?.cast === 'pools' && columns.level) {
      columns.level = { ...columns.level, render: (e) => (Number(e.fields.level) === 0 && e.fields.level !== undefined && e.fields.level !== '' ? 'CANTRIP' : String(e.fields.level ?? '') || '—') };
    }
    columns.owned = {
      label: 'OWNED', value: ownedOf, numeric: true, first: 'desc', align: 'right',
      render: (e) => (ownedOf(e) > 0 ? `x${ownedOf(e)}` : ''),
    };
    return {
      id,
      rows,
      columns,
      rowKey: (e) => e.id,
      matches: (e, q) => e.name.toLowerCase().includes(q)
        || Object.values(e.fields).some((v) => String(v).toLowerCase().includes(q)),
      buy: (e) => {
        if (!sheet) { setRefused('No character sheet loaded.'); return; }
        // Checked before the money moves: a full weapon rack is a reason not to sell.
        const first = placeUploaded(system, id, e, sheet.data as Record<string, unknown>, typeColumns);
        if (!first.ok) { setRefused(first.reason); return; }
        purchase(id, e.id, e.name, e.price, () => {
          const placed = placeUploaded(
            system, id, e, (sheetNow.current?.data ?? {}) as Record<string, unknown>, typeColumns,
          );
          if (placed.ok) applyPatch(placed.patch);
          else setRefused(`${placed.reason} It was paid for — ask your GM to add it by hand.`);
        });
      },
      notice: destinationOf(system, id),
      filterHint: 'Filter by name or anything on the line',
    };
  };

  // ------------------------------------------------------------------------

  /** Every CWN shelf, drawn from the book, by catalogue. */
  const BOOK_SHELVES: Partial<Record<ShopStock, AnyShelf>> = {
    cyberware: cyberShelf,
    weapons: weaponShelf,
    weapon_mods: modShelf('weapon_mods', CWN_WEAPON_MODS, 'Fix'),
    armor: armorShelf,
    armor_mods: modShelf('armor_mods', CWN_ARMOR_MODS, 'Fix'),
    pharmaceuticals: pharmaShelf,
    vehicles: vehicleShelf,
    vehicle_fittings: fittingShelf,
    vehicle_weapons: vehicleWeaponShelf,
    gear: gearShelf,
  };

  /** A catalogue's shelf, as it is drawn: the book's on CWN, the uploads (and the game's own items) anywhere else. */
  const baseOf = (id: ShopStock): AnyShelf | undefined => (book ? BOOK_SHELVES[id] : uploadedShelf(id));

  /**
   * The shelf, with whatever the GM uploaded added to it.
   *
   * Appended rather than merged into the catalogue modules, because the built-in tables are
   * compiled in and an upload is a separate thing that sits on top. An uploaded row with
   * the same id as a book one replaces it on the shelf, the same way the server prices it -
   * otherwise a house-ruled Heavy Pistol would be listed twice at two prices.
   *
   * The columns are whatever this shelf already draws. An uploaded entry carries its sheet
   * fields under the same names, so `dmg` lands in the DMG column with no mapping.
   */
  /**
   * Worked out on every render, and NOT memoised.
   *
   * A shelf carries its own `buy`, and that closure captures the balance, the sheet and
   * the handlers from the render it was made in. Memoising on the rows - which are a
   * stable module constant - handed back the first render's shelf forever, and the first
   * render happens before the balance has arrived. Every purchase then saw a zero balance
   * and refused. Filtering and sorting a few dozen rows is not worth that.
   */
  // Any of the shop's shelves (8a7c2), so QUICK FIND can look along every one of them.
  const shelfOf = (id: ShopStock): AnyShelf | undefined => {
    const base = baseOf(id);
    // Outside CWN the shelf already IS the uploads; there is no book to add them to.
    if (!base || !book) return base;
    const extra = uploadedIn(base.id);
    if (!extra.length) return base;

    // As a row of this shelf (bookPlacement.ts asBookRow), so it is placed the CWN way.
    const byId = new Map(base.rows.map((r: unknown) => [base.rowKey(r), r]));
    for (const e of extra) byId.set(e.id, asBookRow(e));
    return { ...base, rows: [...byId.values()] };
  };
  const shelf: AnyShelf | undefined = shelfId ? shelfOf(shelfId) : undefined;

  /** The open shelf, filtered and sorted. Small lists, so done plainly on each render. */
  // What the shelf is filtered by: a step behind what is typed (8n3), so a long shelf never holds up the box being typed in.
  const shownFilter = useDeferredValue(filter);
  // As every FIND box matches (findWords.ts, 8a7c2): every word typed, each by what the shelf searches or the shelf's name.
  const words = findWords(shownFilter);
  const shelfHas = (s: AnyShelf, row: unknown) => {
    const named = catalogueLabel(s.id, system).toLowerCase();
    return hasEvery(words, (w) => named.includes(w) || s.matches(row, w));
  };
  // A type's quick filters (8a7c3): each of its PICK ONE columns as buttons, ALL first.
  const pickColumns = shelf ? pickColumnsOf(itemTypeOfShelf(system, shelf.id)) : [];
  // FOR ME only where there is something it could leave out.
  const spellShelf = !!shelf && itemTypeOfShelf(system, shelf.id)?.cast === 'pools' && Object.keys(trade.buy).length > 0;
  const rows: any[] = (() => {
    if (!shelf) return [];
    let list = shelf.rows;
    if (pickColumns.length) list = list.filter((e: UploadedEntry) => pickedIn(e.fields, picks));
    // The weapon shelf's own narrowing. Both on, or both off, means no opinion.
    if (shelf.id === 'weapons' && kinds.ranged !== kinds.melee) {
      list = list.filter((w: CwnWeaponPreset) =>
        (kinds.ranged ? w.skill === 'shoot' : w.skill !== 'shoot'));
    }
    if (spellShelf && forMe) list = list.filter((e: UploadedEntry) => !spellTrade(shelf.id, e.name)?.no);
    if (words.length) list = list.filter((row) => shelfHas(shelf, row));
    return applySort(list, sort, shelf.columns);
  })();

  /**
   * QUICK FIND (8a7c2; approved mockup docs/mockups/item-types-in-shops.html, section 3, answered 3 A): typed into, in a
   * shop with more than one shelf, every shelf is looked along, each tab saying how many it holds, and the list is every
   * match with its shelf. Cleared, or a tab picked, the open shelf is back as it was. One shelf, its own table narrows.
   */
  const finding = catalogues.length > 1 && words.length > 0;
  const found: { shelf: AnyShelf; row: unknown }[] = finding
    ? catalogues.flatMap((id) => { const s = shelfOf(id); return s ? s.rows.filter((row) => shelfHas(s, row)).map((row) => ({ shelf: s, row })) : []; })
    : [];
  const foundIn = (id: ShopStock) => found.filter((f) => f.shelf.id === id).length;
  /** What a found line costs, as its shelf draws its price. */
  const priceCell = (s: AnyShelf, row: unknown): React.ReactNode => {
    const col = s.columns.price ?? s.columns.cost ?? Object.values(s.columns).find((c) => c.label === 'PRICE');
    return col ? (col.render ? col.render(row) : col.value(row)) : '';
  };
  /** The rest of a found line, said in full: each column but its name, price and how many you own, with its value. */
  const lineSaid = (s: AnyShelf, row: unknown): string => Object.entries(s.columns)
    .filter(([k, c]) => !['name', 'price', 'cost', 'owned'].includes(k) && c.label !== 'PRICE')
    .map(([, c]) => { const v = c.value(row); return v === '' || v === null || v === undefined ? '' : `${c.label} ${v}`; })
    .filter(Boolean).join(' · ');

  /**
   * A long shelf drawn a page at a time (8n3; the shop stress test found a 1000-line shelf took 400 ms to sort and up to
   * 360 ms a key to filter in Chromium): the first SHELF_PAGE rows, SHELF_PAGE more on scrolling near the end or SHOW MORE.
   * Every row is still there to scroll to or filter for. Back to the first page on another shelf, filter or sort.
   */
  const [shownCount, setShownCount] = useState(SHELF_PAGE);
  const firstPage = () => setShownCount(SHELF_PAGE);
  const showMore = () => setShownCount((n) => n + SHELF_PAGE);
  const nearEnd = (e: React.UIEvent<HTMLDivElement>) => {
    const box = e.currentTarget;
    if (shownCount < rows.length && box.scrollTop + box.clientHeight >= box.scrollHeight - 120) showMore();
  };

  /**
   * Switching shelves clears the sort and the filter.
   *
   * A sort key belongs to the columns it was set on - "MAG, descending" means nothing on
   * the armor shelf - and carrying a filter across would open the new shelf already
   * narrowed to something the player typed about a different list.
   */
  const openShelf = (id: ShopStock) => {
    setPicked(id);
    setSort({ key: '', dir: null });
    setFilter('');
    setPicks({});
    firstPage();
    setRefused(null);
  };

  /**
   * The CART folder: every line being bought or sold, what it all comes to, and the one
   * button that settles it.
   *
   * Signs follow the player's account: a plain number is what they pay the shop, a minus
   * is what the shop pays them. Words sit beside the total too, because a bare minus on
   * money is easy to misread.
   */
  /** One more of a cart line - unless it needs a sheet slot there is no room left for. */
  const moreOf = (l: CartBuy) => {
    if (l.slot && sheet) {
      const data = sheet.data as Record<string, unknown>;
      const free = l.slot === 'weapon' ? freeWeaponRows(data) : freeVehicleSlots(data);
      if (free - slotsWanted(cartBuys, l.slot) <= 0) {
        setRefused(`No free ${l.slot} slot for another ${l.label}.`);
        return;
      }
    }
    setRefused(null);
    setCartBuys((c) => stepBuy(c, l.key, 1));
  };
  const lineBtn: React.CSSProperties = { padding: '1px 6px', fontSize: 9, marginLeft: 4 };
  const net = repriced ?? totals.net;
  /** Which currency a cart line is in, where a system has several of its own. */
  const currencyTag = (catalogue: string | null) => {
    if (currencies.length < 2) return null;
    const c = currencyOf(catalogue);
    return c ? (
      <span data-testid="cart-currency" style={{ fontSize: 8, letterSpacing: 1, border: '1px solid var(--dark-green)', padding: '0 4px', marginLeft: 6 }}>
        {c.name.toUpperCase()}
      </span>
    ) : null;
  };
  /** The cart's total in each currency it touches, as today's one total reads (3c2b4). */
  const currencyTotals = perCurrency.map((t) => (
    <div key={t.currency.id} data-testid={`cart-total-${t.currency.id}`} style={{ marginBottom: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>{currencies.length > 1 ? `TOTAL · ${t.currency.name.toUpperCase()}` : 'TOTAL'}</span>
        <span style={{ fontWeight: 'bold' }}>{moneyIn(t.currency, t.net)}</span>
      </div>
      <div style={{ color: t.short ? 'var(--warning)' : t.net < 0 ? 'var(--cyan)' : 'var(--green)', textAlign: 'right' }}>
        {t.net > 0 ? `YOU PAY ${moneyIn(t.currency, t.net)}` : t.net < 0 ? `THE ${SHOP} PAYS YOU ${moneyIn(t.currency, -t.net)}` : 'IT COMES OUT EVEN'}
        {` · BALANCE AFTER ${moneyIn(t.currency, t.after)}`}
        {t.short > 0 && ` · ${moneyIn(t.currency, t.short)} SHORT`}
      </div>
      {repricedIn[t.currency.id] !== undefined && (
        <div style={{ color: 'var(--warning)', textAlign: 'right' }}>PRICES CHANGED — THIS IS THE NEW TOTAL</div>
      )}
    </div>
  ));
  /** Every currency the cart is short in, asked about at once, offering only what each allows. */
  const shortIn = perCurrency.filter((t) => t.short > 0);
  const askInCurrencies = (
    <div role="alertdialog" aria-label="Not enough to cover the cart"
      style={{ ...mono(10), letterSpacing: 0, marginTop: 8, padding: '6px 8px', border: '1px solid var(--warning)', color: 'var(--warning)', display: 'flex', flexDirection: 'column', gap: 6 }}>
      {shortIn.map((t) => (
        <div key={t.currency.id} data-testid={`cart-short-${t.currency.id}`}>
          <div style={{ marginBottom: 4 }}>{shortQuestion(t)}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {t.options.map((o) => (
              <button key={o} type="button" className={`utility-btn${settleIn[t.currency.id] === o ? ' active' : ''}`}
                aria-pressed={settleIn[t.currency.id] === o}
                onClick={() => setSettleIn((s) => ({ ...s, [t.currency.id]: o }))}
                title={o === SETTLE_DEBT ? 'Spend what you have and borrow the rest' : 'Let the balance go below zero'}
                style={{ ...mono(10), padding: '2px 10px' }}>
                {o === SETTLE_DEBT ? 'TAKE DEBT' : 'GO NEGATIVE'}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className="utility-btn" onClick={() => checkout()}
          disabled={!shortIn.every((t) => settleIn[t.currency.id])} style={{ ...mono(10), padding: '2px 10px' }}>CHECK OUT</button>
        <button type="button" className="utility-btn" onClick={() => { setAsking(false); setSettleIn({}); }}
          style={{ ...mono(10), padding: '2px 10px' }}>CANCEL</button>
      </div>
    </div>
  );
  const cartPanel = (
    <div className="cyber-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
      {refused && (
        <div role="alert" style={{ ...mono(10), color: 'var(--danger)', marginBottom: 6, letterSpacing: 0 }}>{refused}</div>
      )}

      {receipt && <Receipt receipt={receipt} shop={name} word={word} />}

      {cartCount === 0 ? (
        !receipt && (
          <div data-testid="cart-empty" style={{ ...mono(11), color: 'var(--green)', padding: '10px 0', letterSpacing: 0, lineHeight: 1.6 }}>
            THE CART IS EMPTY. + CART on the BUY or SELL list puts things here to check out together.
          </div>
        )
      ) : (
        <>
          <table aria-label="Cart" style={{ ...mono(10), width: '100%', borderCollapse: 'collapse', letterSpacing: 0 }}>
            <thead>
              <tr style={{ color: 'var(--grid-section)' }}>
                <th style={cell}>ITEM</th>
                <th style={{ ...cell, textAlign: 'right' }}>QTY</th>
                <th style={{ ...cell, textAlign: 'right' }}>EACH</th>
                <th style={{ ...cell, textAlign: 'right' }}>LINE</th>
                <th style={{ ...cell, textAlign: 'right' }}>&nbsp;</th>
              </tr>
            </thead>
            <tbody>
              {cartBuys.map((l) => (
                <tr key={l.key} data-testid="cart-buy">
                  <td style={{ ...cell, whiteSpace: 'nowrap' }}>BUY · {l.label}{currencyTag(l.catalogue)}</td>
                  <td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button type="button" className="utility-btn" aria-label={`One fewer ${l.label}`}
                      onClick={() => setCartBuys((c) => stepBuy(c, l.key, -1))} style={lineBtn}>−</button>
                    <span style={{ margin: '0 6px' }}>×{l.qty}</span>
                    <button type="button" className="utility-btn" aria-label={`One more ${l.label}`}
                      onClick={() => moreOf(l)}
                      style={lineBtn}>+</button>
                  </td>
                  <td style={{ ...cell, textAlign: 'right' }}>{moneyIn(currencyOf(l.catalogue), l.price)}</td>
                  <td style={{ ...cell, textAlign: 'right' }}>{moneyIn(currencyOf(l.catalogue), l.price * l.qty)}</td>
                  <td style={{ ...cell, textAlign: 'right' }}>
                    <button type="button" className="utility-btn" aria-label={`Remove ${l.label} from the cart`}
                      onClick={() => setCartBuys((c) => stepBuy(c, l.key, -l.qty))} style={lineBtn}>✕</button>
                  </td>
                </tr>
              ))}
              {cartSells.map((s) => (
                <tr key={s.uid} data-testid="cart-sell">
                  <td style={{ ...cell }}>
                    SELL · {s.line.label}{currencyTag(s.line.catalogue)}
                    {s.installed && (
                      <div style={{ color: 'var(--warning)', fontSize: 9, whiteSpace: 'normal' }}>
                        ⚕ Installed — it comes out with no surgery roll. Square that with your GM.
                      </div>
                    )}
                  </td>
                  <td style={{ ...cell, textAlign: 'right' }}>×1</td>
                  <td style={{ ...cell, textAlign: 'right' }}>{moneyIn(currencyOf(s.line.catalogue), -s.each)}</td>
                  <td style={{ ...cell, textAlign: 'right' }}>{moneyIn(currencyOf(s.line.catalogue), -s.each)}</td>
                  <td style={{ ...cell, textAlign: 'right' }}>
                    <button type="button" className="utility-btn" aria-label={`Remove ${s.line.label} from the cart`}
                      onClick={() => setCartSells((c) => c.filter((x) => x.uid !== s.uid))} style={lineBtn}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {carry && (
            <div data-testid="cart-carry" style={{ ...mono(10), letterSpacing: 0, marginTop: 8 }}>
              CARRYING AFTER CHECKOUT ·{' '}
              <span style={{ color: carry.readied > carry.readiedMax ? 'var(--danger)' : undefined }}>
                READIED {carry.readied}/{carry.readiedMax}
              </span>
              {' · '}
              <span style={{ color: carry.stowed > carry.stowedMax ? 'var(--danger)' : undefined }}>
                STOWED {carry.stowed}/{carry.stowedMax}
              </span>
              {carry.over && (
                <span style={{ color: 'var(--danger)' }}>
                  {encumbranceEnforced ? ' — too much to carry' : ' — over the limit, Move slows'}
                </span>
              )}
            </div>
          )}

          <div data-testid="cart-total" style={{ ...mono(11), letterSpacing: 0, marginTop: 10, borderTop: '1px solid var(--dark-green)', paddingTop: 8 }}>
            {inCurrencies ? currencyTotals : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>TOTAL</span>
                  <span style={{ fontWeight: 'bold' }}>{money(net)}</span>
                </div>
                <div style={{ color: net < 0 ? 'var(--cyan)' : 'var(--green)', textAlign: 'right' }}>
                  {net > 0 ? `YOU PAY ${money(net)}` : net < 0 ? `THE ${SHOP} PAYS YOU ${money(-net)}` : 'IT COMES OUT EVEN'}
                  {account && ` · BALANCE AFTER ${money(account.balance - net)}`}
                </div>
                {repriced !== null && (
                  <div style={{ color: 'var(--warning)', textAlign: 'right' }}>PRICES CHANGED — THIS IS THE NEW TOTAL</div>
                )}
              </>
            )}
          </div>

          {asking && inCurrencies && askInCurrencies}
          {asking && !inCurrencies && (
            <div
              role="alertdialog"
              aria-label={`Not enough ${moneyWord}`}
              style={{ ...mono(10), letterSpacing: 0, marginTop: 8, padding: '6px 8px', border: '1px solid var(--warning)', color: 'var(--warning)' }}
            >
              <div style={{ marginBottom: 6 }}>
                The cart comes to {money(net)} and you have {money(account?.balance ?? 0)}. How do you
                want to cover the {money(net - (account?.balance ?? 0))} short?
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="utility-btn" onClick={() => checkout(SETTLE_DEBT)}
                  title="Spend what you have and borrow the rest" style={{ ...mono(10), padding: '2px 10px' }}>TAKE DEBT</button>
                <button type="button" className="utility-btn" onClick={() => checkout(SETTLE_BALANCE)}
                  title="Let the balance go below zero" style={{ ...mono(10), padding: '2px 10px' }}>GO NEGATIVE</button>
                <button type="button" className="utility-btn" onClick={() => setAsking(false)}
                  style={{ ...mono(10), padding: '2px 10px' }}>CANCEL</button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" className="utility-btn" onClick={clearCart} disabled={busy}
              style={{ ...mono(11), padding: '4px 12px', flex: 1 }}>CLEAR CART</button>
            <button type="button" className="utility-btn active" onClick={() => checkout()}
              disabled={busy || carryBlocks || asking}
              style={{ ...mono(11), padding: '4px 12px', flex: 2 }}>{busy ? 'CHECKING OUT…' : 'CHECK OUT'}</button>
          </div>
        </>
      )}
    </div>
  );

  return (
    // The layout of the building and token windows it opens from: the building in the
    // corner, BUY and SELL down the left, the open one's list on the right with its filter
    // and shelf tabs on top. Wider than they are, because a shelf is a table.
    <TerminalWindow
      title={`SHOP.EXE · ${name || 'UNNAMED'}`}
      pos={pos}
      setPos={setPos}
      onClose={onClose}
      preview={preview}
      folders={[
        { id: 'buy' as Tab, label: 'BUY' },
        { id: 'sell' as Tab, label: 'SELL' },
        { id: 'cart' as Tab, label: cartCount ? `CART · ${cartCount}` : 'CART', name: 'CART', attention: cartNews },
      ]}
      open={tab}
      onOpen={(id) => {
        setTab(id);
        // The receipt answers the checkout just made; walking off to a shelf is moving on.
        if (id === 'cart') setCartNews(false);
        else setReceipt(null);
      }}
      panelMode="list"
      width={980}
      // A steady height (8a7c2; the user, 2026-11-23: "we might want to make the shop.exe window taller"), whatever the shelf holds.
      panelHeight="min(78vh, 760px)"
      label={`${name || word('shop', 'singular', 'Shop')} ${shopWord}`}
      header={(
        <span style={{ color: 'var(--cyan)' }}>
          {type ? typeLabel(type.id, system).toUpperCase() : 'UNKNOWN'} ·{' '}
          {finding ? `${found.length} FOUND` : `${rows.length} LINE${rows.length === 1 ? '' : 'S'}`}
          {/* The book page, so a price can be checked without hunting for the table. */}
          {book && shelf && catalogueById(shelf.id) && ` · CWN P${catalogueById(shelf.id)!.page}`}
          {/* What you can spend, where you are about to spend it. A shop that charges an
              account without showing it is asking people to shop blind. */}
          {/* In a custom system's currencies, every account, each written its own way. */}
          {account && inCurrencies && currencies.map((c) => (
            <React.Fragment key={c.id}>
              {' · '}
              <span data-testid={`shop-account-${c.id}`} style={{ color: accountsIn[c.id].balance < 0 ? 'var(--danger)' : undefined }}>
                {formatAmount(c, accountsIn[c.id].balance)}
              </span>
              {accountsIn[c.id].debt > 0 && (
                <span style={{ color: 'var(--warning)' }}> ({formatAmount(c, accountsIn[c.id].debt)} OWED)</span>
              )}
            </React.Fragment>
          ))}
          {account && !inCurrencies && (
            <>
              {' · '}
              <span style={{ color: account.balance < 0 ? 'var(--danger)' : undefined }}>
                {credits(account.balance)}
              </span>
              {account.debt > 0 && (
                <span style={{ color: 'var(--warning)' }}> · {credits(account.debt)} OWED</span>
              )}
            </>
          )}
        </span>
      )}
    >
        {tab === 'buy' ? (
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {/* One tab per catalogue, and none at all for a shop that carries one. A lone
                tab is a label wearing a button's clothes. */}
            {catalogues.length > 1 && (
              <div
                role="tablist"
                aria-label="Catalogue"
                style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}
              >
                {catalogues.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    className={`utility-btn ${shelfId === id && !finding ? 'active' : ''}`}
                    aria-selected={shelfId === id && !finding}
                    onClick={() => openShelf(id)}
                    style={{ ...mono(10), padding: '2px 10px', letterSpacing: 1, flex: 1 }}
                  >{catalogueLabel(id, system).toUpperCase()}{finding ? ` · ${foundIn(id)}` : ''}</button>
                ))}
              </div>
            )}

            {/*
              Where a bought thing lands.

              This used to lead with what BUY did about money - first that it did nothing,
              then that it charged you. Both have stopped being worth saying: the first was
              a disclaimer for an unfinished feature, and the second told people a BUY
              button takes their money. What is left is the part nobody can guess, which is
              that a weapon arrives stowed rather than in hand and an augment arrives owned
              rather than installed.

              Amber only when there is no sheet, because that is the one case that is
              actually a warning. The rest is a label and is drawn like one.
            */}
            <div
              style={{
                ...mono(9), marginBottom: 8, letterSpacing: 0,
                color: sheet ? 'var(--grid-section)' : 'var(--warning)',
              }}
            >
              {!sheet
                ? `NO ${CHARACTER} SHEET LOADED — NOTHING TO BUY ONTO`
                : finding ? '' : shelf?.notice ?? ''}
            </div>

            {!shelf ? (
              <div data-testid="shop-sells-nothing" style={{ ...mono(10), color: buysIn(system, buildingType) === 'anything' ? 'var(--green)' : 'var(--grid-section)', padding: '10px 0', letterSpacing: 0, lineHeight: 1.6 }}>
                {/* One that buys anything says so (8a7b3a); one of the game's own selling nothing yet, why. */}
                {buysIn(system, buildingType) === 'anything'
                  ? `THIS ${SHOP} ONLY BUYS: it sells nothing, and takes anything with a price. Open SELL.`
                  : <>NO CATALOGUE FOR THIS {SHOP} YET.
                    {/* Named, so the answer to "why is this empty" is on the screen. */}
                    {type?.sells.length
                      ? ` The book has ${type.sells.map((s) => catalogueLabel(s, system)).join(' and ')} for this
                      storefront, but nothing here can put it on a shelf yet.`
                      : ownShopIn(system, buildingType) ? ' No item type is sold here yet.' : ' This building type does not trade.'}</>}
              </div>
            ) : (
              <>
                <input
                  value={filter}
                  onChange={(e) => { setFilter(e.target.value); firstPage(); }}
                  placeholder={catalogues.length > 1 ? 'Quick find in every shelf: a name, a type, anything on the line' : shelf.filterHint}
                  aria-label="Find in this shop"
                  style={{
                    background: 'var(--black)', border: '1px solid var(--dark-green)',
                    color: 'var(--green)', fontFamily: 'monospace', fontSize: 11,
                    padding: '3px 5px', width: '100%', boxSizing: 'border-box', marginBottom: 6,
                  }}
                />
                {!finding && shelf.controls}
                {!finding && spellShelf && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                    <ToggleSwitch label="FOR ME" name="Only spells for me" on={forMe} onChange={(on) => { setForMe(on); firstPage(); }} />
                    <span style={{ ...mono(9), color: 'var(--grid-section)', letterSpacing: 0 }}>{forMe ? 'Only what your classes can learn and your book hasn\'t got' : 'Every spell this shop has'}</span>
                  </div>
                )}
                {/* A type's PICK ONE columns as buttons (8a7c3), ALL first; out of the way while QUICK FIND lists every shelf. */}
                {!finding && pickColumns.length > 0 && (
                  <div data-testid="shop-picks" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginBottom: 6 }}>
                    {pickColumns.map((c) => (
                      <div key={c.id} role="group" aria-label={c.label} style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                        <span style={{ ...mono(9), color: 'var(--grid-section)', letterSpacing: 1, marginRight: 2 }}>{c.label}</span>
                        {['', ...c.options].map((w) => {
                          const on = (picks[c.id] ?? '') === w;
                          return (
                            <button
                              key={w || ' all'}
                              type="button"
                              className={`utility-btn ${on ? 'active' : ''}`}
                              aria-pressed={on}
                              onClick={() => { setPicks((p) => withPick(p, c.id, w)); firstPage(); }}
                              style={{ ...mono(11), padding: '2px 8px', letterSpacing: 1 }}
                            >{w || 'ALL'}</button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
                {!finding && shelf.note && (
                  <div style={{ ...mono(9), color: 'var(--grid-section)', marginBottom: 6, letterSpacing: 0, lineHeight: 1.5 }}>
                    {shelf.note}
                  </div>
                )}
                {refused && (
                  <div style={{ ...mono(10), color: 'var(--danger)', marginBottom: 6, letterSpacing: 0 }}>
                    {refused}
                  </div>
                )}

                {finding ? (
                  <div className="cyber-scroll" data-testid="shop-found" style={{ flex: found.length === 0 ? '0 0 auto' : 1, minHeight: 0, overflowY: 'auto' }}>
                    <table style={{ ...mono(10), width: '100%', borderCollapse: 'collapse', letterSpacing: 0 }} aria-label="Found in this shop">
                      <thead>
                        <tr style={{ color: 'var(--grid-section)' }}>
                          {['NAME', 'TYPE', 'PRICE', 'THE LINE'].map((h) => <th key={h} style={{ ...cell, whiteSpace: 'nowrap', textAlign: h === 'PRICE' ? 'right' : 'left' }}>{h}</th>)}
                          <th style={{ ...cell, textAlign: 'right' }}>&nbsp;</th>
                        </tr>
                      </thead>
                      <tbody>
                        {found.slice(0, shownCount).map(({ shelf: s, row }) => {
                          const key = s.rowKey(row);
                          const inCart = cartBuys.find((l) => l.key === cartKey(s.id, key))?.qty ?? 0;
                          const canBuy = s.buyable ? s.buyable(row) : true;
                          const label = String(s.columns.name.value(row));
                          const forThem = spellTrade(s.id, label);
                          return (
                            <tr key={`${s.id}/${key}`}>
                              <td style={{ ...cell, whiteSpace: 'nowrap' }}>{label}</td>
                              <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                                <span style={{ border: '1px solid currentColor', padding: '0 4px', fontSize: 9, color: 'var(--cyan)' }}>{catalogueLabel(s.id, system).toUpperCase()}</span>
                              </td>
                              <td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>{priceCell(s, row)}</td>
                              <td style={{ ...cell, color: 'var(--grid-section)' }}>{lineSaid(s, row)}</td>
                              <td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>
                                {forThem?.no ? <NotForYou why={forThem.no} /> : canBuy ? (
                                  <>
                                  {forThem?.warn && <NotForYou why={forThem.warn} />}
                                  <button type="button" className="utility-btn" disabled={!sheet || (!!forThem && inCart > 0)} aria-label={`Add ${label} to the cart`}
                                    title={sheet ? s.notice : `No ${characterWord} sheet loaded`} onClick={() => s.buy(row)}
                                    style={{ padding: '1px 6px', fontSize: 9 }}>{forThem && inCart ? 'IN CART' : <>+ CART{inCart ? ` ×${inCart}` : ''}</>}</button>
                                  </>
                                ) : <span style={{ color: 'var(--grid-section)' }}>—</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {shownCount < found.length && (
                      <div style={{ ...mono(9), color: 'var(--grid-section)', padding: '6px 0', letterSpacing: 0, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
                        <span role="status">SHOWING {shownCount} OF {found.length} · TYPE MORE TO NARROW</span>
                        <button type="button" className="utility-btn" onClick={showMore} style={{ padding: '1px 6px', fontSize: 9 }}>SHOW {Math.min(SHELF_PAGE, found.length - shownCount)} MORE</button>
                      </div>
                    )}
                    {found.length === 0 && (
                      <div data-testid="shelf-empty" style={{ ...mono(11), color: 'var(--green)', padding: '10px 0', letterSpacing: 0 }}>NOTHING MATCHES THAT, ON ANY SHELF</div>
                    )}
                  </div>
                ) : (<>
                <div className="cyber-scroll" onScroll={nearEnd} style={{ flex: rows.length === 0 ? '0 0 auto' : 1, minHeight: 0, overflowY: 'auto' }}>
                  <table style={{ ...mono(10), width: '100%', borderCollapse: 'collapse', letterSpacing: 0 }}>
                    <thead>
                      <tr style={{ color: 'var(--grid-section)' }}>
                        {Object.entries(shelf.columns).map(([key, col]) => (
                          <th
                            key={key}
                            aria-sort={ariaSort(sort, key)}
                            style={{
                              ...cell, whiteSpace: 'nowrap',
                              textAlign: col.align ?? 'left',
                              color: sort.key === key && sort.dir ? 'var(--cyan)' : undefined,
                            }}
                          >
                            {/* A button (8a7c1; the mockup's "column heads all work"), so a head is reached by Tab and pressed by Enter or Space. */}
                            <button
                              type="button"
                              className="shop-sort-head"
                              onClick={() => { setSort((st) => nextSort(st, key, col.first)); firstPage(); }}
                              aria-label={`Sort by ${col.label}`}
                              title="Click to sort — again to reverse, again for the book's own order"
                              style={{ background: 'none', border: 0, padding: 0, margin: 0, font: 'inherit', letterSpacing: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'inherit', whiteSpace: 'nowrap' }}
                            >{col.label}{sortArrow(sort, key)}</button>
                          </th>
                        ))}
                        <th style={{ ...cell, textAlign: 'right' }}>&nbsp;</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, shownCount).map((row) => {
                        const key = shelf.rowKey(row);
                        const inCart = cartBuys.find((l) => l.key === cartKey(shelf.id, key))?.qty ?? 0;
                        const canBuy = shelf.buyable ? shelf.buyable(row) : true;
                        const label = String(shelf.columns.name.value(row));
                        const forThem = spellTrade(shelf.id, label);
                        return (
                          <tr key={key} style={forThem?.no ? { opacity: 0.6 } : undefined}>
                            {Object.entries(shelf.columns).map(([colKey, col]) => (
                              <td
                                key={colKey}
                                title={col.clip ? String(col.value(row)) : undefined}
                                style={{
                                  ...cell,
                                  textAlign: col.align ?? 'left',
                                  // Names, numbers and ranges read as one piece; only the prose wraps.
                                  ...(colKey === 'name' || colKey === 'dmg' || colKey === 'range' || col.align === 'right'
                                    ? { whiteSpace: 'nowrap' } : {}),
                                  ...(colKey === 'effect' || colKey === 'note'
                                    ? { color: 'var(--grid-section)' } : {}),
                                  ...(colKey === 'owned' ? { color: 'var(--cyan)' } : {}),
                                  ...(col.clip
                                    ? {
                                      maxWidth: col.clip, overflow: 'hidden',
                                      textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                    }
                                    : {}),
                                }}
                              >{col.render ? col.render(row) : col.value(row)}</td>
                            ))}
                            <td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {forThem?.warn && <NotForYou why={forThem.warn} />}
                              {forThem?.no ? <NotForYou why={forThem.no} /> : canBuy ? (
                                <button
                                  type="button"
                                  className="utility-btn"
                                  disabled={!sheet || (!!forThem && inCart > 0)}
                                  aria-label={`Add ${label} to the cart`}
                                  title={sheet ? shelf.notice : `No ${characterWord} sheet loaded`}
                                  onClick={() => shelf.buy(row)}
                                  style={{ padding: '1px 6px', fontSize: 9 }}
                                >{forThem && inCart ? 'IN CART' : <>+ CART{inCart ? ` ×${inCart}` : ''}</>}</button>
                              ) : (
                                <span style={{ color: 'var(--grid-section)' }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {/* Where the page ends (8n3): how many are drawn, and a button for the rest. */}
                  {shownCount < rows.length && (
                    <div style={{ ...mono(9), color: 'var(--grid-section)', padding: '6px 0', letterSpacing: 0, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
                      <span role="status">SHOWING {shownCount} OF {rows.length} · SCROLL OR FILTER FOR THE REST</span>
                      <button type="button" className="utility-btn" onClick={showMore} style={{ padding: '1px 6px', fontSize: 9 }}>SHOW {Math.min(SHELF_PAGE, rows.length - shownCount)} MORE</button>
                    </div>
                  )}
                </div>
                {rows.length === 0 && (
                  <div data-testid="shelf-empty" style={{ ...mono(11), color: 'var(--green)', padding: '10px 0', letterSpacing: 0 }}>
                    {/* An empty shelf and a filter that matched nothing are different
                        answers, and only one of them is somebody else's job to fix. */}
                    {shelf.rows.length === 0
                      ? `Nothing on the shelves yet — the ${gm} adds stock in ${asLabel(word('shop', 'singular', 'SHOP'))}_CATALOGUES.`
                      : 'NOTHING MATCHES THAT'}
                  </div>
                )}
                </>)}
                {isAdmin && (
                  <EmptyShopSteps
                    buildingType={buildingType}
                    system={system}
                    onOpenCatalogues={onOpenCatalogues}
                  />
                )}
              </>
            )}
          </div>
        ) : tab === 'sell' ? (
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ ...mono(9), color: 'var(--grid-section)', marginBottom: 8, letterSpacing: 0 }}>
              THIS {SHOP} PAYS {pct}% OF THE {book ? 'BOOK' : 'SHELF'} PRICE · + CART WHAT YOU WANT TO SELL, THEN CHECK OUT IN THE CART
            </div>

            {refused && (
              <div style={{ ...mono(10), color: 'var(--danger)', marginBottom: 6, letterSpacing: 0 }}>
                {refused}
              </div>
            )}

            {sellable.length === 0 ? (
              <div style={{ ...mono(11), color: 'var(--green)', padding: '10px 0', letterSpacing: 0, lineHeight: 1.6 }}>
                {!sheet
                  ? `NO ${CHARACTER} SHEET LOADED — NOTHING TO SELL.`
                  : `NOTHING HERE THIS ${SHOP} WOULD BUY. A ${shopWord} only takes the kinds of thing it sells.`}
              </div>
            ) : (
              <>
                <input
                  value={sellFilter}
                  onChange={(e) => setSellFilter(e.target.value)}
                  placeholder="Filter by name"
                  aria-label="Filter what you can sell"
                  style={{
                    background: 'var(--black)', border: '1px solid var(--dark-green)',
                    color: 'var(--green)', fontFamily: 'monospace', fontSize: 11,
                    padding: '3px 5px', width: '100%', boxSizing: 'border-box', marginBottom: 6,
                  }}
                />
                <div className="cyber-scroll" style={{ flex: shownSellable.length === 0 ? '0 0 auto' : 1, minHeight: 0, overflowY: 'auto' }}>
                  <table style={{ ...mono(10), width: '100%', borderCollapse: 'collapse', letterSpacing: 0 }}>
                    <thead>
                      <tr style={{ color: 'var(--grid-section)' }}>
                        <th style={cell}>ITEM</th>
                        <th style={{ ...cell, textAlign: 'right' }}>HAVE</th>
                        <th style={{ ...cell, textAlign: 'right' }}>EACH</th>
                        <th style={{ ...cell, textAlign: 'right' }}>SELLING</th>
                        <th style={{ ...cell, textAlign: 'right' }}>&nbsp;</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shownSellable.map((l) => {
                        const staged = basket[l.key] ?? 0;
                        const left = l.qty - staged;
                        const each = buybackValue(l.unitPrice, pct);
                        const installed = l.at.some((a) => a.placed);
                        const notBought = trade.sell[tradeKey(l.label)];
                        return (
                          <tr key={l.key} style={notBought ? { opacity: 0.6 } : undefined}>
                            <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                              {l.label}
                              {/* The book puts surgery on taking chrome out and this app
                                  models none of it, so it is flagged before it is sold
                                  rather than mentioned afterwards. */}
                              {installed && (
                                <span
                                  style={{ color: 'var(--warning)' }}
                                  title="Currently installed. Selling it removes the implant with no surgery roll — square that with your GM."
                                > ⚕</span>
                              )}
                              {/* Nothing on any shelf, so nothing the shop can value. */}
                              {l.unitPrice === null && (
                                <span
                                  style={{ color: 'var(--grid-section)' }}
                                  title={`Not on any shelf, so the ${shopWord} cannot price it. Sells for nothing — settle up with your ${gm}.`}
                                > ?</span>
                              )}
                            </td>
                            <td style={{ ...cell, textAlign: 'right' }}>×{left}</td>
                            <td style={{ ...cell, textAlign: 'right' }}>
                              {l.unitPrice === null || notBought ? '—' : priceIn(currencyOf(l.catalogue), each)}
                            </td>
                            <td style={{ ...cell, textAlign: 'right', color: 'var(--cyan)' }}>
                              {staged > 0 ? `×${staged}` : ''}
                            </td>
                            <td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>
                              {notBought ? <NotForYou why={notBought} /> : <button
                                type="button"
                                className="utility-btn"
                                disabled={left <= 0}
                                aria-label={`Add ${l.label} to the cart`}
                                onClick={() => stage(l.key, 1)}
                                style={{ padding: '1px 6px', fontSize: 9 }}
                              >+ CART</button>}
                              {staged > 0 && (
                                <button
                                  type="button"
                                  className="utility-btn"
                                  aria-label={`Take ${l.label} out of the cart`}
                                  onClick={() => stage(l.key, -1)}
                                  style={{ padding: '1px 6px', fontSize: 9, marginLeft: 4 }}
                                >−</button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {shownSellable.length === 0 && (
                  <div data-testid="sell-empty" style={{ ...mono(11), color: 'var(--green)', padding: '10px 0', letterSpacing: 0 }}>
                    NOTHING MATCHES THAT
                  </div>
                )}

                {cartSells.length > 0 && (
                  <div style={{ ...mono(10), color: 'var(--cyan)', letterSpacing: 0, marginTop: 6 }}>
                    {cartSells.length} IN THE CART TO SELL · CHECK OUT IN THE CART
                  </div>
                )}
              </>
            )}
          </div>
        ) : cartPanel}
    </TerminalWindow>
  );
}
