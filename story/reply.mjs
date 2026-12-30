import { MARK_RE, TAG_RE } from './blocks.mjs';

const replyText = text => text.replace(/<\s*(thoughts|think)\s*>[\s\S]*?(?:<\s*\/\s*\1\s*>|$)/gi, '').replace(/```risuerror\n(?:(?!```)[\s\S])*```/g, '').replace(MARK_RE, '').replace(TAG_RE, '');
export const isReply = m => !!m && m.role !== 'user' && !!replyText(String(m.data ?? '')).trim();
