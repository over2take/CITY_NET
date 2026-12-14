import { loadCampusModels } from '../utils/campusLibrary';
import { useState } from 'react';
import { isModelPart, libraryModels, roleLabels, type BuildingRole, type LibraryModel, type ModelRoles } from '../cityGen/buildingSelection';

const roleHints: Record<BuildingRole, string> = {
  residential: 'Open Courts or street rows with Alleys on.',
  storefront: 'Open Courts, Corporate Campuses or street rows with Alleys on.',
  civic: 'Enable Market Court under Open Courts for a public building opposite the shops.',
  workshop: 'Enable Alleys for workshops on deep Balanced street rows.',
  headquarters: 'Enable Corporate Campuses for headquarters sites.',
  office: 'Enable Corporate Campuses for office sites.',
  service: 'Enable Corporate Campuses for service sites.',
};

export function CampusModels({ token, storageKey, roles, onChange }: {
  token: string; storageKey: string; roles: ModelRoles; onChange: (next: ModelRoles) => void;
}) {
  const [library, setLibrary] = useState<LibraryModel[]>();
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  async function reload() {
    setLoading(true);
    setNotice('');
    try { setLibrary(await loadCampusModels(token)); }
    catch { setNotice('Could not load custom structures. Try refreshing the library.'); }
    finally { setLoading(false); }
  }
  function assign(id: number, value: string) {
    const saved = assignRole(storageKey, roles, id, value, onChange);
    setNotice(saved ? '' : 'Roles will only last until this panel closes.');
  }
  return (
    <details onToggle={e => { if (e.currentTarget.open && !library && !loading) void reload(); }}>
      <summary>SAVED MODELS <span>{Object.keys(roles).length} ASSIGNED</span></summary>
      <p className="city-hint">Changes save immediately in this browser.</p>
      {library?.length === 0 && <p className="city-hint">No saved CUSTOM structures yet.</p>}
      {library?.map(model => {
        const valid = libraryModels([model], { [model.id]: 'office' }).length > 0;
        const role = roles[model.id];
        return <label key={model.id} style={{display: 'block', marginBottom: '6px', overflowWrap: 'anywhere'}}>
          {model.name || 'Custom'} #{model.id}
          <select value={role ?? ''} onChange={e => assign(model.id, e.target.value)}
            style={{display: 'block', width: '100%'}}>
            <RoleOptions valid={valid} />
          </select>
          {valid && role && <small>{roleHints[role]}</small>}
          {!valid && <span>Requires upright boxes, cylinders, spheres or pyramids.</span>}
        </label>;
      })}
      {notice && <p role="status">{notice}</p>}
      <button type="button" className="utility-btn" disabled={loading} onClick={reload}>
        {loading ? 'LOADING...' : 'REFRESH LIBRARY'}
      </button>
      {Object.keys(roles).length > 0 && <button type="button" className="utility-btn" onClick={() => {
        onChange({});
        try { localStorage.removeItem(storageKey); } catch { setNotice('Could not clear saved roles.'); }
      }}>CLEAR ROLES</button>}
    </details>
  );
}

function RoleOptions({ valid }: { valid: boolean }) {
  return <>
    <option value="">Off</option>
    {Object.entries(roleLabels).map(([key, name]) =>
      <option key={key} value={key} disabled={!valid}>{name}</option>)}
  </>;
}

function assignRole(key: string, roles: ModelRoles, id: number, value: string, onChange: (next: ModelRoles) => void) {
  const next = { ...roles };
  if (value) next[id] = value as BuildingRole;
  else delete next[id];
  onChange(next);
  try {
    localStorage.setItem(key, JSON.stringify(next));
    return true;
  } catch { return false; }
}

export function StructureRegistration({ ids, locations, classification, classify, token, storageKey, roles, onChange, notify, finish }: {
  ids: number[]; locations: LibraryModel[]; classification: string; classify: (value: string) => void;
  token: string; storageKey: string; roles: ModelRoles; onChange: (next: ModelRoles) => void;
  notify: (message: string) => void; finish: () => void;
}) {
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const root = ids[0];
  const role = classification === 'CUSTOM' ? draft ?? roles[root] ?? '' : '';
  const selected = new Set(ids);
  const parts = locations.filter(p => selected.has(p.id));
  const valid = parts.length === ids.length && parts.every(isModelPart);
  async function save() {
    if (!ids.length) return notify('SELECT AT LEAST 1 UNIT');
    setSaving(true);
    try {
      const res = await fetch('/api/locations/join', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids, classification: classification || undefined }),
      });
      if (!res.ok) throw new Error();
      const { rootId } = await res.json();
      let message = 'STRUCTURES_CLASSIFIED/JOINED';
      if (classification === 'CUSTOM' && (role || roles[root])) {
        const saved = assignRole(storageKey, roles, rootId ?? root, role, onChange);
        message = role ? 'SAVED · ARCHITECTURE 2.0 · ' + roleLabels[role as BuildingRole].toUpperCase()
          : 'SAVED · REMOVED FROM GENERATION';
        if (!saved) message += ' · ROLE CHANGE ONLY FOR THIS SESSION';
      }
      notify(message);
      finish();
    } catch {
      notify('COULD NOT SAVE CUSTOM STRUCTURE');
    } finally { setSaving(false); }
  }
  return <>
    <div style={{marginTop: '15px'}}>
      <div style={{fontSize: '0.7rem', marginBottom: '5px'}}>CLASSIFICATION (optional)</div>
      <div className="button-group" style={{display: 'flex', flexWrap: 'wrap', gap: '4px'}}>
        {['CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL', 'LANDMARK', 'MARKETS', 'CUSTOM'].map(t => (
          <button key={t} type="button" className={classification === t ? 'active' : ''}
            onClick={() => classify(classification === t ? '' : t)}
            style={{fontSize: '0.7rem', padding: '4px 8px'}}>{t}</button>
        ))}
      </div>
      <label style={{display: 'block', marginTop: '14px', fontSize: '.7rem'}}>
        ARCHITECTURE 2.0 · GENERATION ROLE
        <select value={role} disabled={!ids.length || saving} style={{display: 'block', width: '100%', marginTop: '5px'}}
          onChange={e => { setDraft(e.target.value); if (e.target.value) classify('CUSTOM'); }}>
          <RoleOptions valid={valid} />
        </select>
      </label>
      <p style={{fontSize: '.7rem', lineHeight: 1.5}}>
        {!ids.length ? 'Select a structure to assign a role.' : !valid
          ? 'Generation requires upright boxes, cylinders, spheres or pyramids.'
            : role ? roleHints[role as BuildingRole] : 'Choosing a role sets CUSTOM. Roles stay in this browser.'}
      </p>
      {classification === 'CUSTOM' && <p style={{fontSize: '.7rem'}}>
        Save the same root to update the prefab. Off keeps it available for manual placement.
      </p>}
    </div>
    <button className="upload-btn" style={{marginTop: '15px'}} disabled={saving || (!!role && !valid)}
      onClick={save}>SAVE_CUSTOM_STRUCTURE</button>
  </>;
}
