import { createPortal } from 'react-dom';
import { themeRoot } from '../utils/themeRoot';
import { loadSteps, loadTitle, type MapLoad } from '../utils/mapLoading';

/** What the map is doing while a large one loads, above every window (2026-12-24: "this should be above all"). */
export function MapLoadingSign({ load, onTryAgain }: { load: MapLoad | null; onTryAgain: () => void }) {
  if (!load?.shown) return null;
  const steps = loadSteps(load);
  return createPortal(
    <div className="panel map-loading" role={load.failed ? 'alert' : 'status'} aria-label="The map is loading">
      <h3>{loadTitle(load)}</h3>
      {steps.map((words, i) => {
        if (i < steps.length - 1) return <div key={words}>✓ {words}</div>;
        return load.failed
          ? <div key={words} style={{ color: 'var(--danger)' }}>FAILED · {words}: no answer from the server. Trying again.</div>
          : <div key={words}>… {words}</div>;
      })}
      {load.failed && <button type="button" className="utility-btn" onClick={onTryAgain}>TRY AGAIN</button>}
    </div>,
    themeRoot(),
  );
}
