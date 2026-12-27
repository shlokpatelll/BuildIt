const MAX_EDGE = 3840;
// The reconstruction endpoint limits the entire JPEG data URL to six million characters.
const MAX_DATA_URL = 6_000_000;

export function videoConstraints(deviceId) {
  return {
    width: { ideal: 3840 },
    height: { ideal: 2160 },
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
  };
}

export function captureCanvas(source, maxEdge = MAX_EDGE) {
  const width = source?.videoWidth || source?.naturalWidth;
  const height = source?.videoHeight || source?.naturalHeight;
  if (!width || !height) throw new Error('Wait for the image to load.');
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function captureJpeg(source) {
  let canvas = captureCanvas(source);
  for (;;) {
    for (const quality of [0.95, 0.88, 0.8]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      if (!jpeg.startsWith('data:image/jpeg;')) throw new Error('Could not encode the camera image.');
      if (jpeg.length <= MAX_DATA_URL) return jpeg;
    }
    canvas = captureCanvas(source, Math.floor(Math.max(canvas.width, canvas.height) * 0.75));
  }
}
