import { route, send, checkPassword, sessionCookie, clearCookie } from './_lib.js';

export default route(['POST'], async (req, res) => {
  const { user, password } = req.body || {};
  if (!checkPassword(user, password)) {
    await new Promise(r => setTimeout(r, 1200)); // slow down guessing
    return send(res, 401, { error: 'Погрешно корисничко име или лозинка.' });
  }
  res.setHeader('Set-Cookie', sessionCookie(String(user).trim()));
  send(res, 200, { user: String(user).trim().toLowerCase() });
}, { auth: false });
