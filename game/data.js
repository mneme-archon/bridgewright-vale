// BRIDGEWRIGHT VALE — the atlas is the single source of scale.
// All coordinates are metres in the illustrated valley, not screen pixels.
export const districts = [
  {
    id: 0,
    name: 'Reedwater Flats',
    short: 'REEDWATER',
    color: '#82a779',
    dark: '#526e58',
    map: '#d6dfab',
    good: 'reed bundles',
    description: 'Low meadows, bright water, patient ferrymen.',
  },
  {
    id: 1,
    name: 'Pineward Bluffs',
    short: 'PINEWARD',
    color: '#689581',
    dark: '#355e56',
    map: '#a8c8b2',
    good: 'timber',
    description: 'The sawyers keep the high forest roads.',
  },
  {
    id: 2,
    name: 'Ember Quarry',
    short: 'EMBER QUARRY',
    color: '#ba9879',
    dark: '#81645a',
    map: '#e3b299',
    good: 'stone',
    description: 'Red cliffs and the long reach of the crane.',
  },
  {
    id: 3,
    name: 'Honeybank Terraces',
    short: 'HONEYBANK',
    color: '#a4ad66',
    dark: '#6b794d',
    map: '#e2d49b',
    good: 'apples',
    description: 'Orchards step down toward the afternoon river.',
  },
  {
    id: 4,
    name: 'Morrowmist Marsh',
    short: 'MORROWMIST',
    color: '#86a59a',
    dark: '#506c71',
    map: '#bfd4cc',
    good: 'clay',
    description: 'Bell notes carry farther than roads here.',
  },
  {
    id: 5,
    name: 'Cloudfold Pasture',
    short: 'CLOUDFOLD',
    color: '#a7b78a',
    dark: '#6e816b',
    map: '#d6dfc8',
    good: 'wool',
    description: 'The last grass before the sky.',
  },
];

const placeNames = [
  ['Millford', 'Otterholt', 'Reedhaven', 'Sedgewick'],
  ['Pinecross', 'Needleby', 'Resin End', 'Foxstep'],
  ['Cinderbank', 'Redcut', 'Mason’s Rest', 'Flintmere'],
  ['Appleweir', 'Honeywick', 'Cider Rise', 'Brambleby'],
  ['Morrowbell', 'Fenwatch', 'Claybourne', 'Wisp End'],
  ['Cloudrest', 'Woolden', 'Kitefell', 'High Hearth'],
];

export const settlements = districts.flatMap((district, row) =>
  placeNames[row].map((name, col) => ({
    id: row * 4 + col,
    name,
    district: row,
    col,
    x: col * 112,
    z: row * 118,
    population: 38 + ((row * 37 + col * 23) % 135),
    good: district.good,
    board: `${name} exchange`,
    elevation: 8 + row * 1.5,
  })),
);

const connections = [];
for (let row = 0; row < districts.length; row++) {
  for (let col = 0; col < 3; col++) {
    connections.push([row * 4 + col, row * 4 + col + 1]);
  }
}
for (let row = 0; row < districts.length - 1; row++) {
  for (let col = 0; col < 4; col++) {
    if (col < 3 || row % 2 === 0) {
      connections.push([row * 4 + col, (row + 1) * 4 + col]);
    }
  }
}

export const spans = connections.map(([a, b], id) => {
  const start = settlements[a];
  const end = settlements[b];
  const length = Math.hypot(start.x - end.x, start.z - end.z);
  return {
    id,
    a,
    b,
    name: `${start.name} — ${end.name}`,
    length,
    km: length / 36,
    depth: 22 + (id * 7) % 29,
    timber: 6 + id % 3,
    stone: 8 + id % 4,
    braces: 2,
    seconds: 40 + (id % 4) * 5,
    timberToll: 1,
    stoneToll: 3,
  };
});

export const commissions = settlements.flatMap((place) => [
  {
    id: place.id * 2,
    origin: place.id,
    destination: (place.id + 1) % settlements.length,
    title: `Haul ${place.good}`,
    cargo: place.good,
    quantity: 8,
    weight: 8,
    speed: 0.7,
    pay: 26 + place.district * 4,
    reward: place.id % 2 ? 'timber' : 'stone',
    rewardAmount: 5,
    reputation: 2,
  },
  {
    id: place.id * 2 + 1,
    origin: place.id,
    destination: (place.id + 4) % settlements.length,
    title: 'Carry sealed letters',
    cargo: 'letters',
    quantity: 1,
    weight: 1,
    speed: 1,
    pay: 9 + place.district * 3,
    reward: 'timber',
    rewardAmount: 2,
    reputation: 1,
  },
]);

