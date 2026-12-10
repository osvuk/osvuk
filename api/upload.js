import { route, send, createBlob, fail } from './_lib.js';

// POST /api/upload { data: base64 } -> { sha }. The file is attached to a post by /api/save.
export default route(['POST'], async (req, res) => {
  const data = String((req.body || {}).data || '');
  if (!data || !/^[A-Za-z0-9+/=]+$/.test(data)) throw fail(400, 'Фајл није исправан.');
  if (data.length > 4_300_000) throw fail(413, 'Фајл је превелик (највише 3 MB).');
  send(res, 200, { sha: await createBlob(data) });
});
