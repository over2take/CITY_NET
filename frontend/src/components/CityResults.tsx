import { useEffect, useRef, useState } from 'react';
import type { PlacementRow } from '../cityGen/v2/details/placementReport';
import type { CameraTarget } from '../types';

function ResultLine({ row, onLocate }: { row: PlacementRow; onLocate: (target: CameraTarget) => void }) {
  const [index, setIndex] = useState(-1);
  const count = row.sites.length;
  function locate() {
    const next = (index + 1) % count;
    const { x, z } = row.sites[next];
    setIndex(next);
    onLocate({ pos: [x, 0, z], size: 24, overhead: true });
  }
  return <div>
    <button className="utility-btn" disabled={!count} onClick={locate}>
      <strong>{count}</strong> {row.label}{' '}
      {count > 0 && <span>{index < 0 ? 'LOCATE' : (index + 1) + '/' + count}</span>}
    </button>
    {row.hint && <p className="city-hint">{row.hint}</p>}
  </div>;
}

export function CityResults({ report, onLocate }: {
  report: { rows: PlacementRow[]; seed: number };
  onLocate: (target: CameraTarget) => void;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (panel.current) {
      panel.current.open = true;
      panel.current.parentElement?.scrollTo?.(0, 0);
    }
  }, [report]);
  return <details ref={panel} className="city-results">
    <summary>CITY_GENERATED · {report.seed}</summary>
    <p className="city-hint">{report.rows.length
      ? 'Last run only. Select a count to cycle through sites overhead.'
      : 'No detail types selected for this run.'}</p>
    {report.rows.map(row => <ResultLine key={row.label} row={row} onLocate={onLocate} />)}
  </details>;
}
