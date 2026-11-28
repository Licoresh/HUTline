import { useId, type SVGProps } from 'react'

/** One icon family: 24px grid, 1.75 stroke, round caps. */
const P: Record<string, string> = {
  tanker: 'M2 17V11l2-3h5v9M9 11.5h6V17M3.2 11h3.3M9 9.5h5.5M3.3 17.5a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0M10.8 17.5a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0M15 11c2-1.2 3.3-.2 3.6 1.6M17.5 14.5h4.5l-.6 5a1 1 0 0 1-1 .9h-1.3a1 1 0 0 1-1-.9z',
  mic: 'M12 3.5a3 3 0 0 0-3 3V11a3 3 0 0 0 6 0V6.5a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5M9 20.5h6',
  volume: 'M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9.2a4 4 0 0 1 0 5.600M18 6.800a7.500 7.500 0 0 1 0 10.400',
  volumeOff: 'M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM16 9.500l5 5M21 9.500l-5 5',
  stopSq: 'M7 7h10v10H7z',
  wave: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2',
  micOff: 'M4 4l16 16M9 9.5V6.500a3 3 0 0 1 5.800-1M15 10v1a3 3 0 0 1-.5 1.700M6 11a6 6 0 0 0 9.200 5.100M18 11a6 6 0 0 1-.7 2.800M12 17v3.500M9 20.500h6',
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5.5H9V20H5a1 1 0 0 1-1-1z',
  bell: 'M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2 2 0 0 0 4 0',
  back: 'm14.5 5-7 7 7 7',
  next: 'm9.5 5 7 7-7 7',
  down: 'm5 9.5 7 7 7-7',
  up: 'm5 14.5 7-7 7 7',
  left: 'm14.5 5-7 7 7 7',
  right: 'm9.5 5 7 7-7 7',
  drop: 'M12 3.5c3.4 4.3 6 7.4 6 10.5a6 6 0 0 1-12 0c0-3.100 2.600-6.200 6-10.500z',
  alert: 'M12 4 2.8 19.500h18.400zM12 10v4.500M12 17.200v.1',
  check: 'm5 12.500 4.500 4.500L19 7.500',
  checkCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm-4-8.800 2.800 2.800L16 9.500',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500V12l3 2',
  calendar: 'M5 6.500h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.500a1 1 0 0 1 1-1zM4 10.500h16M8 4v4M16 4v4',
  chat: 'M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4.500 3.500V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7.500 8.500a7.500 7.500 0 0 1 15 0',
  pin: 'M12 21s6.500-5.600 6.500-11A6.500 6.500 0 0 0 5.500 10c0 5.400 6.500 11 6.500 11zM12 12.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400z',
  locate: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 3v3M12 18v3M3 12h3M18 12h3',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  layers: 'm12 4 8.500 4.500L12 13 3.500 8.500zM3.500 12.500 12 17l8.500-4.500M3.500 16.500 12 21l8.500-4.500',
  send: 'M4 12 20 4l-5 16-3.500-6.500zM11.500 13.500 20 4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.500M12 7.800v.1',
  offline: 'M3 3l18 18M8.500 8.800A9 9 0 0 0 4 11.500M13 6.100A12 12 0 0 1 20.500 10M8.500 15a5 5 0 0 1 4-1.900M12 19.500v.1',
  refresh: 'M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 4.500v4.200h-4.200',
  close: 'M6 6l12 12M18 6 6 18',
  clipboard: 'M9 4.500h6a1 1 0 0 1 1 1V7H8V5.500a1 1 0 0 1 1-1zM8 6H6.500a1 1 0 0 0-1 1v12.500a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1H16M9 12h6M9 15.500h4',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.500 12h17M12 3c2.500 2.500 3.500 5.500 3.500 9s-1 6.500-3.500 9c-2.500-2.500-3.500-5.500-3.500-9s1-6.500 3.500-9z',
  edit: 'm4.500 19.500 1-4L16 5l3 3L8.500 18.500zM14 7l3 3',
  wrench: 'M14.500 6.500a4 4 0 0 0-5.200 5.200L4 17v3h3l5.300-5.300a4 4 0 0 0 5.200-5.200L15 12l-2.500-.5L12 9z',
  shield: 'M12 3.500 19 6v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z',
  tune: 'M5 7h9M18 7h1M5 17h1M10 17h9M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0z',
  list: 'M9 7h10M9 12h10M9 17h10M5 7v.1M5 12v.1M5 17v.1',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.800a2.800 2.800 0 1 0 0-5.600 2.800 2.800 0 0 0 0 5.600z',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  sun: 'M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  logout: 'M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9',
  lock: 'M6.500 11h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  hourglass: 'M7 3.500h10M7 20.500h10M8 3.500v3.200c0 1.800 1.200 3 4 5.300 2.800-2.300 4-3.500 4-5.300V3.500M8 20.500v-3.200c0-1.800 1.200-3 4-5.300 2.800 2.300 4 3.500 4 5.300v3.200',
  copy: 'M9 9h10.500v11H9zM5.500 15V4h10',
  image: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3 16l5-5 4 4 3-3 6 6M8.500 9.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3z',
  play: 'M8 5.500v13l11-6.500z',
  pause: 'M8.500 5v14M15.500 5v14',
  video: 'M4 7.500h10a1.500 1.500 0 0 1 1.500 1.500v6a1.500 1.500 0 0 1-1.500 1.500H4A1.500 1.500 0 0 1 2.500 15V9A1.500 1.500 0 0 1 4 7.500zM15.500 11l6-3.500v9l-6-3.500',
  flip: 'M4 8h13l-3-3M20 16H7l3 3',
  trash: 'M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12M10 11v5M14 11v5',
  upload: 'M12 16V5M7.500 9.500 12 5l4.500 4.500M5 19h14',
  camera: 'M4 8h3l1.500-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  signal: 'M5 12a10 10 0 0 1 14 0M8 15a6 6 0 0 1 8 0M11 18a2 2 0 0 1 2 0',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
}

