// No override means the track owns the light, air, sound and tyre grip.
// Rain adds water to the existing surface. A bog stays a bog on a clear day.
export const forecasts = [
  { id: 'clear', name: 'Clear', detail: 'Blue sky and long views', rain: 0 },
  { id: 'overcast', name: 'Overcast', detail: 'Soft light and fewer shadows', rain: 0 },
  { id: 'fog', name: 'Fog', detail: 'Low cloud across the track', rain: 0 },
  { id: 'rain', name: 'Rain', detail: 'Slippery rocks and clay', rain: 0.55 },
  { id: 'storm', name: 'Thunderstorm', detail: 'Heavy rain, lightning and less grip', rain: 1 },
];

export const forecast = (params) => forecasts.find((f) => f.id === params.get('weather'));

export function trackWeather(route) {
  const detail = {
    cape: 'Dry season · Clear creeks',
    moab: 'Sun on the slickrock',
    smoko: 'Sunrise above the cloud',
    cruiser: 'Clear winter morning',
    flinders: 'Late sun on the ranges',
    kimberley: 'Early sun on the red cliffs',
    salt: 'Clear sky over white salt',
    buckleys: 'Low sun across the hill',
    wire: 'Late sun over the ridge',
    glass: 'Warm afternoon light',
    coffs: 'Sunset over the spur',
    fraser: 'Morning sun and forest mist',
    tas: 'Wind, rain and thunder',
  }[route];
  return { id: 'default', name: 'Track default', detail };
}

// Fill a fraction of the remaining dry ground. The tyre model then applies
// each wheel's own wet-grip loss (clay 55%, rock 40%, sand 0% at saturation).
export function wetness(local, rain) {
  return local + (1 - local) * 0.94 * rain;
}
