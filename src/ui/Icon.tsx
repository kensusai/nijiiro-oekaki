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
