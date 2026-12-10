// Usage: node tools/make-user.mjs ime [lozinka]
// Prints one ADMIN_USERS entry. Without a password, a random one is made and shown once.
import crypto from 'node:crypto';
const [name, given] = process.argv.slice(2);
if (!name || !/^[a-z0-9._-]+$/i.test(name)) { console.error('Usage: node tools/make-user.mjs name [password]'); process.exit(1); }
const words = ['sunce', 'skola', 'knjiga', 'olovka', 'tabla', 'mapa', 'reka', 'lipa', 'zvono', 'cvet', 'jesen', 'leto', 'zima', 'prolece', 'dunav', 'bac'];
const password = given || [0, 1, 2].map(() => words[crypto.randomInt(words.length)]).join('-') + '-' + crypto.randomInt(100, 1000);
const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.scryptSync(password, salt, 32).toString('hex');
console.log(`ADMIN_USERS entry: ${name.toLowerCase()}:${salt}:${hash}`);
if (!given) console.log(`Password: ${password}`);
