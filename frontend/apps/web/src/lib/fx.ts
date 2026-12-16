/**
 * Currency conversion with an exact decimal rate (ADR-001).
 *
 * The rate is a string such as "2.4512", never a JavaScript number, because
 * 0.1 + 0.2 is not 0.3 in floating point. We turn the string into a whole
 * number and a scale, multiply in BigInt, and round once at the end with
 * round-half-even, the same rule Java's BigDecimal uses on the server.
 */

/** How many digits after the point a currency has: INR 2, JPY 0, BHD 3. */
export function currencyExponent(currency: string): number {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits
  if (digits === undefined) throw new Error(`Unknown currency ${currency}`)
  return digits
}

const DECIMAL = /^\d+(\.\d+)?$/

/** "2.4512" becomes { digits: 24512n, scale: 4 }. */
export function parseRate(rate: string): { digits: bigint; scale: number } {
  if (!DECIMAL.test(rate)) throw new Error(`"${rate}" is not a decimal rate such as 2.4512`)
  const [whole, fraction = ''] = rate.split('.')
  return { digits: BigInt(whole + fraction), scale: fraction.length }
}

/** Divides and rounds to the nearest whole number, halves to the even one. */
function divideHalfEven(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator
  const remainder = numerator % denominator
  const twice = remainder * 2n
  if (twice > denominator || (twice === denominator && quotient % 2n !== 0n)) {
    return quotient + 1n
  }
  return quotient
}

/** Converts whole minor units of `from` into whole minor units of `to`. */
export function convertMinor(amountMinor: number, from: string, to: string, rate: string): number {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
    throw new Error('The amount must be a whole, non-negative number of minor units')
  }
  const { digits, scale } = parseRate(rate)
  // amount * rate * 10^(toExp - fromExp), kept as one fraction until the end.
  const shift = currencyExponent(to) - currencyExponent(from) - scale
  let numerator = BigInt(amountMinor) * digits
  let denominator = 1n
  if (shift >= 0) numerator *= 10n ** BigInt(shift)
  else denominator = 10n ** BigInt(-shift)
  return Number(divideHalfEven(numerator, denominator))
}
