/**
 * Extracts only the numeric part from a LOB code.
 * e.g. "LOB-NR-001" → "001", "AB123" → "123", "NR-42" → "42"
 */
// export const extractLobNumber = (lobCode: string | undefined | null): string => {
//   if (!lobCode) return "";
//   const match = lobCode.match(/\d+/);
//   return match ? match[0] : lobCode;
// };
