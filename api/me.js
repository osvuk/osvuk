import { route, send } from './_lib.js';

export default route(['GET'], async (req, res, user) => send(res, 200, { user }), { auth: false });
