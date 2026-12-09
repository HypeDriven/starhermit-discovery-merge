// The collection workshops each exhibit six families. Each family has six
// different objects with its own palette and authored icon progression.
/** @type {{ theme: string, families: [string, string, string, string[]][] }[]} */
export const CATALOG_WINGS = [
  { theme: 'atelier', families: [
    ['ceramics', 'Ceramics', '#bc6749', ['🟤', '🧱', '🥛', '🫖', '🏺', '🗿']],
    ['weaving', 'Weaving', '#8d558b', ['🎀', '🪢', '🧶', '🟣', '🧺', '🎁']],
    ['metalwork', 'Metalwork', '#bf8757', ['🪨', '🔩', '⚙️', '🔑', '🛎️', '🔔']],
    ['paperwork', 'Paper Craft', '#c3a46a', ['🍂', '📄', '✉️', '📜', '📝', '📚']],
    ['woodwork', 'Woodwork', '#936145', ['🪵', '🌲', '🍂', '🪑', '♟️', '🛶']],
    ['glasswork', 'Glasswork', '#49a48f', ['⏳', '🟢', '🥛', '🔹', '🔮', '💎']],
  ] },
  { theme: 'conservatory', families: [
    ['orchard', 'Orchard', '#ce6249', ['🟤', '🌱', '🍃', '🌸', '🍎', '🍏']],
    ['fungi', 'Fungi', '#b0735c', ['⚪', '💨', '🍂', '🪵', '🍄', '🟠']],
    ['pollinators', 'Pollinators', '#d99842', ['🌱', '🌼', '🐝', '🐛', '🦋', '🌻']],
    ['succulents', 'Succulents', '#678963', ['🟤', '🌱', '🍃', '🌵', '🪴', '🏜️']],
    ['wetland', 'Wetlands', '#509e7f', ['💧', '🌾', '🐌', '🪷', '🐸', '🦆']],
    ['alpine', 'Alpine Garden', '#6c9d87', ['🪨', '🍃', '🌱', '🌷', '🌼', '🏔️']],
  ] },
  { theme: 'observatory', families: [
    ['optics', 'Optics', '#8398d0', ['🔹', '👓', '🔍', '🔦', '🔬', '🔭']],
    ['orbits', 'Orbits', '#7770c9', ['⚪', '🌒', '🌕', '🌍', '☄️', '🌟']],
    ['clouds', 'Clouds', '#7898b6', ['💧', '💨', '☁️', '🌪️', '⛈️', '🌈']],
    ['navigation', 'Navigation', '#af835c', ['📍', '↗️', '🧭', '📏', '🗺️', '🌐']],
    ['magnetism', 'Magnetism', '#996b9d', ['🔘', '📎', '⚙️', '🧲', '⚡', '🌀']],
    ['timekeeping', 'Timekeeping', '#a686b8', ['⚪', '⏰', '⏳', '🕰️', '⏱️', '⌚']],
  ] },
  { theme: 'tidepool', families: [
    ['shorelife', 'Shore Life', '#b47176', ['🫧', '🪨', '🐠', '🛟', '🦀', '🐙']],
    ['sailmaking', 'Sailmaking', '#5897a4', ['🎀', '🪢', '🧶', '⚓', '⛵', '🛳️']],
    ['tide-maps', 'Tide Maps', '#598bb8', ['💧', '🌊', '🌘', '🧭', '🗺️', '🏝️']],
    ['sea-glass', 'Sea Glass', '#58a89f', ['🔹', '🔸', '🫧', '🔷', '🔶', '💎']],
    ['rivercraft', 'River Craft', '#7e9c61', ['🪵', '🪢', '🛟', '🛶', '⚓', '🌉']],
    ['deep-water', 'Deep Water', '#536caa', ['💧', '🫧', '🐟', '🦈', '🐳', '🐙']],
  ] },
  { theme: 'ember', families: [
    ['ink', 'Ink Making', '#996594', ['⚫', '🪨', '🥛', '✏️', '🖌️', '📜']],
    ['song', 'Songcraft', '#c77a71', ['🎵', '🎤', '🎺', '🥁', '🎸', '🎹']],
    ['bookbinding', 'Bookbinding', '#bd7858', ['📄', '🧶', '📑', '📒', '📕', '📚']],
    ['seals', 'Seal Making', '#aa5f63', ['🔸', '🕯️', '🔴', '🪙', '✉️', '📜']],
    ['mosaics', 'Mosaics', '#b88756', ['▪️', '🔶', '🔷', '🔳', '🧩', '🎨']],
    ['illumination', 'Illumination', '#be844d', ['✨', '🕯️', '⭐', '🖌️', '📖', '🌟']],
  ] },
];

export const CATALOG_TIER_KEYS = [
  '{name} sample', '{name} material', '{name} study',
  '{name} workshop piece', '{name} exhibit', '{name} masterwork',
];
export const CATALOG_BOARD_KEYS = ['{name} · First commission', '{name} · Workshop', '{name} · Exhibition'];
export const CATALOG_CHAINS = Object.fromEntries(CATALOG_WINGS.flatMap(({ families }) =>
  families.map(([id, name, color, icons]) => [id, {
    name, color, catalog: true,
    tiers: icons.map((icon, tier) => ({ name: CATALOG_TIER_KEYS[tier].replace('{name}', name), icon })),
  }])));
export const CATALOG_STAGES_PER_WING = CATALOG_WINGS[0].families.length * CATALOG_BOARD_KEYS.length;
export const CATALOG_COUNT = CATALOG_WINGS.length * CATALOG_STAGES_PER_WING;
