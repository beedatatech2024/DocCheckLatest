/*
 * Texas-specific thresholds and reference tables. All values here are configured,
 * not derived from the barcode, so they can be calibrated independently.
 */

// Sources:
// https://www.dps.texas.gov/section/driver-license/driver-license-classes
// https://www.dps.texas.gov/section/service/newly-redesigned-texas-dlid-cards
// https://www.txdirector.com (Texas DPS leadership history)

export const texasConfig = {
  // Expiration rule: for a standard (non-limited-term) card issued to someone aged
  // 18-84 at issue, the expiration date must land on the holder's birthday and the
  // span from issue to expiry must fall inside this window, in years.
  standardSpanYears: { min: 6.0, max: 10.0 },

  // Under-18 at issue: the card must expire on the 18th birthday (no span window).
  minimumAgeAtIssue: 18,

  // Age 85+ at issue: the span must fall inside this window, in years.
  seniorSpanYears: { min: 1, max: 4 },

  // REAL ID star: Texas began issuing redesigned cards with a black star on this date.
  // A gold star on a card issued on or after this date needs manual review.
  redesignDate: "2025-08-18",

  // Directors of the Texas Department of Public Safety, by issue date.
  // A card issued before the first record's start date is skipped.
  directors: [
    { name: "Steven C. McCraw", from: "2010-01-01", through: "2024-11-30" },
    { name: "Freeman F. Martin", from: "2024-12-01", through: null },
  ],

  // Document discriminator length. Set to a number once confirmed on real cards;
  // while null the check is skipped.
  ddLength: null as number | null,
} as const;
