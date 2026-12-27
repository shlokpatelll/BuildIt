const prompt = 'Reconstruct the main hardware part in the image as a 3D assembly. Ignore the background. Match proportions, colors and spatial relationships. Approximate unseen surfaces conservatively. Use up to 80 boxes, cylinders, spheres and rings. Return only JSON {"parts":[{"shape":"box","size":[width,height,depth],"position":[x,y,z],"rotation":[rx,ry,rz],"color":"#808080"}]}. Center the object near the origin with largest extent about 100 units. Y is up, cylinders and rings have a Y axis, rotations are XYZ Euler radians.';

export async function reconstructFrame(req, res) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(503).json({ error: 'Set ANTHROPIC_API_KEY in the server .env file and restart the app.' });
  const image = req.body?.image;
  if (typeof image !== 'string' || image.length > 6000000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image)) {
    return res.status(400).json({ error: 'A JPEG camera frame is required.' });
  }
  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-opus-5-6', max_tokens: 8192,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.split(',')[1] } },
          { type: 'text', text: prompt },
        ] }],
      }), signal: AbortSignal.timeout(180000),
    });
    if (!upstream.ok) return res.status(502).json({ error: `Claude returned HTTP ${upstream.status}. Check organization credits, API key and model access.` });
    const result = await upstream.json();
    const output = result.content.filter(block => block.type === 'text').map(block => block.text).join('').trim();
    const { parts } = JSON.parse(output.replace(/^```(?:json)?\s*|\s*```$/gi, ''));
    const vector = v => Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(n) && Math.abs(n) <= 1000);
    if (!Array.isArray(parts) || !parts.length || parts.length > 80 || !parts.every(p =>
      p && ['box','cylinder','sphere','ring'].includes(p.shape) && vector(p.position) &&
      vector(p.rotation) && vector(p.size) && p.size.every(n => n > 0) && /^#[a-f0-9]{6}$/i.test(p.color))) {
      throw new Error('Invalid geometry');
    }
    res.json({ parts });
  } catch (error) {
    res.status(502).json({ error: error.name === 'TimeoutError' ? 'Claude timed out. Try again.' : 'Could not obtain a valid model from Claude. Try a clearer view.' });
  }
}
