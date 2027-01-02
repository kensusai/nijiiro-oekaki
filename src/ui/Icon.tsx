import type { ReactNode } from "react";

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const ICONS = {
  pen: (
    <path
      {...stroke}
      d="M5 19l1.2-4.6L16.5 4.1a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L9.6 17.8 5 19z"
    />
  ),
  rainbow: (
    <>
      <path
        d="M3 18a9 9 0 0 1 18 0"
        fill="none"
        stroke="#ff5d7a"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <path
        d="M6.5 18a5.5 5.5 0 0 1 11 0"
        fill="none"
        stroke="#ffc233"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <path
        d="M10 18a2 2 0 0 1 4 0"
        fill="none"
        stroke="#3ec5ff"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
    </>
  ),
  sparkle: (
    <>
      <path
        fill="currentColor"
        d="M12 2.5l2.1 6.4 6.4 2.1-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1L12 2.5z"
      />
      <circle fill="currentColor" cx="19" cy="18.5" r="1.6" />
      <circle fill="currentColor" cx="5" cy="5" r="1.2" />
    </>
  ),
  eraser: (
    <>
      <path
        {...stroke}
        d="M4 15.5l8.5-8.5a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 18.5H7L4 15.5z"
      />
      <path {...stroke} d="M9 10.5l5.5 5.5" />
    </>
  ),
  stamp: (
    <path
      {...stroke}
      d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8L12 3z"
    />
  ),
  bucket: (
    <>
      <path
        {...stroke}
        d="M5 9h14l-1.6 10a2 2 0 0 1-2 1.7H8.6a2 2 0 0 1-2-1.7L5 9z"
      />
      <path {...stroke} d="M7.5 9a4.5 4.5 0 0 1 9 0" />
    </>
  ),
  check: <path {...stroke} strokeWidth={3} d="M5 12.5l4.5 4.5L19 7.5" />,
  undo: (
    <>
      <path {...stroke} d="M8 6L4 10l4 4" />
      <path {...stroke} d="M4.5 10H14a5 5 0 0 1 0 10h-3" />
    </>
  ),
  redo: (
    <>
      <path {...stroke} d="M16 6l4 4-4 4" />
      <path {...stroke} d="M19.5 10H10a5 5 0 0 0 0 10h3" />
    </>
  ),
  gallery: (
    <>
      <rect {...stroke} x="3.5" y="4" width="7" height="7" rx="2" />
      <rect {...stroke} x="13.5" y="4" width="7" height="7" rx="2" />
      <rect {...stroke} x="3.5" y="14" width="7" height="7" rx="2" />
      <rect {...stroke} x="13.5" y="14" width="7" height="7" rx="2" />
    </>
  ),
  trash: (
    <path
      {...stroke}
      d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L17 7"
    />
  ),
  cube: (
    <>
      <path {...stroke} d="M12 2.5l8 4.5v9.5l-8 5-8-5V7l8-4.5z" />
      <path {...stroke} d="M4 7l8 4.8L20 7M12 11.8V21.5" />
    </>
  ),
  back: <path {...stroke} strokeWidth={2.6} d="M14 5l-7 7 7 7" />,
  photo: (
    <>
      <rect {...stroke} x="3" y="6" width="18" height="14" rx="3" />
      <circle {...stroke} cx="12" cy="13" r="3.5" />
      <path {...stroke} d="M8 6l1.5-2.5h5L16 6" />
    </>
  ),
  together: (
    <>
      <circle {...stroke} cx="7" cy="7.5" r="2.6" />
      <circle {...stroke} cx="17" cy="7.5" r="2.6" />
      <path
        {...stroke}
        d="M2.5 20v-2.5a4.5 4.5 0 0 1 9 0M12.5 17.5a4.5 4.5 0 0 1 9 0V20"
      />
      <path {...stroke} d="M10.5 15.5l1.5 1.5 1.5-1.5" />
    </>
  ),
  album: (
    <>
      <rect {...stroke} x="3" y="8" width="15" height="13" rx="3" />
      <path {...stroke} d="M7 4.5h11a3 3 0 0 1 3 3V17" />
      <path {...stroke} d="M6.5 17.5l3.5-4 3 3 1.5-1.5 2 2.5" />
    </>
  ),
  movie: (
    <>
      <rect {...stroke} x="3" y="6" width="13" height="12" rx="3" />
      <path {...stroke} d="M16 10.5l5-3v9l-5-3" />
    </>
  ),
  park: (
    <>
      <path {...stroke} d="M3 19h18" />
      <circle {...stroke} cx="8" cy="10" r="4" />
      <path {...stroke} d="M8 14v5M14 19l3-7 3 7" />
    </>
  ),
  scenery: (
    <>
      <rect {...stroke} x="3" y="4" width="18" height="16" rx="3" />
      <circle {...stroke} cx="8.5" cy="9.5" r="1.8" />
      <path {...stroke} d="M3.5 17.5l5-5 3.5 3.5 3-3 5.5 5.5" />
    </>
  ),
  music: (
    <>
      <path {...stroke} d="M9 17.5V6l10-2v11.5" />
      <circle {...stroke} cx="6.5" cy="17.5" r="2.5" />
      <circle {...stroke} cx="16.5" cy="15.5" r="2.5" />
    </>
  ),
  musicOff: (
    <>
      <path {...stroke} d="M9 17.5V6l10-2v11.5" />
      <circle {...stroke} cx="6.5" cy="17.5" r="2.5" />
      <circle {...stroke} cx="16.5" cy="15.5" r="2.5" />
      <path {...stroke} strokeWidth={2.6} d="M4 4l16 16" />
    </>
  ),
  cameraMode: (
    <>
      <path
        {...stroke}
        d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16"
      />
      <path
        {...stroke}
        d="M12 7.5l4 2.2v4.6l-4 2.2-4-2.2V9.7l4-2.2zM8 9.7l4 2.3 4-2.3M12 12v4.5"
      />
    </>
  ),
  cameraOff: (
    <>
      <rect {...stroke} x="3" y="6" width="18" height="14" rx="3" />
      <circle {...stroke} cx="12" cy="13" r="3.5" />
      <path {...stroke} d="M8 6l1.5-2.5h5L16 6" />
      <path {...stroke} strokeWidth={2.6} d="M4 3l16 19" />
    </>
  ),
  flip: (
    <>
      <path {...stroke} d="M4 11a8 8 0 0 1 14-4.5L20 9M20 4v5h-5" />
      <path {...stroke} d="M20 13a8 8 0 0 1-14 4.5L4 15M4 20v-5h5" />
    </>
  ),
  plus: <path {...stroke} strokeWidth={3} d="M12 5v14M5 12h14" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

type IconProps = {
  name: IconName;
  size?: number;
};

/** Decorative icon. The control that contains it carries the accessible name. */
export function Icon({ name, size = 26 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}
