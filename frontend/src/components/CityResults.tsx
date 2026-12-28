import { useState } from 'react';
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
  return <>
    <button type="button" className="city-found" disabled={!count} onClick={locate}>
      <strong>{count}</strong> {row.label}{' '}
      {count > 0 && <span>{index < 0 ? 'LOCATE' : (index + 1) + '/' + count}</span>}
    </button>
    {row.hint && <p className="city-hint">{row.hint}</p>}
  </>;
}

/** CITY_GENERATOR's RESULT page: how many of each the last city got, and the way to each. */
export function CityResults({ report, onLocate }: {
  /** None while the next one is being made. */
  report?: { rows: PlacementRow[]; seed: number };
  onLocate: (target: CameraTarget) => void;
}) {
  if (!report) return <p className="city-hint">Being made.</p>;
  return <>
    <p className="city-hint">Seed {report.seed}. {report.rows.length ? 'Click a line to go there, again for the next one.' : 'Nothing to count: every setting on BLOCKS is off.'}</p>
    {report.rows.map(row => <ResultLine key={row.label} row={row} onLocate={onLocate} />)}
  </>;
}
