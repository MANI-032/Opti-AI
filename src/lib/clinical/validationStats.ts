/**
 * Hospital-grade clinical validation biostatistics for Bland-Altman agreement,
 * Intraclass Correlation Coefficient (ICC), Pearson r, and tolerance bands.
 * Zero DOM or React dependencies.
 */

export interface AgreementPair {
  actual: number;
  predicted: number;
  label?: string;
}

export interface BlandAltmanPoint {
  mean: number;
  diff: number;
  actual: number;
  predicted: number;
  label?: string;
}

export interface ValidationStatsSummary {
  n: number;
  meanBias: number;
  sdDiff: number;
  loaUpper: number;
  loaLower: number;
  mae: number;
  rmse: number;
  within025Pct: number;
  within050Pct: number;
  pearsonR: number | null;
  icc: number | null;
  blandAltmanPoints: BlandAltmanPoint[];
}

export function computeValidationStats(
  pairs: readonly AgreementPair[]
): ValidationStatsSummary {
  const valid = pairs.filter(
    (p) => Number.isFinite(p.actual) && Number.isFinite(p.predicted)
  );
  const n = valid.length;

  if (n === 0) {
    return {
      n: 0,
      meanBias: 0,
      sdDiff: 0,
      loaUpper: 0,
      loaLower: 0,
      mae: 0,
      rmse: 0,
      within025Pct: 0,
      within050Pct: 0,
      pearsonR: null,
      icc: null,
      blandAltmanPoints: [],
    };
  }

  const blandAltmanPoints: BlandAltmanPoint[] = valid.map((p) => ({
    mean: (p.predicted + p.actual) / 2,
    diff: p.predicted - p.actual,
    actual: p.actual,
    predicted: p.predicted,
    label: p.label,
  }));

  const diffs = blandAltmanPoints.map((pt) => pt.diff);
  const meanBias = diffs.reduce((s, d) => s + d, 0) / n;
  const diffVar =
    n > 1
      ? diffs.reduce((s, d) => s + (d - meanBias) ** 2, 0) / (n - 1)
      : 0;
  const sdDiff = Math.sqrt(diffVar);
  const loaUpper = meanBias + 1.96 * sdDiff;
  const loaLower = meanBias - 1.96 * sdDiff;

  const absErrs = diffs.map((d) => Math.abs(d));
  const mae = absErrs.reduce((s, e) => s + e, 0) / n;
  const rmse = Math.sqrt(diffs.reduce((s, d) => s + d * d, 0) / n);
  const within025Pct =
    (absErrs.filter((e) => e <= 0.251).length / n) * 100;
  const within050Pct =
    (absErrs.filter((e) => e <= 0.501).length / n) * 100;

  let pearsonR: number | null = null;
  let icc: number | null = null;

  if (n >= 2) {
    const meanX = valid.reduce((s, p) => s + p.actual, 0) / n;
    const meanY = valid.reduce((s, p) => s + p.predicted, 0) / n;
    let cov = 0;
    let varX = 0;
    let varY = 0;
    for (const p of valid) {
      const dx = p.actual - meanX;
      const dy = p.predicted - meanY;
      cov += dx * dy;
      varX += dx * dx;
      varY += dy * dy;
    }
    if (varX > 1e-12 && varY > 1e-12) {
      pearsonR = cov / Math.sqrt(varX * varY);
    }

    // Two-way mixed absolute-agreement ICC(A,1) for k = 2 raters (actual vs predicted)
    const grandMean = (meanX + meanY) / 2;
    let msR = 0;
    let msE = 0;
    for (const p of valid) {
      const rowMean = (p.actual + p.predicted) / 2;
      msR += 2 * (rowMean - grandMean) ** 2;
      msE +=
        (p.actual - rowMean - (meanX - grandMean)) ** 2 +
        (p.predicted - rowMean - (meanY - grandMean)) ** 2;
    }
    msR /= n - 1;
    msE /= n - 1;
    const msC = n * ((meanX - grandMean) ** 2 + (meanY - grandMean) ** 2);
    const denom = msR + msE + (2 / n) * (msC - msE);
    if (denom > 1e-12) {
      icc = Math.max(-1, Math.min(1, (msR - msE) / denom));
    }
  }

  return {
    n,
    meanBias,
    sdDiff,
    loaUpper,
    loaLower,
    mae,
    rmse,
    within025Pct,
    within050Pct,
    pearsonR,
    icc,
    blandAltmanPoints,
  };
}

export function exportValidationCsv(pairs: readonly AgreementPair[]): string {
  const header = "pair_index,actual_sph_d,predicted_sph_d,mean_d,diff_pred_minus_actual_d,abs_error_d";
  const rows = pairs.map((p, idx) => {
    const mean = ((p.predicted + p.actual) / 2).toFixed(2);
    const diff = (p.predicted - p.actual).toFixed(2);
    const absErr = Math.abs(p.predicted - p.actual).toFixed(2);
    return `${idx + 1},${p.actual.toFixed(2)},${p.predicted.toFixed(2)},${mean},${diff},${absErr}`;
  });
  return [header, ...rows].join("\n");
}
