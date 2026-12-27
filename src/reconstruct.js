// Estimate the backdrop from border pixels and extrude the foreground silhouette.
export function reconstruct(image) {
  const { width, height, data } = image;
  const channels = [[], [], []];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x && y && x < width - 1 && y < height - 1) continue;
      channels.forEach((channel, c) => channel.push(data[(y * width + x) * 4 + c]));
    }
  }
  const background = channels.map(channel => channel.sort((a, b) => a - b)[Math.floor(channel.length / 2)]);
  const pixels = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4 * (y * width + x);
      const rgb = Array.from(data.subarray(offset, offset + 3));
      if (Math.hypot(...rgb.map((v, c) => v - background[c])) > 52) {
        pixels.push({ x, y: -y, rgb });
      }
    }
  }
  if (pixels.length < 12) throw new Error('Use a plain, contrasting background and try again.');
  return pixels;
}
