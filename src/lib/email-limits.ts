/** Shared by the composer (client) and the send action (server). */
export const ATTACH_BUCKET = 'email-attachments';
export const MAX_ATTACH = 5;
export const MAX_ATTACH_BYTES = 10 * 1024 * 1024;
export const MAX_CC = 20;
export const BLOCKED_EXT = /\.(exe|bat|cmd|com|msi|scr|js|vbs|ps1|sh|jar|apk|dll)$/i;
export type AttachmentRef = { path: string; name: string; size: number };
