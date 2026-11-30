// SVG-grafik för julpyntet (barrgirlang, julstjärnor, gran). Genereras som
// SVG-text med ett fast slumpfrö så att bilden ser likadan ut varje gång.
// Innehållet kommer bara härifrån (ingen användarinmatning).

import type { HolidayLevel } from "@/lib/holiday";

const GREENS = ["#1c4527", "#24552e", "#2f6b3a", "#3a7d45", "#4b9255"];
const BULBS = ["#c0392b", "#e0a526", "#2e6f73", "#d96c3c", "#3b7dd8", "#b8b8c4"];

function seeded(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  return { next, pick: <T>(items: T[]) => items[Math.floor(next() * items.length)] };
}

const f = (value: number) => value.toFixed(1);

// Punkter längs kanten på en rundad rektangel.
function perimeter(width: number, height: number, radius: number, step: number) {
  const points: Array<[number, number]> = [];
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const count = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < count; i += 1) points.push([x0 + ((x1 - x0) * i) / count, y0 + ((y1 - y0) * i) / count]);
  };
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    const count = Math.max(1, Math.round((Math.abs(a1 - a0) * radius) / step));
    for (let i = 0; i < count; i += 1) {
      const angle = a0 + ((a1 - a0) * i) / count;
      points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
    }
  };
  line(radius, 0, width - radius, 0);
  arc(width - radius, radius, -Math.PI / 2, 0);
  line(width, radius, width, height - radius);
  arc(width - radius, height - radius, 0, Math.PI / 2);
  line(width - radius, height, radius, height);
  arc(radius, height - radius, Math.PI / 2, Math.PI);
  line(0, height - radius, 0, radius);
  arc(radius, radius, Math.PI, Math.PI * 1.5);
  return points;
}

// Julstjärna (blomman): gröna blad, röda högblad och gula blommor i mitten.
export function poinsettia(x: number, y: number, size: number, rotation: number) {
  const petal = (scale: number) =>
    `M0 0 Q${f(size * scale * 0.34)} ${f(-size * scale * 0.42)} 0 ${f(-size * scale)} Q${f(-size * scale * 0.34)} ${f(-size * scale * 0.42)} 0 0Z`;
  let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${rotation})">`;
  for (let i = 0; i < 3; i += 1) out += `<path transform="rotate(${i * 120 + 30})" d="${petal(1.15)}" fill="#2a5f34"/>`;
  for (let i = 0; i < 6; i += 1) {
    out += `<path transform="rotate(${i * 60})" d="${petal(1)}" fill="#c0262d"/>`;
    out += `<path transform="rotate(${i * 60})" d="M0 ${f(-size * 0.15)} L0 ${f(-size * 0.85)}" stroke="#8e1a20" stroke-width="0.8"/>`;
  }
  for (let i = 0; i < 5; i += 1) out += `<path transform="rotate(${i * 72 + 36})" d="${petal(0.62)}" fill="#a51e25"/>`;
  for (let i = 0; i < 5; i += 1) {
    const angle = (i * 72 * Math.PI) / 180;
    out += `<circle cx="${f(Math.cos(angle) * size * 0.13)}" cy="${f(Math.sin(angle) * size * 0.13)}" r="${f(size * 0.08)}" fill="#f2c230"/>`;
  }
  return `${out}<circle r="${f(size * 0.07)}" fill="#4b7a2c"/></g>`;
}

function pineCone(x: number, y: number, rotation: number) {
  let out = `<g transform="translate(${f(x)} ${f(y)}) rotate(${rotation})"><ellipse rx="5" ry="8" fill="#6b4226"/>`;
  for (let i = -2; i <= 2; i += 1) out += `<path d="M-4.5 ${i * 3} Q0 ${i * 3 + 2.5} 4.5 ${i * 3}" fill="none" stroke="#4a2c18" stroke-width="1"/>`;
  return `${out}</g>`;
}

function bulb(x: number, y: number, color: string, twinkle: boolean, delay: number) {
  return `<g class="${twinkle ? "holiday-twinkle" : ""}" style="animation-delay:${delay}s"><rect x="${f(x - 2)}" y="${f(y - 8)}" width="4" height="3.5" fill="#6b6b6b"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="4" ry="5.5" fill="${color}"/><ellipse cx="${f(x - 1.3)}" cy="${f(y - 1.8)}" rx="1" ry="1.6" fill="#fff" opacity=".55"/></g>`;
}

