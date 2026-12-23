import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function BookOpenIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 6.5C10.3 5.2 8 4.6 5 5v13c3-.4 5.3.2 7 1.5 1.7-1.3 4-1.9 7-1.5V5c-3-.4-5.3.2-7 1.5Z" />
      <path d="M12 6.5V19.5" />
    </Svg>
  );
}

export function TafsirIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 4.5h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2V4.5Z" />
      <path d="M5 17.5h13" />
      <path d="M9 8.5h5M9 12h5" />
    </Svg>
  );
}

export function HeadphonesIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <path d="M4 14h3a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2v-3Z" />
      <path d="M20 14h-3a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2v-3Z" />
    </Svg>
  );
}

export function MosqueIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 21v-6.2C5 11.6 8.1 9.8 12 7.4c3.9 2.4 7 4.2 7 7.4V21" />
      <path d="M3 21h18" />
      <path d="M10 21v-3.4a2 2 0 0 1 4 0V21" />
      <path d="M12 3.2c-.9.6-1.4 1.3-1.4 2.1 0 .9.6 1.6 1.4 2 .8-.4 1.4-1.1 1.4-2 0-.8-.5-1.5-1.4-2.1Z" />
    </Svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Svg>
  );
}

export function ChartIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 20h16" />
      <path d="M7 20v-6" />
      <path d="M12 20V5" />
      <path d="M17 20V9" />
    </Svg>
  );
}

export function PlayIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {/* RTL: forward points to the left. */}
      <path d="M7.5 5.2a1 1 0 0 1 1.52-.85l10 6.8a1 1 0 0 1 0 1.7l-10 6.8a1 1 0 0 1-1.52-.85V5.2Z" />
    </svg>
  );
}

export function PauseIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <rect x="6" y="5" width="4.2" height="14" rx="1.2" />
      <rect x="13.8" y="5" width="4.2" height="14" rx="1.2" />
    </svg>
  );
}

/** Previous ayah in RTL: points right, toward the beginning. */
export function PreviousAyahIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M5.5 5.8a1 1 0 0 1 1-1h1.6a1 1 0 0 1 1 1v12.4a1 1 0 0 1-1 1H6.5a1 1 0 0 1-1-1V5.8Z" />
      <path d="M19 5.6a1 1 0 0 0-1.55-.83l-7.4 5.4a1.25 1.25 0 0 0 0 2.05l7.4 5.4A1 1 0 0 0 19 16.8V5.6Z" />
    </svg>
  );
}

/** Next ayah in RTL: points left, toward the end. */
export function NextAyahIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M18.5 5.8a1 1 0 0 0-1-1h-1.6a1 1 0 0 0-1 1v12.4a1 1 0 0 0 1 1h1.6a1 1 0 0 0 1-1V5.8Z" />
      <path d="M5 5.6a1 1 0 0 1 1.55-.83l7.4 5.4a1.25 1.25 0 0 1 0 2.05l-7.4 5.4A1 1 0 0 1 5 16.8V5.6Z" />
    </svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m14.5 6-6 6 6 6" />
    </Svg>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m9.5 6 6 6-6 6" />
    </Svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Svg>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
    </Svg>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </Svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19.5 14.2A7.6 7.6 0 0 1 9.8 4.5a.6.6 0 0 0-.8-.7 8.4 8.4 0 1 0 11.2 11.2.6.6 0 0 0-.7-.8Z" />
    </Svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.8V5M12 19v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.8 12H5M19 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
    </Svg>
  );
}

export function SnowIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 2v20M2 12h20M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
      <circle cx="12" cy="12" r="2" />
    </Svg>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="18" cy="5.5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="18.5" r="2.5" />
      <path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" />
    </Svg>
  );
}

export function BookmarkIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <Svg fill={filled ? 'currentColor' : 'none'} {...props}>
      <path d="M6.5 4h11a1 1 0 0 1 1 1v14.1a.6.6 0 0 1-.95.47L12 15.7l-5.55 3.87a.6.6 0 0 1-.95-.47V5a1 1 0 0 1 1-1Z" />
    </Svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 11a8 8 0 0 0-14.5-3.5L4 9" />
      <path d="M4 4v5h5" />
      <path d="M4 13a8 8 0 0 0 14.5 3.5L20 15" />
      <path d="M20 20v-5h-5" />
    </Svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 20h14" />
    </Svg>
  );
}

/** The iPhone share symbol: a box with an arrow going up. */
export function IosShareIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 14V3" />
      <path d="m8 6.5 4-4 4 4" />
      <path d="M7 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2" />
    </Svg>
  );
}

export function LogoMark({ size = 42 }: { size?: number }) {
  return (
    <img
      src="/icons/icon-64.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="logo-mark"
    />
  );
}
