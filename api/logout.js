import { route, send, clearCookie } from './_lib.js';

export default route(['POST'], async (req, res) => {
  res.setHeader('Set-Cookie', clearCookie);
  send(res, 200, { ok: true });
}, { auth: false });
