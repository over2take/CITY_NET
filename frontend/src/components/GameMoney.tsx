import { useState } from 'react';
import { BUYBACK_SETTING, DEFAULT_BUYBACK_PCT } from '../data/shopRules';
import type { BankSoundKey } from './BankWindows';
import { playCashRegister, playWompWomp, playCalibration, playProudFanfare, playHighRollerSound, CurrencyIcon } from './BankWindows';
import { useWords, asLabel } from '../sheets/words';
import { useParts } from '../sheets/parts';
import { currenciesFor, isUploadedIcon, BUILT_IN_ICONS, type Currency } from '../sheets/currencies';
import { useCustomTemplate, refreshCustomTemplate } from '../sheets/customTemplates';
import { saveSetting } from '../utils/saveSetting';
import type { GlobalSettings } from '../types';
import { Choice, MenuRow } from './CityMenuRow';

// What the GAME tab's MONEY page sets: what shops pay, the symbol money is shown with, and the bank's sounds.

const BANK_SOUND_KEYS: BankSoundKey[] = ['cashregister', 'debtpaid', 'highroller', 'firstpay', 'overdraft'];
const BANK_SOUND_LABELS: Record<BankSoundKey, string> = {
  cashregister: 'Cash Register',
  debtpaid: 'Debt Paid Off',
  highroller: 'High Roller 🐋',
  firstpay: 'First Payday 🎊',
  overdraft: 'Overdraft 😢',
};
const BANK_SOUND_TESTERS: Record<BankSoundKey, (vol: number) => void> = {
  cashregister: playCashRegister,
  debtpaid: playProudFanfare,
  highroller: playHighRollerSound,
  firstpay: playCalibration,
  overdraft: playWompWomp,
};

/**
 * What shops pay for second-hand goods, across the whole map.
 *
 * A percentage rather than a second price list, because the book prices what things cost
 * and says nothing about what a fence gives you for a used deck. Individual storefronts
 * can be set to their own rate where the building type is chosen; this is what the rest
 * of them use.
 *
 * Saved on blur rather than on a button, matching the other settings in this tab - and
 * the server is the thing that decides what a sale is worth either way, so a rate that
 * never reaches it simply means shops keep paying the old one.
 */
export function BuybackPanel({ token, globalSettings, fetchGlobalSettings }: { token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void }) {
  // As saved, taken up again whenever that changes.
  const saved = String(globalSettings?.[BUYBACK_SETTING] ?? DEFAULT_BUYBACK_PCT);
  const [value, setValue] = useState(saved);
  const [was, setWas] = useState(saved);
  if (was !== saved) { setWas(saved); setValue(saved); }
  // A custom system's own word for shops (now that custom systems have them, 3b3).
  const word = useWords(globalSettings?.game_system);
  const shop = word('shop', 'singular', 'shop');

  const save = async () => {
    // A blank box means "back to the default" rather than "shops pay nothing" - the same
    // distinction the per-shop override draws, and the same trap if it is not drawn.
    const next = value.trim() === '' ? String(DEFAULT_BUYBACK_PCT) : value.trim();
    setValue(next);
    await saveSetting(token, BUYBACK_SETTING, next);
    fetchGlobalSettings();
  };

  // The book only exists on CWN. Everywhere else the price is whatever the GM uploaded, which is the price on the shelf.
  const price = globalSettings?.game_system === 'cities_without_number' ? 'BOOK' : 'SHELF';
  return (
    <MenuRow field name={`${asLabel(word('shop', 'singular', 'SHOP'))}_BUY_BACK`} note={`% OF ${price} PRICE`}
      help={`What every ${shop} pays for something sold back to it, unless that storefront has been given its own rate. Default ${DEFAULT_BUYBACK_PCT}%.`}>
      <input type="number" min={0} max={1000} value={value} onChange={(e) => setValue(e.target.value)} onBlur={save}
        aria-label={`${word('shop', 'singular', 'Shop')} buy-back percentage`} />
    </MenuRow>
  );
}

/**
 * Which symbol money is shown with: one of the GM's choices, saved for the whole table. In a custom
 * system with currencies of its own, each currency's instead (CurrencyIconRows).
 */
export function CurrencyIconPanel({ token, globalSettings, fetchGlobalSettings, system }: { token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void; system?: string }) {
  useCustomTemplate(system);
  const currencies = currenciesFor(system);
  if (system && currencies.length) return <CurrencyIconRows token={token} system={system} currencies={currencies} />;
  return (
    <MenuRow tall name="CURRENCY_ICON" help="The symbol beside every amount of money, for the whole table. DEFAULT is the app's own.">
      <Choice className="full" of={BUILT_IN_ICONS} value={globalSettings?.currency_icon || 'credits'} says={(icon) => (icon === 'credits' ? 'DEFAULT' : icon)}
        onChange={(icon) => { void saveSetting(token, 'currency_icon', icon).then(() => fetchGlobalSettings()); }} />
    </MenuRow>
  );
}

/**
 * CURRENCY_ICON in a custom system with currencies of its own (3c2c3, decided with the user
 * 2026-10-02): a row per currency, the main one first, each with NONE (its symbol or coins alone),
 * the five icons the app has always offered, and UPLOAD for a small PNG, WebP or SVG of the GM's
 * own. Saved into the running system (routes/systems.js), which tells every browser to fetch it
 * again; this one fetches it at once rather than wait for that.
 */
