/**
 * Format numeric amount in Pakistani Rupees (PKR).
 * @param {number|string} amount
 * @returns {string}
 */
export const formatPKR = (amount) => {
  const num = Number(amount || 0);
  return `PKR ${num.toLocaleString('en-PK')}`;
};

/**
 * Compact PKR formatting for tight cards (e.g., PKR 1.5M / PKR 250k)
 * @param {number|string} amount
 * @returns {string}
 */
export const formatPKRCompact = (amount) => {
  const num = Number(amount || 0);
  if (num >= 1_000_000) {
    return `PKR ${(num / 1_000_000).toFixed(2)}M`;
  }
  if (num >= 100_000) {
    return `PKR ${(num / 1_000).toFixed(0)}k`;
  }
  return formatPKR(num);
};
