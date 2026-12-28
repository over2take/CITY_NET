import type { ComponentProps } from 'react';
import { PhotoToken } from './PhotoToken';
import { TokenGem } from './TokenGem';
import type { Side } from '../utils/tokenGem';
import type { TokenLook } from '../utils/tokenLook';
import type { useTokenBody } from '../hooks/useTokenBody';

/** A token as this table draws them (TOKEN_STYLE): its side's shape, or who it is on their ring. */
export function TokenBody({ side, look, body: { parts, color, face }, ring, selected, isBattleMap, hands }: {
  side: Side; look: TokenLook; body: ReturnType<typeof useTokenBody>; ring?: string | null; selected: boolean; isBattleMap: boolean; hands: ComponentProps<typeof TokenGem>['hands'];
}) {
  return look.photo
    ? <PhotoToken ring={ring} color={color} background={look.background} face={face} selected={selected} moving={look.moving} isBattleMap={isBattleMap}
        disc={parts.disc} stem={parts.stem} there={parts.there} hands={hands} />
    : <TokenGem side={side} color={color} selected={selected} turn={parts.turn} core={parts.core} hands={hands} />;
}
