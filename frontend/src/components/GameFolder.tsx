import React, { useState } from 'react';

// A folder of the admin panel, in the GAME tab (the user, 2026-10-30: "making bank and rest collapsible might save
// on space"), for the sign and light settings (2026-12-26) and for the CITY tab's own three (2026-12-27): a full-width button, ▾ open or ▸ shut,
// like TTRPG_SYSTEM's, over what it holds. Open at first, so nothing is hidden from a GM who has never shut it, but for one that `startShut`; shut
// or opened, it stays that way in this browser.

/** Where a folder remembers whether it is open, by its id: citynet:gameFolder:<id>. */
const folderKey = (id: string) => `citynet:gameFolder:${id}`;

const remembered = (id: string, startShut: boolean): boolean => {
  try { return (window.localStorage.getItem(folderKey(id)) ?? (startShut ? 'shut' : 'open')) !== 'shut'; } catch { return !startShut; }
};

interface Props {
  id: string; name: string; children: React.ReactNode; startShut?: boolean;
  /** In a box of its own with its name on the left, for the big parts of a tab; and a few words on the right about what is in it. */
  boxed?: boolean; note?: string;
}

export function GameFolder({ id, name, children, startShut = false, boxed, note }: Props) {
  const [open, setOpen] = useState(() => remembered(id, startShut));
  const flip = () => {
    const next = !open;
    setOpen(next);
    try { window.localStorage.setItem(folderKey(id), next ? 'open' : 'shut'); } catch { /* a private window: open or shut for now only */ }
  };
  if (boxed) return (
    <div className={`city-fold${open ? ' open' : ''}`}>
      <button type="button" className="city-fold-name" aria-label={name} aria-expanded={open} onClick={flip}>
        <span>{open ? '▾' : '▸'} {name}</span><small>{note}</small>
      </button>
      {open && <div className="city-fold-in">{children}</div>}
    </div>
  );
  return (
    <div style={{ marginTop: '10px', borderTop: '1px solid var(--green)', paddingTop: '10px' }}>
      {/* Solid, where the buttons inside are dashed: a folder, not something to do (the user, 2026-10-30). */}
      <button type="button" className="utility-btn" style={{ width: '100%', borderStyle: 'solid' }} aria-expanded={open} onClick={flip}>
        {open ? '▾' : '▸'} {name}
      </button>
      {open && <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>{children}</div>}
    </div>
  );
}
