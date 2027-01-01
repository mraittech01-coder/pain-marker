export const TYPES = ['Sharp', 'Dull', 'Burning', 'Tingling', 'Stiff', 'Throbbing', 'Cramping', 'Numb'];
export const level = (n) => (n <= 3 ? 'Mild' : n <= 6 ? 'Moderate' : n <= 9 ? 'Severe' : 'Worst possible');

export function partName(body, who, face) {
  const name = body.names[body.region[face]];
  const grown = who.age === 'adult' || who.age === 'elderly';
  return who.sex === 'female' && grown ? name.replace(/ chest$/, (m, i) => (name.includes('upper') ? m : ' breast')) : name;
}
export const sideOf = (name) => name.match(/^(Left|Right)\b/)?.[0] ?? 'Center';

export const heightText = (cm, unit) => {
  const inches = Math.round(cm / 2.54);
  return unit === 'cm' ? `${cm} cm` : `${Math.floor(inches / 12)} ft ${inches % 12} in`;
};
export const weightText = (kg, unit) => (unit === 'kg' ? `${Math.round(kg)} kg` : `${Math.round(kg * 2.20462)} lbs`);
