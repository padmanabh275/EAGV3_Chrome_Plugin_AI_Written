export type DetectorResult = {
  provider: string;
  score: number | null;
  label?: string | null;
  rawSnippet?: string;
  error?: string;
};

export type DetectorProvider = {
  id: string;
  name: string;
  weight: number;
  analyze: (text: string) => Promise<DetectorResult>;
};