export const landmarks = [
  {
    id: 0,
    name: 'The Threadlight',
    type: 'beacon',
    x: 105,
    z: -27,
    district: 0,
    height: 39,
    bonus: 'Survey: +8 timber',
    resource: 'timber',
    amount: 8,
    high: true,
  },
  {
    id: 1,
    name: 'Sailroot Mill',
    type: 'mill',
    x: 232,
    z: 92,
    district: 1,
    height: 25,
    bonus: 'Mill gift: +8 timber',
    resource: 'timber',
    amount: 8,
    high: true,
  },
  {
    id: 2,
    name: 'The Broken Measure',
    type: 'aqueduct',
    x: -25,
    z: 216,
    district: 2,
    height: 23,
    bonus: 'Salvage: +10 stone',
    resource: 'stone',
    amount: 10,
    high: false,
  },
  {
    id: 3,
    name: 'Nine Quiet Sisters',
    type: 'stones',
    x: 350,
    z: 330,
    district: 3,
    height: 14,
    bonus: 'Old cache: +12 coins',
    resource: 'coins',
    amount: 12,
    high: false,
  },
  {
    id: 4,
    name: 'Grandfather Needle',
    type: 'pine',
    x: -24,
    z: 135,
    district: 1,
    height: 43,
    bonus: 'Foresters: +12 timber',
    resource: 'timber',
    amount: 12,
    high: true,
  },
  {
    id: 5,
    name: 'Redreach Crane',
    type: 'crane',
    x: 247,
    z: 249,
    district: 2,
    height: 30,
    bonus: 'Quarry gift: +12 stone',
    resource: 'stone',
    amount: 12,
    high: true,
  },
  {
    id: 6,
    name: 'Morrow Bell',
    type: 'bell',
    x: 96,
    z: 452,
    district: 4,
    height: 33,
    bonus: 'Bellkeepers: +15 coins',
    resource: 'coins',
    amount: 15,
    high: true,
  },
  {
    id: 7,
    name: 'Last Lantern Jetty',
    type: 'jetty',
    x: 291,
    z: 486,
    district: 4,
    height: 5,
    bonus: 'Ferry stores: +9 stone',
    resource: 'stone',
    amount: 9,
    high: false,
  },
  {
    id: 8,
    name: 'Swallow’s Leap',
    type: 'perch',
    x: 225,
    z: 610,
    district: 5,
    height: 32,
    bonus: 'Sky cache: +10 timber',
    resource: 'timber',
    amount: 10,
    high: true,
  },
];

export const travelModes = [
  { id: 'foot', name: 'On foot', speed: 16, capacity: 12, hint: 'Climb / carry / explore' },
  { id: 'cart', name: 'Handcart', speed: 25, capacity: 36, hint: 'Fast roads · triple load' },
  { id: 'boat', name: 'River boat', speed: 13, capacity: 48, hint: 'River only · carries stone' },
  { id: 'glider', name: 'Glider', speed: 38, capacity: 0, hint: 'High launch · one-way descent' },
];

const featDefinitions = [
  ['First thread', 'built', 1],
  ['A practiced hand', 'built', 3],
  ['Five crossings', 'built', 5],
  ['Ten strong', 'built', 10],
  ['Half the valley', 'built', 18],
  ['Master bridgewright', 'built', spans.length],
  ['First delivery', 'delivered', 1],
  ['Trusted carrier', 'delivered', 5],
  ['Postmaster', 'delivered', 10],
  ['Stoneworker', 'stoneBuilt', 1],
  ['Mason of the vale', 'stoneBuilt', 6],
  ['A little income', 'totalTolls', 10],
  ['The roads pay', 'totalTolls', 100],
  ['River merchant', 'boatDistance', 100],
  ['Cartographer', 'visited', settlements.length],
  ['Long walker', 'distance', 1000],
  ['Cart trail', 'cartDistance', 500],
  ['Sky thread', 'gliderDistance', 100],
  ['First wonder', 'landmarks', 1],
  ['Keeper of wonders', 'landmarks', landmarks.length],
  ['A second sunrise', 'day', 2],
  ['Three dawns', 'day', 3],
  ['One district', 'districts', 1],
  ['One place', 'connected', settlements.length],
];
export const feats = featDefinitions.map(([name, counter, target], id) => ({
  id,
  name,
  counter,
  target,
}));

export const scale = {
  districts: districts.length,
  perDistrict: settlements.filter((place) => place.district === 0).length,
  places: settlements.length,
  spans: spans.length,
  commissions: commissions.length,
  landmarks: landmarks.length,
  modes: travelModes.length,
  feats: feats.length,
};

export const scaleLine = `${scale.districts} DISTRICTS × ${scale.perDistrict} SETTLEMENTS = ${scale.places} PLACES · ${scale.spans} BRIDGE SPANS · ${scale.commissions} COMMISSIONS · ${scale.landmarks} LANDMARKS · ${scale.modes} WAYS TO TRAVEL`;
export const title = `BRIDGEWRIGHT VALE: every bridge you build stays, and the valley shrinks around your routes - ${scale.districts} districts x ${scale.perDistrict} settlements = ${scale.places} places, ${scale.spans} bridge spans, ${scale.commissions} commissions, ${scale.landmarks} landmarks, ${scale.modes} ways to travel`;