// Barrgirlang runt en rundad rektangel (koordinater i rektangelns system,
// ritas utanför kanten med `pad` marginal).
export function garlandSvg(width: number, height: number, radius: number, level: HolidayLevel) {
  const random = seeded(42);
  const points = perimeter(width, height, radius, 2.4);
  const at = (fraction: number) => points[Math.floor(fraction * points.length) % points.length];
  let out = `<rect x="0" y="0" width="${f(width)}" height="${f(height)}" rx="${radius}" fill="none" stroke="#1c4527" stroke-width="12"/>`;

  for (const [x, y] of points) {
    for (let k = 0; k < 4; k += 1) {
      const x0 = x + (random.next() - 0.5) * 10;
      const y0 = y + (random.next() - 0.5) * 10;
      const angle = random.next() * Math.PI * 2;
      const length = 5 + random.next() * 6;
      out += `<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x0 + Math.cos(angle) * length)}" y2="${f(y0 + Math.sin(angle) * length)}" stroke="${random.pick(GREENS)}" stroke-width="1.3" stroke-linecap="round"/>`;
    }
  }

  // Kulor och ljus följer kantens längd så att tätheten blir densamma på alla skärmar.
  const length = points.length * 2.4;
  if (level >= 2) {
    const count = Math.round(length / (level >= 3 ? 70 : 120));
    for (let i = 0; i < count; i += 1) {
      const [x, y] = at((i + 0.5) / count);
      out += bulb(x + (random.next() - 0.5) * 6, y + 5, BULBS[i % BULBS.length], level >= 3, (i % 4) * 0.45);
    }
  }
  if (level >= 4) {
    const count = Math.round(length / 45);
    for (let i = 0; i < count; i += 1) {
      const [x, y] = at(i / count);
      out += `<circle class="holiday-twinkle" style="animation-delay:${(i % 5) * 0.35}s" cx="${f(x + (random.next() - 0.5) * 8)}" cy="${f(y + (random.next() - 0.5) * 8)}" r="1.6" fill="#ffe7a3"/>`;
    }
  }

  const flowers: Record<HolidayLevel, number[]> = {
    1: [],
    2: [0.0625, 0.3125, 0.5625, 0.8125],
    3: [0.0625, 0.19, 0.3125, 0.44, 0.5625, 0.69, 0.8125, 0.94],
    4: [0.0625, 0.15, 0.23, 0.3125, 0.4, 0.48, 0.5625, 0.65, 0.73, 0.8125, 0.9, 0.98]
  };
  const cones = level === 1 ? [0.0625, 0.3125, 0.5625, 0.8125, 0.19, 0.69] : level >= 3 ? [0.105, 0.355, 0.605, 0.855] : [0.19, 0.69];
  cones.forEach((fraction, i) => {
    const [x, y] = at(fraction);
    out += pineCone(x, y, i * 47);
  });
  if (level >= 3) {
    [0.125, 0.375, 0.625, 0.875].forEach((fraction) => {
      const [x, y] = at(fraction);
      out += `<circle cx="${f(x - 4)}" cy="${f(y + 3)}" r="2.6" fill="#b3121b"/><circle cx="${f(x)}" cy="${f(y + 6)}" r="2.6" fill="#c81d25"/><circle cx="${f(x + 3)}" cy="${f(y + 2)}" r="2.6" fill="#a50f17"/>`;
    });
  }
  flowers[level].forEach((fraction, i) => {
    const [x, y] = at(fraction);
    out += poinsettia(x, y, level >= 4 ? 13 : 11, i * 23);
  });
  if (level >= 4) {
    [radius * 0.3, width - radius * 0.3].forEach((x) => {
      out += `<g transform="translate(${f(x)} ${f(radius * 0.3)})"><path d="M0 0 C-18 -14 -22 4 0 0 C18 -14 22 4 0 0" fill="#c0262d"/><path d="M0 0 L-8 18 M0 0 L8 18" stroke="#c0262d" stroke-width="4"/><circle r="4" fill="#8e1a20"/></g>`;
    });
  }
  return out;
}

