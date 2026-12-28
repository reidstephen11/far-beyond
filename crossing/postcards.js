import './postcards.css';

// Percent positions on the 1000 × 937 Natural Earth map. Equal-area conic projection
// centred on 134° E, standard parallels 18° and 36° S. The pins mark settings, not trails.
export const courses = {
  wire: {
    name: 'Wire Ridge',
    region: 'NSW · Inspired by Mt Coramba',
    detail: 'Paperbark Crossing to the hut',
    pin: [97.06, 62.64], // 153.0536 E, 30.2194 S (ridge/references.md)
  },
  glass: {
    name: 'Glasshouse',
    slug: 'glasshouse',
    region: 'QLD · Glass House Mountains',
    detail: 'Two forks · Three finishes',
    pin: [98.05, 52.83], // 152.895 E, 26.934 S (glasshouse/references.md)
  },
  tas: {
    name: 'Tasmania',
    slug: 'tasmania',
    region: 'TAS · West Coast',
    detail: 'Blackwater Track · 1.2 km',
    pin: [75.66, 94.78], // Trial Harbour, 145.1757 E, 41.9295 S
  },
  fraser: {
    name: 'Fraser Island',
    slug: 'fraser',
    region: 'QLD · K’gari',
    detail: 'Lake McKenzie to the beach · 1.2 km',
    pin: [99.06, 48.48], // Lake McKenzie, 153.057 E, 25.4459 S
  },
  coffs: {
    name: 'Coffs Harbour',
    slug: 'coffs',
    region: 'NSW · Sawtooth Spur',
    detail: 'Six climbs · Four full-width rock gardens',
    // Offset offshore with a leader so both Coffs district pins can be tapped.
    pin: [105.5, 65.1],
  },
  cape: {
    name: 'Cape York',
    slug: 'cape',
    region: 'QLD · Cape York Peninsula',
    detail: 'Old Telegraph Track · Six crossings',
    pin: [74.6, 5.6],
  },
  flinders: {
    name: 'Flinders Ranges',
    slug: 'flinders',
    region: 'SA · Quandong Station',
    detail: 'Open country · Ten areas and a race circuit',
    pin: [62.79, 63.09], // near Wilpena, 138.6 E, 31.5 S
  },
  smoko: {
    name: 'Smoko Spur',
    slug: 'smoko',
    region: 'VIC · High Country',
    detail: 'River, logs and ledges · Up through the cloud',
    pin: [81.46, 81.78], // near Dargo, 147.3 E, 37.3 S
  },
  cruiser: {
    name: 'Cruiser Park',
    slug: 'cruiser',
    region: 'QLD · Jimna, Sunshine Coast hinterland',
    detail: 'Creek, canyon and Camp Road · Ledges up Telecom Hill',
    pin: [94.3, 50.9], // 152.46 E, 26.66 S, moved a little inland to clear the Glasshouse pin
  },
  kimberley: {
    name: 'The Kimberley',
    slug: 'kimberley',
    // Off the menu and out of Quick play for now. Links, rooms and saved drives still open it.
    hidden: true,
    region: 'WA · Pentecost River',
    detail: 'Clear water · Choose your own way across',
    pin: [39.8, 16.2], // near El Questro, 127.9 E, 15.7 S
  },
  salt: {
    name: 'Lake Reckoning',
    slug: 'salt',
    region: 'SA · Lake Eyre country',
    detail: 'Fast floodwater, then salt that will not hold you',
    pin: [61.75, 53.74], // Kati Thanda–Lake Eyre, 137.4 E, 28.4 S
  },
  buckleys: {
    name: 'Buckley’s Hill',
    slug: 'buckleys',
    region: 'VIC · Near the Grampians',
    detail: 'Hill climb · How high can you get?',
    pin: [70.4, 82.2], // 142.5 E, 37.2 S
  },
  moab: {
    name: 'Moab',
    slug: 'moab',
    region: 'USA · Utah',
    detail: 'Hell’s Gate or The Escalator',
    pin: [16.8, 12.4],
  },
};

/** The tracks a player can pick. */
export const offered = Object.keys(courses).filter((id) => !courses[id].hidden);

export function trackPicker(panel, imageSource, showPhoto, select) {
  const map = panel.querySelector('.track-map');
  map.style.backgroundImage = 'url("./garage/australia.webp")';
  const inset = document.createElement('span');
  inset.className = 'utah-inset';
  inset.textContent = 'UTAH';
  map.append(inset);
  const row = panel.querySelector('.postcard-row');
  const caption = panel.querySelector('.track-caption');
  const confirm = panel.querySelector('#select-track');
  let current;
  const cards = offered.map((id, i) => {
    const course = courses[id];
    const pin = document.createElement('i');
    pin.style.left = course.pin[0] + '%';
    pin.style.top = course.pin[1] + '%';
    pin.dataset.pin = id;
    map.append(pin);

    const button = document.createElement('button');
    button.id = id;
    button.setAttribute('aria-label', course.name + ', ' + course.region);
    button.innerHTML =
      '<img alt=""><span>' + String(i + 1).padStart(2, '0') + '</span><b>' + course.name + '</b>';
    button.onfocus = button.onclick = () => preview(id);
    row.append(button);
    return { id, button, pin };
  });

  function preview(id) {
    if (current === id) return;
    current = id;
    const { name, region, detail } = courses[id];
    for (const card of cards) {
      card.button.setAttribute('aria-pressed', String(card.id === id));
      card.pin.classList.toggle('selected', card.id === id);
    }
    map.setAttribute(
      'aria-label',
      (id === 'moab' ? 'United States. ' : 'Australia. ') + name + ', ' + region,
    );
    caption.querySelector('span').textContent = region;
    caption.querySelector('h3').textContent = name;
    caption.querySelector('p').textContent = detail;
    confirm.setAttribute('aria-label', 'Select ' + name);
    showPhoto(id);
  }
  confirm.onclick = () => select(current);

  // Resolve overlapping hit areas by distance. The large cards below always offer
  // every choice, including both NSW drives.
  map.onclick = (event) => {
    let nearest,
      distance = 24;
    for (const card of cards) {
      const rect = card.pin.getBoundingClientRect();
      const d = Math.hypot(event.clientX - rect.x - rect.width / 2, event.clientY - rect.y - rect.height / 2);
      if (d < distance) {
        nearest = card;
        distance = d;
      }
    }
    if (nearest) {
      preview(nearest.id);
      nearest.button.focus({ preventScroll: true });
    }
  };

  return {
    open(route) {
      current = null;
      for (const card of cards) card.button.querySelector('img').src = imageSource(card.id);
      // A drive on a hidden track has no card. Start from the first one and leave the drive as it is.
      const card = cards.find((c) => c.id === route) ?? cards[0];
      preview(card.id);
      return card.button;
    },
    move(key) {
      const i = cards.findIndex((card) => card.id === current);
      const vertical = key === 'ArrowDown' || key === 'ArrowUp';
      // In portrait the cards sit in rows. Up and down move a whole row.
      const top = cards[0].button.offsetTop;
      const columns = cards.filter((card) => card.button.offsetTop === top).length;
      const step = vertical && columns < cards.length ? columns : 1;
      const delta = key === 'ArrowRight' || key === 'ArrowDown' ? step : -step;
      const next = cards[(i + delta + cards.length) % cards.length];
      preview(next.id);
      next.button.focus({ preventScroll: true });
    },
  };
}
