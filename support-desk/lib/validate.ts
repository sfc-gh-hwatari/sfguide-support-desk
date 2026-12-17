/** Validation shared by the API routes (server only). */
export const isTicketId = (v: unknown): v is string => typeof v === 'string' && /^SD-\d{5}$/.test(v);
export const isArticleId = (v: unknown): v is string => typeof v === 'string' && /^KB-\d{3}$/.test(v);
export const isTopicId = (v: unknown): v is string => typeof v === 'string' && /^G-\d{2}$/.test(v);
export const isProductId = (v: unknown): v is string => typeof v === 'string' && /^P0[1-8]$/.test(v);
export const weekIndex = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n < 12 ? n : null;
};
export const notFound = (message: string) => Response.json({ error: message }, { status: 404 });
