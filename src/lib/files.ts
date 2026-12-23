/** URL that serves a stored file (auth-checked by /api/files): safe to import anywhere. */
export const fileUrl = (key: string) => `/api/files/${key}`;
