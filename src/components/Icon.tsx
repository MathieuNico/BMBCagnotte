const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  users:
    'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.4a3.5 3.5 0 010 6.4M17.5 14.8c2.1.6 3.5 2.500 3.5 5.2',
  chart: 'M5 20v-7M12 20V4M19 20v-11',
  tag: 'M3.500 12.5V4.500a1 1 0 011-1h8l8 8-9 9-8-8zM8.500 8.500h.01',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  trash: 'M4 7h16M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5M14 11v5',
  share: 'M12 15V4M8 7.500L12 3.500l4 4M6 11H5v9.500h14V11h-1',
  refresh: 'M20 11a8 8 0 10-2.300 6.200M20 4.500V11h-6.500',
  logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  key: 'M8 19.500a4.500 4.500 0 100-9 4.500 4.500 0 000 9zM11.200 11.800L19.500 3.500M16 7l3 3',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20.500 20.500L16 16',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
