// Body outlines drawn in one scale. Each truck keeps its own wheelbase and load.
const bodies = {
  // Half cab, cage over the bed, scoop and cut arches.
  bigbronco: [
    29,
    95,
    'M7 29V21Q9 17 18 16L45 14L53 4H70L77 15H121V29H109Q107 24 95 24T81 29H43Q41 24 29 24T15 29Z',
    'M49 14L55 6H68L73 14Z',
    'M45 14L53 2H106L117 15 M80 2V15 M83 3L102 15 M24 15V11H34L37 14 M54 0H66 M84 0H103 M2 26H8 M121 26H126 M44 32H80',
  ],
  rangie: [
    33,
    94,
    'M10 34V21L43 18L52 6H113L117 19V34Z',
    'M46 18L54 9H74V18Z M77 9H110L113 18H77Z',
    'M9 32L8 17H14L17 21 M43 19V33 M75 8V33 M55 4H111 M61 2H83 M91 2H107 M116 31H120',
  ],
  bronco: [
    35,
    88,
    'M20 30V20.5Q20 18 24 17.7L52 17L58 5.4H57L58 3.6Q80 2.6 104 3.8V5.4L106 18L107 19V33H72L67 34H46L20 30Z',
    'M54.5 16.5L60 7H73V16.5Z M77 16.5V7H100.5L102 16.5Z',
    'M61.5 17V7 M16.5 27V32 M109.5 30V35 M91 17A9 9 0 0 1 104 17',
  ],
  sooty80: [
    27,
    93,
    'M7 32V25L12 19Q14 17 44 16L55 6Q59 4 68 4H105Q110 4 112 9L118 20V33H8Z',
    'M48 17L57 7H67V17Z M70 7H86V17H70Z M89 7H108L113 17H89Z',
    'M53 2H109M50 4L39 15L28 18 M8 25L10 14H17L21 22 M45 18V34M68 6V34 M87 6V28 M118 28H123V24M120 13H126V30H120Z',
  ],
  willys: [
    40,
    92,
    'M21 36V32H31V20H60V26Q60 28 64 28H73L80 21H106V35Z',
    'M61 18L65 6H66L63 18Z',
    'M64 23L69 18M73 28V18M106 15H111V31H106Z M31 24H51L56 34 M77 19H106',
  ],
  jeep: [
    39,
    93,
    'M19 34V31H24V20L49 17L55 5H102L106 19V34Z',
    'M52 18L57 8H75V18Z M78 8H100L102 18H78Z',
    'M49 19V30H75V7 M107 16H113V31H107Z M24 23H30 M101 25H108 M28 27H50',
  ],
  gq: [
    30,
    98,
    'M12 34V22L16 20L44 17L51 6Q84 3 113 6L119 21V34Z',
    'M47 18L54 8H68V18Z M71 8H86V18H71Z M89 8H112L114 18H89Z',
    'M46 19V32 M69 7V34 M87 7V25 M120 15H126V31H120Z M13 23H19 M119 33H123',
  ],
  shortie: [
    35,
    91,
    'M25 33V22Q25 20 28 19.5L54 17L58 6.5Q59 4 62 4H107Q111 4 111 8V33Z',
    'M60 16.5L63 7.5H76V16.5Z M79.5 16.5V7.5H96V16.5Z M98 7.5H103V16.5H98Z',
    'M16 31H26 M20 24H26 M57 1.2H106 M62 1V4 M82 1V4 M101 1V4 M114 13H118V28H114Z',
  ],
  perentie: [
    31,
    99,
    'M10 37 11 20 40 19 46 7 112 7 116 12 116 37Z',
    'M43 19 48 10H60V19Z M65 11H83V19H65Z M87 11H110V19H87Z',
    'M45 6H113 M64 7V34 M11 20H8V34 M18 18V16H36V18 M117 19H121V34H117Z',
  ],
  triton: [
    30,
    100,
    'M6 35 8 24 15 21 37 18 49 8 68 8 69 27 73 27 73 5 115 5 121 14 121 35Z',
    'M41 19 51 10H64V19Z M78 11H112V23H78Z',
    'M74 29H120M67 9V34M44 21V33M108 4V1M9 24 6 10',
  ],
  rodeo: [
    31,
    98,
    'M6 35 8 24 14 21 36 19 47 9 75 9 78 24 81 9 112 9 119 20 120 36Z',
    'M40 19 49 11H63V19Z M65 11H73V19H65Z M84 12H111L116 21H84Z',
    'M80 9V34M81 23H118 M65 20V34 M88 12V20M94 12V20M100 12V20M106 12V20M112 14V20',
  ],
  ranger: [
    29,
    99,
    'M5 35 6 21 11 18 32 16 46 6 83 6 89 17 121 18 123 36H5Z',
    'M36 17 48 9H62V17Z M65 9H81L85 17H65Z',
    'M63 19V34M88 17V34 M90 17V14L107 17 M44 4H83 M5 25H12 M36 21V34',
  ],
};
// Strips and shut lines, cut out of the body.
const lines = {
  rangie: 'M10 31H117 M14 23H117 M45 19V33 M75 19V33',
  bronco: 'M20 21.5H107 M51.5 18V31.5H74.5V18',
  shortie: 'M57 18V32H77.5V4 M77.5 21.5H111 M28 23H57',
  bigbronco: 'M20 20H121M78 16V28M46 16V28',
};
export function profile(id, style = 'open') {
  let [front, rear, body, glass, trim] = bodies[id];
  if (id === 'willys') {
    if (style === 'down') glass = '';
    trim += style === 'down' ? ' M35 18H56' : ' M61 21L66 5';
    if (style === 'canvas') trim += ' M66 5L86 2H106V19 M86 2L98 19L106 2';
  }
  return `<svg viewBox="0 0 128 52" aria-hidden="true">
  <g fill="currentColor"><path d="${body}"/><path d="M14 34H106V37H14Z"/></g>
  <path fill="var(--metal)" d="${glass}"/>
  <path fill="none" stroke="currentColor" stroke-width="1.8" d="${trim}"/>
  <path fill="none" stroke="var(--metal)" stroke-width="1.25" d="${lines[id] ?? 'M13 31H117M40 21H85M58 22V34M86 21V33'}"/>
  ${[front, rear].map((x) => `<g transform="translate(${x},38)"><circle r="13" fill="var(--metal)"/><circle r="10.7" fill="currentColor"/><circle r="6.5" fill="var(--metal)"/><circle r="3" fill="currentColor"/></g>`).join('')}
  </svg>`;
}
