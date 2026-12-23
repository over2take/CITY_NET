import React, { useRef, useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import {
  MAX_BYTES, lineRange, exampleItemsFile, itemsListFile, itemsFileName, withImportedItems, itemPartText, itemIdsOf, itemsHint, type ItemsImportPreview,
} from '../sheets/itemsImport';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { downloadText } from '../utils/downloadText';
import { itemTypes } from '../sheets/itemTypes';

// IMPORT on the ITEMS tab (8aL3b; approved mockup docs/mockups/items-layout.html, 2026-11-14, section 5): a file of items,
// a section per type with its own columns, pasted or uploaded, read by the server (PREVIEW) and put into the draft
// (APPLY) only for the text previewed. Mistakes are named by line at the top, each a link selecting its line, and marked
// beside the text, as CHOICES' IMPORT has them. What it reads and writes is sheets/itemsImport.ts.

interface Props {
  definition: Definition;
  api?: ReturnType<typeof systemsApi>;
  edit: (next: Definition) => void;
  onClose: () => void;
  /** After APPLY: the ids it added, and what to say. */
  onApplied: (added: string[], message: string) => void;
}

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const link: React.CSSProperties = { background: 'none', border: 0, padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' };
/** The text box's and its line numbers' line height, which must agree for the marks to line up. */
const LINE = 18;
const lines: React.CSSProperties = { fontFamily: 'monospace', fontSize: 12, lineHeight: `${LINE}px`, padding: '6px 8px', margin: 0, boxSizing: 'border-box' };

const plural = (n: number, one: string, many = `${one}S`) => `${n} ${n === 1 ? one : many}`;

function Group({ title, items, tone }: { title: string; items: React.ReactNode[]; tone: string }) {
  if (!items.length) return null;
  return (
    <div role="group" aria-label={title} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={small}>{title}</span>
      {items.map((item, i) => <span key={i} style={{ color: tone, fontSize: 12, lineHeight: 1.45 }}>{item}</span>)}
    </div>
  );
}

export function ItemsImport({ definition, api, edit, onClose, onApplied }: Props) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<ItemsImportPreview | null>(null);
  /** The text that preview was of: APPLY is offered only while the box still matches it. */
  const [previewed, setPreviewed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  // Which type the downloads and COPY EXAMPLE TEXT hold (9d3b2): every one (none picked), or one alone.
  const types = itemTypes(definition);
  const [only, setOnly] = useState<string | null>(null);
  const one = types.some((t) => t.id === only) ? only! : undefined;
  const [copied, setCopied] = useState<string | null>(null);
  const copyExample = () => {
    const done = (words: string) => { setCopied(words); setTimeout(() => setCopied(null), 2500); };
    // Refused where the browser keeps the clipboard shut: DOWNLOAD EXAMPLE holds the same text.
    const refused = () => done('YOUR BROWSER WON\'T COPY: DOWNLOAD EXAMPLE holds the same text');
    if (!navigator.clipboard) { refused(); return; }
    navigator.clipboard.writeText(exampleItemsFile(definition, one)).then(() => done('COPIED: paste it wherever is easiest to fill in, then back here'), refused);
  };

  const tooBig = new Blob([text]).size > MAX_BYTES;
  const stale = previewed !== null && previewed !== text;
  const current = preview && !stale ? preview : null;
  const skipped = current?.skipped ?? [];
  const bad = new Map(skipped.map((s) => [s.line, s.message]));
  const canApply = !!current && current.changes > 0 && !busy;

  const change = (next: string) => { setText(next); setMessage(null); };
  const runPreview = async () => {
    if (!api || !text.trim() || tooBig) return;
    setBusy(true);
    setMessage(null);
    const r = await api.importItems(definition, text);
    setBusy(false);
    if (!r.ok) { setPreview(null); setPreviewed(null); setMessage(r.error); return; }
    setPreview(r.value);
    setPreviewed(text);
  };
  const apply = () => {
    if (!current || !canApply) return;
    const before = new Set(itemIdsOf(definition.items as Record<string, unknown> | undefined));
    edit(withImportedItems(definition, current.items));
    onApplied(itemIdsOf(current.items).filter((id) => !before.has(id)),
      `APPLIED · ${plural(current.changes, 'CHANGE')} IN THE DRAFT${skipped.length ? `, ${plural(skipped.length, 'LINE')} SKIPPED` : ''} · SAVED WITH IT, LIVE ON PUBLISH`);
  };
  const goTo = (line: number) => {
    const el = box.current;
    if (!el) return;
    const { from, to } = lineRange(text, line);
    el.focus();
    el.setSelectionRange(from, to);
    el.scrollTop = Math.max(0, (line - 4) * LINE);
    if (gutter.current) gutter.current.scrollTop = el.scrollTop;
  };
  const pick = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_BYTES) { setMessage(`That file is ${Math.round(f.size / 1000)} KB. Split it into files of under ${MAX_BYTES / 1000} KB.`); return; }
    const reader = new FileReader();
    reader.onload = () => { change(String(reader.result ?? '')); setPreview(null); setPreviewed(null); };
    reader.readAsText(f);
  };
  const lineLink = (line: number) => (
    <button key={line} type="button" style={link} aria-label={`Go to line ${line}`} onClick={() => goTo(line)}>{`line ${line}`}</button>
  );

  return (
    <section aria-label="Import items" style={{ border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <FieldName hint={HINTS['items.import']} style={small}>IMPORT · ITEMS</FieldName>
        <button type="button" className="utility-btn" style={btn} onClick={onClose}>CLOSE</button>
      </div>
      <p style={why}>
        Items and their features, matched by name: a name already here is updated (and made its section&apos;s type), a new one is added,
        and nothing is deleted. Each section is one of this system&apos;s types with its own columns. There is no undo, so download this
        list first to keep a copy.
      </p>
      <div style={row}>
        <button type="button" className="utility-btn" style={btn} title="The items as they are now, to keep as a copy or edit and import back"
          onClick={() => downloadText(itemsFileName(definition, 'list', one), itemsListFile(definition, one))}>DOWNLOAD THIS LIST</button>
        <button type="button" className="utility-btn" style={btn} title="A file made from this system, a section per type, with made-up rows to replace"
          onClick={() => downloadText(itemsFileName(definition, 'example', one), exampleItemsFile(definition, one))}>DOWNLOAD EXAMPLE</button>
        <button type="button" className="utility-btn" style={btn} title="The example as text, to paste wherever it is easiest to fill in" onClick={copyExample}>COPY EXAMPLE TEXT</button>
        <button type="button" className="utility-btn" style={btn} onClick={() => file.current?.click()}>UPLOAD FILE</button>
        <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" aria-label="File to import" style={{ display: 'none' }}
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {/* Of every type, or one alone (9d3b2): a spell list kept apart from the gear. */}
      {types.length > 1 && (
        <div role="group" aria-label="Of which types" style={row}>
          <span style={small}>OF</span>
          {[{ id: null as string | null, label: 'ALL TYPES' }, ...types.map((t) => ({ id: t.id as string | null, label: (t.label.trim() || t.id).toUpperCase() }))].map((t) => (
            <button key={t.id ?? ''} type="button" className={`utility-btn${(one ?? null) === t.id ? ' active' : ''}`} style={btn} aria-pressed={(one ?? null) === t.id}
              onClick={() => setOnly(t.id)}>{t.label}</button>
          ))}
        </div>
      )}
      {copied && <p role="status" aria-label="Copied" style={{ ...why, color: 'var(--cyan)' }}>{copied}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', border: '1px solid var(--dark-green)', height: 280, resize: 'vertical', overflow: 'hidden' }}>
        <div ref={gutter} aria-hidden="true" data-testid="import-gutter"
          style={{ ...lines, overflow: 'hidden', borderRight: '1px solid var(--dark-green)', color: 'var(--green)', opacity: 0.85, userSelect: 'none', textAlign: 'right' }}>
          {text.split('\n').map((_, i) => {
            const mistake = bad.get(i + 1);
            return (
              <div key={i} title={mistake} data-bad={mistake ? 'true' : undefined}
                style={mistake ? { background: 'var(--warning)', color: 'var(--black)', padding: '0 2px' } : { opacity: 0.55, padding: '0 2px' }}>
                {mistake ? '!' : ''}{i + 1}
              </div>
            );
          })}
        </div>
        <textarea ref={box} value={text} aria-label="Text to import" spellCheck={false} className="cyber-scroll"
          placeholder={itemsHint(definition)}
          onChange={(e) => change(e.target.value)}
          onScroll={(e) => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop; }}
          style={{ ...lines, background: 'var(--black)', color: 'var(--green)', border: 0, resize: 'none', whiteSpace: 'pre', overflow: 'auto', height: '100%', width: '100%', outline: 'none' }} />
      </div>
      {tooBig && <p style={{ ...why, color: 'var(--danger)' }}>That is too much to read at once. Split it into pieces of under {MAX_BYTES / 1000} KB.</p>}

      <div style={row}>
        <button type="button" className="utility-btn" style={btn} disabled={!api || !text.trim() || tooBig || busy}
          title={api ? undefined : 'Needs the server'} onClick={runPreview}>{busy ? 'READING…' : 'PREVIEW'}</button>
        <button type="button" className="utility-btn active" style={btn} disabled={!canApply}
          title={stale ? 'The text changed since it was previewed. PREVIEW it again first.' : undefined} onClick={apply}>
          {current && current.changes > 0 ? `APPLY ${plural(current.changes, 'CHANGE')}${skipped.length ? `, SKIP ${plural(skipped.length, 'LINE')}` : ''}` : 'APPLY'}
        </button>
        {stale && <span style={{ ...small, color: 'var(--warning)', opacity: 1 }}>CHANGED SINCE PREVIEW · PREVIEW AGAIN</span>}
      </div>
      {message && <p role="alert" style={{ ...why, color: 'var(--danger)' }}>{message}</p>}

      {current && (
        <div role="status" aria-label="Preview" style={{ borderTop: '1px solid var(--dark-green)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {skipped.length > 0 && (
            <div role="alert" style={{ border: '1px solid var(--warning)', color: 'var(--warning)', padding: '6px 10px', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ letterSpacing: 1 }}>⚠ {skipped.length === 1 ? '1 LINE HAS A MISTAKE' : `${skipped.length} LINES HAVE MISTAKES`} AND WILL BE SKIPPED</span>
              <span>
                On {skipped.map((s, i) => [i ? (i === skipped.length - 1 ? ' and ' : ', ') : '', lineLink(s.line)])}.
                {' '}Fix {skipped.length === 1 ? 'it' : 'them'} and PREVIEW again, or APPLY the rest without {skipped.length === 1 ? 'it' : 'them'}.
              </span>
            </div>
          )}
          <span style={{ color: 'var(--cyan)', fontSize: 12, letterSpacing: 1 }}>
            {plural(current.changes, 'CHANGE')} · {current.same} ALREADY THE SAME{skipped.length ? ` · ${plural(skipped.length, 'LINE')} SKIPPED` : ''}
          </span>
          <Group title="NEW ITEMS" tone="var(--cyan)" items={current.added.items.map((i) => `${i.item.toUpperCase()} · ${i.type.toUpperCase()}`)} />
          <Group title="CHANGED" tone="var(--green)" items={current.changed.items.map((i) => `${i.item.toUpperCase()} · ${i.parts.map((p) => itemPartText(definition, p)).join(' · ')}`)} />
          <Group title="NEW FEATURES" tone="var(--cyan)" items={current.added.features.map((f) => `${f.item.toUpperCase()} · ${f.feature.toUpperCase()}`)} />
          <Group title="CHANGED FEATURES" tone="var(--green)" items={current.changed.features.map((f) => `${f.item.toUpperCase()} · ${f.feature.toUpperCase()} · ${f.parts.map((p) => itemPartText(definition, p)).join(' · ')}`)} />
          <Group title="SKIPPED, NOTHING FROM THESE LINES GOES IN" tone="var(--warning)"
            items={skipped.map((s) => <>{lineLink(s.line)}{` · ${s.message}`}</>)} />
          <Group title="GOOD TO KNOW" tone="var(--green)"
            items={[...current.notes.map((n) => `LINE ${n.line} · ${n.message}`), 'Nothing is deleted: items and features not in the file stay as they are.']} />
          {current.changes === 0 && <p style={{ ...why, color: 'var(--warning)' }}>Nothing in that changes the items, so there is nothing to apply.</p>}
        </div>
      )}
    </section>
  );
}
