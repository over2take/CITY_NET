export interface ApproachProfile {
  run: number;
  extraWidth: number;
}

interface CorridorInput {
  start: number;
  end: number;
  crossing: number;
  setback: number;
  approach?: ApproachProfile;
}

/** Distances along the through route, measured from the same origin.
 * Keep both approaches at full length or fall back to surface frontage. */
export function planCorridor({ start, end, crossing, setback, approach }: CorridorInput) {
  if (!approach || approach.run <= 0 || Math.min(crossing - start, end - crossing) < approach.run) {
    return () => setback;
  }
  const { run, extraWidth } = approach;
  return (position: number) => {
    const taper = Math.max(0, 1 - Math.abs(position - crossing) / run);
    return setback + extraWidth * taper;
  };
}
