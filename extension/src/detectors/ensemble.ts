import type { DetectorResult } from "./types";

export type EnsembleReport = {
  weightedAverage: number | null;
  votes: DetectorResult[];
  disagreement: boolean;
  notes: string;
};

export function computeEnsemble(weighted: { result: DetectorResult; weight: number }[]): EnsembleReport {
  const usable = weighted.filter((w) => w.result.score !== null && !w.result.error && w.weight > 0);
  const results = weighted.map((w) => w.result);
  const errs = results.filter((r) => r.error);

  if (usable.length === 0) {
    return {
      weightedAverage: null,
      votes: results,
      disagreement: false,
      notes:
        errs.length > 0
          ? `No usable scores. Errors: ${errs.map((e) => `${e.provider}:${e.error}`).join("; ")}`
          : "No detector returned a numeric score.",
    };
  }

  const sumW = usable.reduce((a, w) => a + w.weight, 0);
  const weightedAverage =
    sumW > 0 ? usable.reduce((a, w) => a + (w.result.score as number) * w.weight, 0) / sumW : null;

  const scores = usable.map((w) => w.result.score as number);
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const disagreement = usable.length > 1 && max - min >= 0.2;

  return {
    weightedAverage,
    votes: results,
    disagreement,
    notes: disagreement
      ? `Detectors disagree (spread ${(max - min).toFixed(2)}). Treat as uncertain.`
      : "Detectors broadly agree.",
  };
}