function CurrencyIconRows({ token, system, currencies }: { token: string; system: string; currencies: Currency[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const say = (id: string, problem: string) => setProblems((p) => ({ ...p, [id]: problem }));

  /** Set one currency's icon, or clear it with null; true when the server took it. */
  const setIcon = async (c: Currency, icon: string | null) => {
    const r = await fetch(`/api/systems/${system}/currencies/${c.id}/icon`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ icon }),
    });
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      say(c.id, body.error || 'The icon could not be set.');
      return false;
    }
    await refreshCustomTemplate(system);
    return true;
  };
  const choose = async (c: Currency, icon: string | null) => {
    setBusy(c.id);
    say(c.id, '');
    try { await setIcon(c, icon); } catch { say(c.id, 'Could not reach the server.'); }
    setBusy(null);
  };
  /** Upload a file, then make it the currency's icon. The server names what was wrong with it. */
  const upload = async (c: Currency, file: File) => {
    setBusy(c.id);
    say(c.id, '');
    try {
      const form = new FormData();
      form.append('icon', file);
      const r = await fetch('/api/systems/currency-icons', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || typeof body.icon !== 'string') say(c.id, body.error || 'The icon could not be uploaded.');
      else await setIcon(c, body.icon);
    } catch {
      say(c.id, 'Could not reach the server.');
    }
    setBusy(null);
  };

  return (
    <div>
      <span style={{ display: 'block', margin: '6px 0' }}>CURRENCY_ICON</span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {currencies.map((c) => (
          <div key={c.id} data-testid={`currency-icon-${c.id}`} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.65rem', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {c.name.toUpperCase()}
              {isUploadedIcon(c.icon) && <CurrencyIcon icon={c.icon} size={16} />}
            </span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button className={`utility-btn ${!c.icon ? 'active' : ''}`} disabled={busy === c.id}
                title="Its symbol or coins alone" style={{ padding: '4px 10px', fontSize: '0.6rem' }}
                onClick={() => choose(c, null)}>NONE</button>
              {BUILT_IN_ICONS.map((opt) => (
                <button key={opt} className={`utility-btn ${c.icon === opt ? 'active' : ''}`} disabled={busy === c.id}
                  aria-label={`${opt === 'credits' ? 'DEFAULT' : opt} for ${c.name}`}
                  style={{ padding: '4px 10px', fontSize: opt === 'credits' ? '0.6rem' : '1rem' }}
                  onClick={() => choose(c, opt)}>
                  {opt === 'credits' ? 'DEFAULT' : opt}
                </button>
              ))}
              <label className={`utility-btn ${isUploadedIcon(c.icon) ? 'active' : ''}`} title="A small PNG, WebP or SVG"
                style={{ padding: '4px 10px', fontSize: '0.6rem', cursor: busy === c.id ? 'default' : 'pointer' }}>
                UPLOAD
                <input type="file" aria-label={`Upload an icon for ${c.name}`} accept=".png,.webp,.svg,image/png,image/webp,image/svg+xml"
                  disabled={busy === c.id} style={{ display: 'none' }}
                  onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(c, file); }} />
              </label>
            </div>
            {problems[c.id] && <span role="alert" style={{ fontSize: '0.6rem', color: 'var(--danger)' }}>{problems[c.id]}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function BankSoundsPanel({ token, globalSettings, fetchGlobalSettings }: { token: string; globalSettings: GlobalSettings; fetchGlobalSettings: () => void }) {
  const [open, setOpen] = useState(false);
  // As saved, taken up again whenever that changes.
  const kept = BANK_SOUND_KEYS.map((key) => parseFloat(globalSettings?.[`bank_vol_${key}`] ?? '1'));
  const asKept = () => Object.fromEntries(BANK_SOUND_KEYS.map((key, i) => [key, kept[i]])) as Record<BankSoundKey, number>;
  const [volumes, setVolumes] = useState(asKept);
  const [was, setWas] = useState(kept.join());
  if (was !== kept.join()) { setWas(kept.join()); setVolumes(asKept()); }
  const [saving, setSaving] = useState(false);
  // A custom system's own word for the bank; today's BANK otherwise.
  const bank = useWords(globalSettings?.game_system)('bank', 'singular', 'BANK').toUpperCase();
  // A custom system with the bank off makes no bank sounds (3b2b).
  const bankOn = useParts(globalSettings?.game_system)('bank');

  const saveVolumes = async () => {
    setSaving(true);
    await Promise.all(BANK_SOUND_KEYS.map(key =>
      saveSetting(token, `bank_vol_${key}`, volumes[key])
    ));
    setSaving(false);
    fetchGlobalSettings();
  };

  if (!bankOn) return null;
  return (
    <div style={{ marginTop: '8px' }}>
      <button
        className="utility-btn"
        style={{ width: '100%', textAlign: 'left', display: 'flex', justifyContent: 'space-between' }}
        onClick={() => setOpen(o => !o)}
      >
        <span>{bank} SOUNDS</span>
        <span>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {BANK_SOUND_KEYS.map(key => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                className="utility-btn"
                style={{ minWidth: '36px', padding: '4px 8px' }}
                onClick={() => BANK_SOUND_TESTERS[key](volumes[key])}
              >▶</button>
              <span style={{ minWidth: '130px', fontSize: '0.75rem' }}>{BANK_SOUND_LABELS[key]}</span>
              <input
                type="range" min="0" max="2" step="0.05"
                value={volumes[key]}
                onChange={e => setVolumes(v => ({ ...v, [key]: parseFloat(e.target.value) }))}
                style={{ flex: 1 }}
              />
              <span style={{ minWidth: '32px', fontSize: '0.75rem', textAlign: 'right' }}>
                {Math.round(volumes[key] * 100)}%
              </span>
            </div>
          ))}
          <button className="utility-btn" onClick={saveVolumes} disabled={saving} style={{ marginTop: '4px' }}>
            {saving ? 'SAVING...' : 'SAVE VOLUMES'}
          </button>
        </div>
      )}
    </div>
  );
}


