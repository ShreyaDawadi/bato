/** Rounded, because positions of stops are not exact: "360 m", "1.4 km". */
export const distanceText = (meters: number) =>
  meters < 995 ? `${Math.max(10, Math.round(meters / 10) * 10)} m` : `${(meters / 1000).toFixed(1)} km`;
