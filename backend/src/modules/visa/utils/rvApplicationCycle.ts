/**
 * RV application helpers shared by generation, batch listing, batch view and
 * download, so they all agree on which RV application belongs to a batch.
 *
 * A passport re-stamp keeps the same contract end date, so the RV application
 * from the original onboarding/renewal batch still matches by contract end
 * date. The passport change splits them: a batch the person joined before the
 * passport change uses the application uploaded before it, a batch joined
 * after it (the re-stamp) uses the one uploaded after it. People without a
 * passport change behave exactly as before (contract end date only).
 */

type VisaImmigrationLike = {
  residenceVisaIssuedDate?: Date | null;
  previousPassports?: { createdAt: Date }[] | null;
} | null | undefined;

/** When the current passport replaced the previous one (newest archive first). */
export function getPassportChangedAt(vi: VisaImmigrationLike): Date | null {
  return vi?.previousPassports?.[0]?.createdAt ?? null;
}

/**
 * Start of an open re-stamp: the person still holds an issued RV and their
 * passport was changed after that RV was issued. Null when none is pending.
 */
export function getRestampCycleStart(vi: VisaImmigrationLike): Date | null {
  const issued = vi?.residenceVisaIssuedDate;
  const changedAt = getPassportChangedAt(vi);
  if (!issued || !changedAt) return null;
  return changedAt.getTime() > new Date(issued).getTime() ? changedAt : null;
}

/**
 * The RV application for a batch item among `docs`: same contract end date,
 * on the same side of the passport change as the batch item, latest upload.
 */
export function pickCurrentRvApplication<
  T extends { contractEndDate: Date | null; uploadedAt: Date },
>(
  docs: T[] | null | undefined,
  contractEndDate: Date | null | undefined,
  scope?: { passportChangedAt?: Date | null; batchItemCreatedAt?: Date | null },
): T | null {
  const ced = contractEndDate?.getTime() ?? null;
  const changedAt = scope?.passportChangedAt?.getTime();
  const itemAt = scope?.batchItemCreatedAt?.getTime();
  const split = changedAt !== undefined && itemAt !== undefined;
  const itemAfterChange = split && itemAt! >= changedAt!;

  const matches = (docs ?? []).filter(
    (d) =>
      (d.contractEndDate?.getTime() ?? null) === ced &&
      (!split || d.uploadedAt.getTime() >= changedAt! === itemAfterChange),
  );
  if (matches.length === 0) return null;
  return matches.reduce((a, b) =>
    b.uploadedAt.getTime() > a.uploadedAt.getTime() ? b : a,
  );
}

/** Whole years and remaining months between two dates (form section 25). */
export function yearsAndMonthsBetween(start: Date, end: Date) {
  const s = new Date(start);
  const e = new Date(end);
  let years = e.getFullYear() - s.getFullYear();
  let months = e.getMonth() - s.getMonth();
  if (months < 0) {
    years--;
    months += 12;
  }
  return { years, months };
}
