export interface Task {
  id: string;
  name: string;
  deadline?: string;
  urgency: "low" | "medium" | "high";
  impact: "low" | "medium" | "high";
  completed?: boolean;
}

export interface PriorityItem {
  taskName: string;
  why: string;
}

export interface ScheduleItem {
  timeBlock: string;
  taskName: string;
  duration: string;
  completed?: boolean;
}

export interface BlockerItem {
  blocker: string;
  solution: string;
}

export interface AnalysisResult {
  coachingMessage: string;
  priorityOrder: PriorityItem[];
  timeSchedule: ScheduleItem[];
  actionSteps: string[];
  keyAdvice: string[];
  blockers: BlockerItem[];
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}
