import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DraggableWindow } from '../../../components/DraggableWindow';
import { asFile, cutPicture, keepPicture, openPicture } from '../generated/cutPicture';
import { cellOf, SHEET } from '../generated/sheet';
import { ART_TABS, artKey, FITS, MOST_ACROSS, type ArtPlace, type Fit, type SignArt } from '../generated/signArt';

// SIGN_ART.EXE (2026-12-26; approved mockup docs/mockups/signs.html): the GM's own pictures in place of the app's on the city's signs, on every map
// of this server. REPLACE picks a file, FIT says how it fits, PUT BACK undoes it. The rules are generated/signArt.ts.

interface Props {
  art: SignArt[];
  token: string;
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  onClose: () => void;
  /** Takes the GM's view to a sign that shows this one. False when no sign on this map does. */
  onShow: (place: ArtPlace) => boolean;
}

const TYPES = /^image\/(png|jpeg|webp)$/;
/** How long after the last move of the TILES ACROSS slider it is saved. */
const SETTLE = 350;
const small: React.CSSProperties = { fontSize: '0.65rem', padding: '4px 2px', margin: 0, width: '100%' };

/** One of the app's own pictures, out of the image they share. */
function appPicture({ kind, cell }: ArtPlace): React.CSSProperties {
  const { x, y, width, height } = cellOf(kind, cell), at = (v: number, whole: number, part: number) => `${(v / (whole - part)) * 100}%`;
  return { backgroundImage: `url(${SHEET.url})`, backgroundSize: `${(SHEET.width / width) * 100}% ${(SHEET.height / height) * 100}%`, backgroundPosition: `${at(x, SHEET.width, width)} ${at(y, SHEET.height, height)}` };
}

