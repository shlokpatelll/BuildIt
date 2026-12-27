// Match exact supported hardware variants. Do not use a lookalike for a different board.
const definitions = [
  ['arduino-uno', /\barduino[\s_-]*uno\b|\buno[\s_-]*r3\b/i, [74.88,14.8,53.34]],
  ['arduino-nano', /\barduino[\s_-]*nano\b/i, [44.78,18.78,17.78]],
  ['raspberry-pi-4', /\braspberry[\s_-]*pi[\s_-]*4\b/i, [92.86,19.16,58.5]],
  ['raspberry-pi-5', /\braspberry[\s_-]*pi[\s_-]*5\b/i, [88.5,18.97,57.63]],
  ['breadboard', /\b(?:half[\s-]*size|400[\s-]*(?:tie|point)|30[\s-]*row).*breadboard\b|\bbreadboard.*(?:400|30[\s-]*row)\b/i, [84,9.3,55]],
  ['sg90', /\bsg[\s-]*90\b/i, [43.71,30.09,60.31]],
  ['mg996r', /\bmg[\s-]*996r\b/i, [104.39,42.94,46.18]],
  ['tt-motor', /\btt[\s-]*(?:(?:dc|gear|geared)\s+)*motor\b/i, [105.76,22.52,36.6]],
  ['wheel-65mm', /\b65\s*mm.*wheel\b|\bwheel.*65\s*mm\b/i, [65,65,26.68]],
  ['chassis-plate', /\b(?:2wd|200\s*[x×]\s*140).*chassis\b/i, [200,3,140]],
  ['hc-sr04', /\bhc[\s-]*sr[\s-]*04\b/i, [45,26,15.75]],
  ['hc-sr501', /\bhc[\s-]*sr[\s-]*501\b/i, [32,24.5,24]],
  ['pca9685', /\bpca[\s-]*9685\b/i, [78.5,15.08,25.4]],
  ['l298n', /\bl[\s-]*298n\b/i, [43,28.4,43]],
  ['lcd-1602', /\b(?:lcd[\s-]*1602|1602[\s-]*lcd|16\s*[x×]\s*2\s*(?:character\s*)?lcd)\b/i, [82.24,21.28,36]],
  ['relay-module', /\b(?:1[\s-]*channel|single[\s-]*channel).*5\s*v.*relay\b|\bsrd[\s-]*05vdc\b/i, [50,20.3,26]],
  ['buzzer', /\b(?:12\s*mm|5\s*v).*active.*buzzer\b|\bactive.*buzzer.*(?:12\s*mm|5\s*v)\b/i, [12.76,15.23,16.66]],
  ['led-5mm', /\b5\s*mm.*red.*led\b|\bred.*5\s*mm.*led\b/i, [35.47,5.98,5.45]],
  ['resistor', /\b220\s*(?:ohm|Ω).*resistor\b|\bresistor.*220\s*(?:ohm|Ω)\b/i, [62.32,2.3,2.3]],
  ['potentiometer', /\b10\s*k(?:ohm|Ω)?\s*(?:rotary\s*)?potentiometer\b/i, [9.7,23.5,11.8]],
  ['tactile-button', /\b6\s*[x×]\s*6.*(?:tactile|push).*button\b/i, [7.2,8.5,6]],
  ['jumper-mm', /\b(?:male[\s-]*male|male[\s-]*to[\s-]*male|m[\s-]*m).*jumper\b/i, [19.56,56.47,2.54]],
  ['m2.5-standoff', /\bm2\.5.*(?:11\s*mm|11mm).*standoff\b/i, [5.77,17,5]],
];
export const BOB_MODEL_IDS = definitions.map(([id]) => id);
export function findBobModel(name, explicitId) {
  if (typeof explicitId === 'string' && BOB_MODEL_IDS.includes(explicitId)) {
    const [id,,size] = definitions.find(([key]) => key === explicitId);
    return { id, size: [...size] };
  }
  // These variants have different pinouts, form factors or layouts.
  if (/arduino[\s_-]*uno.*(?:r4|rev\s*4|mini|wifi)|arduino[\s_-]*nano.*(?:33|every|rp2040|esp32|sense|r4)/i.test(String(name))) return null;
  const match = definitions.find(([id, re]) => id === String(name).toLowerCase() || re.test(String(name)));
  return match ? { id: match[0], size: [...match[2]] } : null;
}
