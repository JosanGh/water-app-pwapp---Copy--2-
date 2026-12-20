
export type ChurchRole =
  | "general_overseer"
  | "branch_pastor"
  | "ministry_leader"
  | "church_secretary"
  | "financial_officer"
  | "member";

export type ChurchPage =
  | "church:overview"
  | "church:members"
  | "church:registrations"
  | "church:transfers"
  | "church:branches"
  | "church:ministries"
  | "church:leaders"
  | "church:souls-won"
  | "church:follow-ups"
  | "church:attendance-entry"
  | "church:attendance-reports"
  | "church:activities"
  | "church:special-events"
  | "church:statistical-reports"
  | "church:comprehensive-reports"
  | "church:custom-reports"
  | "church:report-archives"
  | "church:finance-dashboard"
  | "church:income"
  | "church:expenses"
  | "church:financial-reports"
  | "church:settings"
  | "church:member-portal";

export interface ChurchSummary {
  totalMembers: number;
  activeMembers: number;
  inactiveMembers: number;
  totalBranches: number;
  totalMinistries: number;
  soulsWon: number;
  pendingFollowUps: number;
  attendanceSessions: number;
  activities: number;
}

export interface ChurchState {
  summary: ChurchSummary;
  initialized: boolean;
}

export interface ChurchNavigationItem {
  id: string;
  label: string;
  icon?: string;
  children?: ChurchNavigationItem[];
}