export function SignArtWindow({ art, token, pos, setPos, onClose, onShow }: Props) {
  const [tab, setTab] = useState(0), [said, setSaid] = useState<{ words: string; bad?: boolean }>({ words: '' });
  /** The sign whose fit is open, by its place on the tab, and what was just picked for it, shown before the server has it. */
  const [fitting, setFitting] = useState<number | null>(null), [wish, setWish] = useState<{ fit: Fit; across: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const file = useRef<HTMLInputElement>(null), into = useRef(0), line = useRef<Promise<unknown>>(Promise.resolve()), settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { one, places } = ART_TABS[tab], first = cellOf(places[0].kind, 0), wide = first.width > first.height;
  const mine = new Map(art.map(a => [artKey(a), a])), label = (i: number) => `${one} ${i + 1}`;
  const open = fitting === null ? undefined : mine.get(artKey(places[fitting])), how = open && { fit: open.fit, across: open.across, ...wish };
  useEffect(() => () => clearTimeout(settle.current), []);
  // The window grows by how a picture fits, so the signs keep their room. It is put on the screen again if that took it past the edge, and
  // the sign's own buttons are in sight.
  const chosen = useRef<HTMLDivElement>(null), shows = how ? `${artKey(places[fitting!])} ${how.fit === 'tile'}` : '';
  useLayoutEffect(() => {
    if (!shows) return;
    setPos({ ...pos });
    chosen.current?.scrollIntoView?.({ block: 'nearest' });
  }, [shows]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (path: string, init: RequestInit) => {
    const res = await fetch(`/api/sign-art${path}`, { ...init, headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'The server didn\'t take it.');
  };
  /** One after the other, so the last thing picked is the one that stays. */
  const inLine = (job: () => Promise<void>) => {
    line.current = line.current.then(job).catch((error: Error) => { setWish(null); setSaid({ words: error.message.toUpperCase(), bad: true }); });
  };
  const put = async (place: ArtPlace, picture: Parameters<typeof cutPicture>[0], fit: Fit, across: number, original?: Blob) => {
    const { canvas, light } = cutPicture(picture, place, fit, across), body = new FormData();
    body.append('fit', fit);
    body.append('across', String(across));
    body.append('light', light);
    body.append('picture', await asFile(canvas), 'sign');
    if (original) body.append('original', original, 'original');
    await send(`/${place.kind}/${place.cell}`, { method: 'PUT', body });
  };

  const replace = (i: number, picked: File) => {
    const place = places[i], had = mine.get(artKey(place)), name = label(i);
    if (!TYPES.test(picked.type)) return setSaid({ words: 'THAT IS NOT A PNG, JPG OR WEBP PICTURE.', bad: true });
    setSaid({ words: `SAVING ${name}...` });
    inLine(async () => {
      const url = URL.createObjectURL(picked);
      try {
        const picture = await openPicture(url).catch(() => { throw new Error('That picture could not be opened.'); }), kept = keepPicture(picture);
        await put(place, kept, had?.fit ?? 'zoom', had?.across ?? 2, await asFile(kept));
      } finally { URL.revokeObjectURL(url); }
      setWish(null);
      setFitting(i);
      setSaid({ words: onShow(place) ? `${name} IS ON THE MAP, STRAIGHT AHEAD.` : `${name} IS SET. NO SIGN ON THIS MAP SHOWS IT.` });
    });
  };
  const refit = (fit: Fit, across: number, wait = 0) => {
    if (!open?.original) return;
    const { original, kind, cell } = open, name = label(fitting!);
    setWish({ fit, across });
    clearTimeout(settle.current);
    settle.current = setTimeout(() => inLine(async () => {
      await put({ kind, cell }, await openPicture(original).catch(() => { throw new Error('Your picture could not be opened again. Use REPLACE.'); }), fit, across);
      setSaid({ words: `${name} IS SAVED.` });
    }), wait);
  };
  const back = (i: number) => inLine(async () => {
    await send(`/${places[i].kind}/${places[i].cell}`, { method: 'DELETE' });
    setFitting(was => (was === i ? null : was));
    setSaid({ words: `${label(i)} IS THE APP'S OWN AGAIN.` });
  });
  const allBack = () => inLine(async () => {
    setAsking(false);
    await send('', { method: 'DELETE' });
    setFitting(null);
    setSaid({ words: 'ALL SIGNS HAVE THE APP\'S OWN PICTURES AGAIN.' });
  });
  /** A picked fit is saved before the next thing is, even when the slider only just stopped. */
  const look = (i: number | null) => { setWish(null); setFitting(i); };

  return (
    <DraggableWindow title="SIGN_ART.EXE" pos={pos} setPos={setPos} onClose={onClose}
      windowStyle={{ width: 'min(430px, 96vw)', maxHeight: '96vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      contentStyle={{ flex: '0 1 auto', minHeight: 0, maxHeight: 'none', display: 'flex', flexDirection: 'column', gap: 8, padding: 10, textAlign: 'left', fontSize: '0.7rem' }}>
      <div role="tablist" aria-label="Kinds of signs" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {ART_TABS.map((t, i) => (
          <button key={t.name} type="button" role="tab" aria-selected={i === tab} className={`utility-btn ${i === tab ? 'active' : ''}`} style={{ ...small, width: 'auto', flex: '1 1 auto', padding: '4px 7px' }}
            onClick={() => { setTab(i); look(null); setSaid({ words: '' }); }}>{t.name}</button>
        ))}
      </div>
      <div>PNG, JPG OR WEBP. BEST AT {first.width} × {first.height}. ANY SIZE WORKS.</div>
      {how && (
        <div role="group" aria-label={`How ${label(fitting!)} fits`} style={{ border: '1px solid var(--green)', padding: 8 }}>
          <b>{label(fitting!)}: HOW IT FITS</b>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 5, marginTop: 6 }}>
            {FITS.map(f => <button key={f.fit} type="button" className={`utility-btn ${how.fit === f.fit ? 'active' : ''}`} aria-pressed={how.fit === f.fit} style={small} onClick={() => refit(f.fit, how.across)}>{f.name}</button>)}
          </div>
          <div style={{ marginTop: 6, fontSize: '0.65rem' }}>{FITS.find(f => f.fit === how.fit)!.says}</div>
          {how.fit === 'tile' && (
            <label style={{ display: 'block', marginTop: 6 }}>TILES ACROSS: {how.across}
              <input type="range" min={1} max={MOST_ACROSS} step={1} value={how.across} onChange={e => refit('tile', Number(e.target.value), SETTLE)} style={{ width: '100%', boxSizing: 'border-box', margin: 0 }} />
            </label>
          )}
        </div>
      )}
      <div role="tabpanel" aria-label={ART_TABS[tab].name} style={{ flex: '0 1 400px', minHeight: 0, overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: 'var(--dark-green) var(--black)', display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${wide ? 170 : 86}px, 1fr))`, gap: '12px 10px', alignContent: 'start' }}>
        {places.map((place, i) => {
          const own = mine.get(artKey(place)), { width, height } = cellOf(place.kind, place.cell);
          return (
            <div key={artKey(place)} ref={fitting === i ? chosen : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
              <div role="img" aria-label={label(i) + (own ? ', yours' : '')} style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, ${Math.round(190 * width / height)}px)`, alignSelf: 'center', boxSizing: 'border-box', backgroundColor: 'var(--black)', border: `1px solid ${own ? 'var(--green)' : 'var(--dark-green)'}`,
                ...(own ? { backgroundImage: `url(${own.url})`, backgroundSize: '100% 100%' } : appPicture(place)) }} />
              <div>{i + 1}{own && <b style={{ color: 'var(--cyan)', marginLeft: 6 }}>YOURS</b>}</div>
              <button type="button" className="utility-btn" style={small} aria-label={`Replace ${label(i)}`} onClick={() => { into.current = i; file.current?.click(); }}>REPLACE</button>
              {own?.original && <button type="button" className={`utility-btn ${fitting === i ? 'active' : ''}`} style={small} aria-expanded={fitting === i} aria-label={`How ${label(i)} fits`} onClick={() => look(fitting === i ? null : i)}>⚙︎ FIT</button>}
              {own && <button type="button" className="utility-btn" style={small} aria-label={`Put back ${label(i)}`} onClick={() => back(i)}>PUT BACK</button>}
            </div>
          );
        })}
      </div>
      <div style={{ borderTop: '1px solid var(--dark-green)', paddingTop: 8 }}>
        <div role="status" style={{ minHeight: '1.4em', color: said.bad ? 'var(--danger)' : undefined }}>{said.words}</div>
        {asking ? (
          <div role="alertdialog" aria-label="Put all back" style={{ marginTop: 6 }}>
            <div>PUT ALL {art.length} BACK? YOUR PICTURES LEAVE THE SERVER.</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <button type="button" className="utility-btn danger-btn" style={small} onClick={allBack}>PUT ALL BACK</button>
              <button type="button" className="utility-btn" style={small} autoFocus onClick={() => setAsking(false)}>KEEP THEM</button>
            </div>
          </div>
        ) : <button type="button" className="utility-btn" style={{ ...small, marginTop: 6 }} disabled={!art.length} onClick={() => setAsking(true)}>PUT ALL BACK</button>}
      </div>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" aria-label="A picture for the sign" hidden onChange={e => { const picked = e.target.files?.[0]; e.target.value = ''; if (picked) replace(into.current, picked); }} />
    </DraggableWindow>
  );
}
