// One line-icon set for the dashboard.
const P = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9M10 20.5a2.2 2.2 0 0 0 4 0",
  orders: "M7 3h10a2 2 0 0 1 2 2v16l-3-2-4 2-4-2-3 2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6",
  payments: "M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6.5 10v5M17.5 10v5",
  merchants: "M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M9.5 20v-5h5v5",
  products: "M5 4h13a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5zM8.5 4v16M12 9h4M12 13h4M3 8h3M3 12h3M3 16h3",
  staff: "M3 9l9-5 9 5v11h-4v-7H7v7H3zM7 17h10",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  menu: "M4 7h16M4 12h16M4 17h16",
  dots: "M12 5.5h.01M12 12h.01M12 18.5h.01",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  key: "M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l8-8M16 7l3 3",
  pause: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M10 9v6M14 9v6",
  check: "M5 13l4 4L19 7",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  tag: "M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01",
  file: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7",
  share: "M12 15V3M8 7l4-4 4 4M5 12v8h14v-8",
  download: "M12 3v12M8 11l4 4 4-4M4 20h16",
  upload: "M12 16V4M8 8l4-4 4 4M4 20h16",
  box: "M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9",
  chart: "M4 20h16M7 20v-7M12 20V5M17 20v-10",
  cart: "M3 4h2l2.4 11h11L21 8H6.2M9 20h.01M18 20h.01",
  wallet: "M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h2",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 4-6 8-6s8 2 8 6",
  phone: "M6 3h4l1.5 5L9 10a12 12 0 0 0 5 5l2-2.5 5 1.5V18a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3",
  back: "M9 6l6 6-6 6",
  pin: "M12 21s7-6.5 7-11.5a7 7 0 1 0-14 0C5 14.5 12 21 12 21M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  facebook: "M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z",
  chevron: "M15 6l-6 6 6 6",
} as const;
export type IconName = keyof typeof P;

export function Icon({ name, size = 20, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "dots" ? 3 : 1.9} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}
