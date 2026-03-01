export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

export interface SSEEvent {
  type: "status" | "text-delta" | "error";
  text?: string;
  message?: string;
}

export interface Metric {
  label: string;
  value: string;
  source: string;
}

export interface Insight {
  finding: string;
  confidence: "high" | "medium" | "low";
  source: string;
}

export interface AnalystOutput {
  summary: string;
  data_points: (Metric | Insight)[];
  citations: number[];
  follow_up_questions: string[];
}