export type IconName = keyof typeof P
interface Props extends Omit<SVGProps<SVGSVGElement>, 'name'> { name: IconName; size?: number; title?: string }
export function Icon({ name, size = 20, title, ...rest }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false" {...rest}>
      <path d={P[name]} />
    </svg>
  )
}

/** HUTline mark: a water drop carrying communication arcs. */
export function HutMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="HUTline" focusable="false">
      <rect width="32" height="32" rx="9" fill="var(--c-teal-600)" />
      <path d="M16 6c3.600 4.700 6 7.800 6 11a6 6 0 0 1-12 0c0-3.200 2.400-6.300 6-11z" fill="#fff" />
      <path d="M13 17.500a3.500 3.500 0 0 0 3.500 3.500" fill="none" stroke="var(--c-teal-600)" strokeWidth="1.600" strokeLinecap="round" />
      <path d="M13 14.500a6 6 0 0 1 6 6" fill="none" stroke="var(--c-teal-600)" strokeWidth="1.600" strokeLinecap="round" opacity=".55" />
    </svg>
  )
}

/** Map pin derived from the brand drop. Tip sits at the bottom centre of the box. */
export function HutPin({ size = 44, pulse }: { size?: number; pulse?: boolean }) {
  return (
    <svg className={pulse ? 'pin pin--busy' : 'pin'} width={size} height={size * 1.25} viewBox="0 0 44 55" aria-hidden="true" focusable="false">
      <ellipse cx="22" cy="51" rx="7" ry="2.500" fill="rgb(10 39 51 / .25)" />
      <path d="M22 50C22 50 5 33 5 20a17 17 0 0 1 34 0C39 33 22 50 22 50z" fill="var(--c-teal-600)" stroke="#fff" strokeWidth="2.500" />
      <path d="M22 11c3.800 4.800 6.500 8 6.500 11.200a6.500 6.500 0 0 1-13 0c0-3.200 2.700-6.400 6.500-11.200z" fill="#fff" />
    </svg>
  )
}

/** Ration rotation mark: a fire truck filling a bucket. The stream flows and the bucket slowly fills. */
export function RationTruck({ size = 132 }: { size?: number }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className="rtruck" width={size} height={(size * 96) / 160} viewBox="0 0 160 96" role="img" aria-label="Fire truck filling a bucket with water" focusable="false">
      <defs>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff7a66" /><stop offset="1" stopColor="#d6352b" /></linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c-aqua-300)" /><stop offset="1" stopColor="var(--c-teal-600)" /></linearGradient>
        <clipPath id={`${id}b`}><path d="M118 62h34l-4 22q-.6 3-3.600 3h-18.800q-3 0-3.600-3z" /></clipPath>
      </defs>
      <ellipse cx="62" cy="90" rx="58" ry="3.500" fill="var(--c-line-strong)" opacity=".5" />
      <g className="rtruck__rig">
        <path d="M8 76V50q0-3 2.500-4.500L26 38h14v38z" fill={`url(#${id}r)`} />
        <path d="M14 50l12-7h10v13H14z" fill="var(--c-aqua-100)" stroke="#b02a22" strokeWidth="1.500" strokeLinejoin="round" />
        <rect x="40" y="38" width="62" height="38" rx="4" fill={`url(#${id}r)`} />
        <rect x="46" y="62" width="50" height="4" rx="2" fill="#fff" opacity=".85" />
        <g stroke="var(--c-aqua-100)" strokeWidth="2.500" strokeLinecap="round"><path d="M46 31h50M46 26h50" /><path d="M54 26v5M64 26v5M74 26v5M84 26v5M94 26v5" strokeWidth="1.800" /><path d="M48 31v7M94 31v7" strokeWidth="1.800" /></g>
        <rect x="18" y="38" width="9" height="4" rx="2" fill="#ffd45e" className="rtruck__beacon" />
        <rect x="100" y="52" width="9" height="8" rx="2" fill="#7c8a96" />
        <path d="M109 56h4" stroke="#7c8a96" strokeWidth="3" strokeLinecap="round" />
        <g fill="#26323c"><circle cx="26" cy="76" r="9" /><circle cx="82" cy="76" r="9" /></g>
        <g fill="#cbd5dc"><circle cx="26" cy="76" r="3.800" /><circle cx="82" cy="76" r="3.800" /></g>
      </g>
      <path className="rtruck__stream" d="M113 56c12 0 18 4 20 14" fill="none" stroke="var(--c-aqua-300)" strokeWidth="3.500" strokeLinecap="round" />
      <path d="M118 62h34l-4 22q-.6 3-3.600 3h-18.800q-3 0-3.600-3z" fill="var(--c-aqua-050)" stroke="var(--c-teal-500)" strokeWidth="2.500" strokeLinejoin="round" />
      <g clipPath={`url(#${id}b)`}>
        <g className="rtruck__fill">
          <path d="M110 70q5-3 10 0t10 0 10 0 10 0 10 0V96H110z" fill={`url(#${id}w)`} />
        </g>
      </g>
      <ellipse cx="135" cy="62" rx="17" ry="2.500" fill="none" stroke="var(--c-teal-500)" strokeWidth="2" />
    </svg>
  )
}
