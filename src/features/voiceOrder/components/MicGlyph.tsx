import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

/** The microphone from the design, drawn on a 24 grid. */
export function MicGlyph({ size, color, strokeWidth = 2 }: { size: number; color: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={9} y={2.5} width={6} height={11.5} rx={3} stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M5 11.5a7 7 0 0 0 14 0M12 18.5V21.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
