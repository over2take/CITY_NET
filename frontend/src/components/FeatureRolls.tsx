import React from 'react';
import type { FeatureShown, Worked } from '../sheets/choicesShown';
import type { PoolWorked } from '../sheets/casting';
import { rollCost, rollsGiven, type RollGiven } from '../sheets/featureRolls';
import { useFeaturePay } from '../hooks/useFeaturePay';
import { PayCount, PaySlots } from './FeatureUse';

interface Props {
  f: FeatureShown;
  worked: Worked;
  pools: PoolWorked[];
  /** Whether what it costs may be spent here: not on a sheet only read. */
  can: boolean;
  onRoll?: RollGiven;
  /** Once it is really rolled, for what it TAKES of a turn. */
  then?: () => void;
}

function GivenRoll({ f, id, label, worked, pools, can, onRoll, then }: Props & { id: string; label: string }) {
  const { cost, short, says } = rollCost(f, worked, pools);
  const pay = useFeaturePay(cost, (paid) => onRoll?.(f, id, paid, then));
  return (
    <span style={{ display: 'inline-flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap' }}>
      <PayCount of={`${label} with ${f.label}`} pay={pay} can={can} />
      <button type="button" className="utility-btn" aria-label={`Roll ${label} with ${f.label}`} disabled={!can || !!short} title={short ?? says} onClick={pay.press}
        style={{ fontSize: '0.6rem', padding: '1px 8px' }}>ROLL {label.toUpperCase()}</button>
      <PaySlots of={`${label} with ${f.label}`} pay={pay} />
    </span>
  );
}

/**
 * A button for each roll a feature gives (2026-12-28; approved mockup docs/mockups/hits-and-defense.html, part 3), on ACTIONS and beside the
 * feature: it rolls in the dice tray like any other, paying what using the feature costs, or nothing; grayed out, saying why, with none left.
 */
export function FeatureRolls(props: Props) {
  if (!props.onRoll) return null;
  return <>{rollsGiven(props.f).map((r) => <GivenRoll key={r.id} {...props} id={r.id} label={r.label} />)}</>;
}
