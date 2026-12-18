import React from 'react';

interface HextechCornerOrnamentsProps {
  color?: string;
  size?: number;
}

export const HextechCornerOrnaments: React.FC<HextechCornerOrnamentsProps> = ({
  color = '#E5C16C',
  size = 15,
}) => {
  const cornerStyle = 'pointer-events-none absolute z-30';
  return (
    <>
      {/* Top-Left */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className={`${cornerStyle} top-[3px] left-[3px]`}
      >
        <path d="M1.5 9.5V3L3 1.5H9.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        <polygon points="3.5,3.5 6.5,3.5 3.5,6.5" fill={color} />
      </svg>

      {/* Top-Right */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className={`${cornerStyle} top-[3px] right-[3px]`}
      >
        <path d="M10.5 1.5H17L18.5 3V9.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        <polygon points="16.5,3.5 13.5,3.5 16.5,6.5" fill={color} />
      </svg>

      {/* Bottom-Left */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className={`${cornerStyle} bottom-[3px] left-[3px]`}
      >
        <path d="M1.5 10.5V17L3 18.5H9.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        <polygon points="3.5,16.5 6.5,16.5 3.5,13.5" fill={color} />
      </svg>

      {/* Bottom-Right */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className={`${cornerStyle} bottom-[3px] right-[3px]`}
      >
        <path d="M18.5 10.5V17L17 18.5H10.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        <polygon points="16.5,16.5 13.5,16.5 16.5,13.5" fill={color} />
      </svg>
    </>
  );
};
