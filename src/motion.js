// Local distances in metres. The two display modes are mutually exclusive.
export const CONTACT = .198;
export const RETRACTED = .117;
export const END = .556;
export const BASE = .087;
const SHOE = .010;
const clamp = x => Math.max(0, Math.min(1, x));
const ease = (t, a, b) => {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};

export function dwell(beat) {
  if (!Number.isInteger(beat)) throw new TypeError('Expected a whole index');
  return 45 * beat;
}

// This is a normalized teaching timeline, independent of machine timings.
export function pose(time, reject = false) {
  const t = clamp(time);
  const index = ease(t, .10, .24) + ease(t, .28, .42)
    + (reject ? 0 : ease(t, .54, .67) + ease(t, .70, .83));
  const turn = index * dwell(1);
  const front = CONTACT + (RETRACTED - CONTACT) * ease(t, 0, .09)
    + (reject ? 0 : (END - RETRACTED) * ease(t, .85, 1));
  const travel = reject ? .370 * ease(t, .54, 1)
    : (t > .83 ? Math.max(0, front - CONTACT) : 0);
  // A port is aligned only at a whole index, never while turning towards it.
  const station = Number.isInteger(index) ? index + 1 : null;
  const number = String(Math.ceil(index) + 1).padStart(2, '0');
  let label;
  if (station === null) label = '转至 ' + number;
  else if (station === 1) label = '01 接包';
  else if (station === 3) label = reject && travel > 0 ? '03 剔除' : '03 分流';
  else if (station === 5) label = travel > 0 ? '05 推出' : '05 待推';
  else label = number + ' 停歇';
  return {turn, front, travel, station, label};
}

export function transform({role, side, angle}, k, state = null) {
  const r = (degrees, d) => {
    const a = degrees * Math.PI / 180;
    return [d * Math.cos(a), d * Math.sin(a), 0];
  };
  const axial = z => [0, 0, z * k];
  const turn = (state?.turn ?? 0) * Math.PI / 180;
  const front = state?.front ?? CONTACT;
  const rotor = (xyz, spin = turn) => ({xyz, spin, stretch: 1});
  if (state && k !== 0) throw new RangeError('Close the turret before indexing');
  switch (role) {
    case 'shaft': case 'end': return rotor(axial(.196));
    case 'hub': case 'collar': return rotor(axial(-.106));
    case 'plate': case 'studs': case 'trim': return rotor(axial(side * .355));
    case 'divider': return rotor(axial(0));
    case 'pocket': case 'caps': return rotor(r(angle, .103 * k));
    case 'sample': return rotor(r(180 + (state?.turn ?? 0), .284 * k + (state?.travel ?? 0)));
    case 'chute': case 'mouth': return rotor([0, -.166 * k, 0], 0);
    case 'bracket': return rotor([0, -.166 * k, -.108 * k], 0);
    case 'shoe': return rotor([front - CONTACT + .484 * k, 0, 0], 0);
    case 'stem': {
      const stretch = (front - SHOE - BASE) / (CONTACT - SHOE - BASE);
      return {xyz: [BASE * (1 - stretch) + .484 * k, 0, 0], spin: 0, stretch};
    }
    default: throw new Error('Unknown role ' + role);
  }
}
