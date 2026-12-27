// Turns a name into a code that can't be read back. The site makes the same code from a name you type,
// so an exact name can be found while no stranger's name is ever sent or stored.
import { createHmac } from 'node:crypto';

export const codeOf = (text, token) => createHmac('sha256', token).update(text.normalize('NFC').toLowerCase()).digest('base64url').slice(0, 16);
// g follows the character through a rename, n is the name.
export const scramble = (party, token) => party.map(({ guid, name, ...rest }) => ({ g: codeOf(guid, token), n: codeOf(name, token), ...rest }));
