import { loadCampusModels } from '../utils/campusLibrary';
import { useState } from 'react';
import { libraryModels, roleLabels, type BuildingRole, type LibraryModel, type ModelRoles } from '../cityGen/buildingSelection';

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
    const next = { ...roles };
    if (value) next[id] = value as BuildingRole;
    else delete next[id];
    onChange(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setNotice('');
    } catch { setNotice('Roles will only last until this panel closes.'); }
  }
  return (
    <details onToggle={e => { if (e.currentTarget.open && !library && !loading) void reload(); }}>
      <summary>CUSTOM MODELS <span>{Object.keys(roles).length} ASSIGNED</span></summary>
      <p className="city-hint">Save a group in CUSTOM_STRUCT as CUSTOM. Save the same root again to update it.
        Roles stay in this browser. Compatible models join the built-in pool.</p>
      {library?.length === 0 && <p className="city-hint">No saved CUSTOM structures yet.</p>}
      {library?.map(model => {
        const valid = libraryModels([model], { [model.id]: 'office' }).length > 0;
        return <label key={model.id} style={{display: 'block', marginBottom: '6px', overflowWrap: 'anywhere'}}>
          {model.name || 'Custom'} #{model.id}
          <select value={roles[model.id] ?? ''} onChange={e => assign(model.id, e.target.value)}
            style={{display: 'block', width: '100%'}}>
            <option value="">Off</option>
            {Object.entries(roleLabels).map(([key, name]) =>
              <option key={key} value={key} disabled={!valid}>{name}</option>)}
          </select>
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
