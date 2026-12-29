import type { UserProfile } from "../types";

export const ACCOUNT_ROLE_OPTIONS = [
  { value: "citizen", label: "Citizen / Voter" },
  { value: "election_authority", label: "Election Authority" },
  { value: "administrator", label: "Administrator" },
  { value: "polling_officer", label: "Polling Officer" },
  { value: "candidate", label: "Candidate" },
  { value: "auditor", label: "Auditor" },
  { value: "security_officer", label: "Security Officer" },
  { value: "researcher", label: "Researcher" },
] as const satisfies ReadonlyArray<{ value: UserProfile["role"]; label: string }>;

export function isAccountRole(value: string): value is UserProfile["role"] {
  return ACCOUNT_ROLE_OPTIONS.some((option) => option.value === value);
}

export function getPortalPath(role: UserProfile["role"]): string {
  if (role === "election_authority" || role === "administrator") return "/authority";
  if (role === "polling_officer") return "/polling-officer";
  if (role === "candidate") return "/candidate";
  if (role === "auditor") return "/auditor";
  if (role === "security_officer") return "/security-ops";
  if (role === "researcher") return "/research";
  return "/citizen";
}