// Julgran i lager (viewBox 0 0 160 220), mer pyntad för varje nivå.
export function treeSvg(level: HolidayLevel) {
  const random = seeded(7);
  let out = `<rect x="72" y="186" width="16" height="22" fill="#5c3820"/><path d="M75 190 v15 M84 189 v17" stroke="#3e2414" stroke-width="1.2"/>`;
  const tiers: Array<[number, number, number]> = [
    [16, 40, 22],
    [36, 70, 34],
    [58, 100, 46],
    [82, 130, 58],
    [108, 160, 70],
    [134, 192, 80]
  ];

  tiers.forEach(([top, bottom, half], tier) => {
    const tips = 4 + tier;
    let path = `M80 ${top}`;
    for (let i = 0; i <= tips; i += 1) {
      const t = i / tips;
      const x = 80 - half * t;
      const y = top + (bottom - top) * t;
      path += ` L${f(x + 3)} ${f(y - 4)} L${f(x)} ${f(y + 3)}`;
    }
    for (let i = 0; i <= tips * 2; i += 1) {
      const x = 80 - half + (half * 2 * i) / (tips * 2);
      path += ` L${f(x)} ${f(bottom + (i % 2 ? 5 : -1))}`;
    }
    for (let i = tips; i >= 0; i -= 1) {
      const t = i / tips;
      const x = 80 + half * t;
      const y = top + (bottom - top) * t;
      path += ` L${f(x)} ${f(y + 3)} L${f(x - 3)} ${f(y - 4)}`;
    }
    out += `<path d="${path}Z" fill="#24552e"/><path d="M80 ${top} L${80 + half} ${bottom + 2} L80 ${bottom + 2}Z" fill="#1c4527" opacity=".55"/>`;

    for (let k = 0; k < 55 + tier * 12; k += 1) {
      const t = Math.sqrt(random.next());
      const y = top + 6 + (bottom - top - 6) * t;
      const x = 80 + (random.next() * 2 - 1) * half * t * 0.95;
      const angle = Math.PI / 2 + (x < 80 ? 0.6 : -0.6) + (random.next() - 0.5) * 0.8;
      const length = 3 + random.next() * 4;
      out += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x + Math.cos(angle) * length)}" y2="${f(y + Math.sin(angle) * length)}" stroke="${random.pick(GREENS)}" stroke-width="1.1" stroke-linecap="round"/>`;
    }

    if (level >= 4) {
      for (let i = 0; i <= tips * 2; i += 2) {
        out += `<ellipse cx="${f(80 - half + (half * 2 * i) / (tips * 2))}" cy="${bottom + 3}" rx="3.2" ry="1.6" fill="#ffffff" opacity=".9"/>`;
      }
    }
  });

  // Ljusslingor (och guldglitter från nivå 3) som hänger i bågar över granen.
  const strings: Array<[number, number, number, number]> = [
    [44, 52, 16, 22],
    [74, 82, 26, 34],
    [102, 110, 36, 44],
    [128, 138, 48, 56],
    [156, 166, 58, 66],
    [180, 186, 66, 72]
  ];
  strings.slice(0, [0, 3, 4, 6, 6][level]).forEach(([y0, y1, half0, half1], index) => {
    if (level >= 3) {
      out += `<path d="M${80 - half0} ${y0} Q80 ${(y0 + y1) / 2 + 16} ${80 + half1} ${y1}" fill="none" stroke="#e0a526" stroke-width="1.6" stroke-dasharray="3 2"/>`;
    }
    const count = 7 + index;
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const x = 80 - half0 + (half0 + half1) * t;
      const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 8;
      out += `<circle class="${level >= 3 ? "holiday-twinkle" : ""}" style="animation-delay:${(i % 4) * 0.4}s" cx="${f(x)}" cy="${f(y)}" r="2.2" fill="#ffd970"/>`;
    }
  });

  if (level >= 2) {
    const balls: Array<[number, number]> = [
      [66, 60], [92, 66], [56, 92], [100, 96], [78, 108], [46, 124], [112, 128], [70, 140],
      [94, 150], [38, 164], [120, 166], [60, 176], [100, 180], [82, 170], [52, 148], [108, 112]
    ];
    balls.slice(0, [0, 0, 6, 11, 16][level]).forEach(([x, y], i) => {
      const r = i % 3 ? 4.6 : 5.6;
      out += `<rect x="${f(x - 1.6)}" y="${f(y - r - 2.6)}" width="3.2" height="2.6" fill="#c9a24a"/><circle cx="${x}" cy="${y}" r="${r}" fill="${BULBS[i % 5]}"/><path d="M${f(x - r)} ${y} Q${x} ${y + 2} ${f(x + r)} ${y}" stroke="#ffffff" stroke-opacity=".35" fill="none"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.28)}" fill="#fff" opacity=".6"/>`;
    });
  }

  if (level >= 3) {
    // Polkagrisar
    [[74, 122], [96, 84]].forEach(([x, y]) => {
      out += `<g transform="translate(${x} ${y})"><path d="M-3 8 V-4 a3 3 0 0 1 6 0" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M-3 8 V-4 a3 3 0 0 1 6 0" fill="none" stroke="#c0262d" stroke-width="2.4" stroke-dasharray="2 2"/></g>`;
    });
  }

  if (level >= 4) {
    out += poinsettia(62, 118, 7, 10) + poinsettia(104, 146, 7, 40);
    out += `<g transform="translate(80 14)">`;
    for (let i = 0; i < 8; i += 1) out += `<line transform="rotate(${i * 45})" x1="0" y1="-11" x2="0" y2="-17" stroke="#e0a526" stroke-width="1.2" opacity=".6"/>`;
    out += `<polygon points="0,-12 3.2,-4 12,-4 5,1.5 7.5,10 0,5 -7.5,10 -5,1.5 -12,-4 -3.2,-4" fill="#e0a526"/><polygon points="0,-7 1.8,-2.4 6.6,-2.4 2.8,0.8 4.2,5.6 0,2.8 -4.2,5.6 -2.8,0.8 -6.6,-2.4 -1.8,-2.4" fill="#f6d36b"/></g>`;
    const gift = (x: number, y: number, w: number, h: number, color: string, ribbon: string) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${color}"/><rect x="${x}" y="${y}" width="${w}" height="${f(h * 0.22)}" fill="#000" opacity=".12"/><rect x="${x + w / 2 - 2}" y="${y}" width="4" height="${h}" fill="${ribbon}"/><path d="M${x + w / 2} ${y} c-7 -7 -10 1 0 0 c7 -7 10 1 0 0" fill="${ribbon}"/>`;
    out += gift(30, 192, 28, 22, "#c0262d", "#e0a526") + gift(100, 196, 26, 18, "#2e6f73", "#f4efe6") + gift(58, 200, 18, 14, "#e0a526", "#c0262d");
  }

  return out;
}
