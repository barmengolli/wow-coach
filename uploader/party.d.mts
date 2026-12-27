import type { Member } from '../src/lib/types';
export function codeOf(text: string, token: string): string;
export function scramble(party: (Omit<Member, 'g' | 'n'> & { guid: string; name: string })[], token: string): Member[];
