import type { UserProfile } from '../../types/ticketing';

export const AGENTS: UserProfile[] = [
  {
    id: 'usr-kenji',
    name: 'Kenji Takahashi',
    email: 'kenji.takahashi@acmecorp.com',
    role: 'agent',
    department: 'Site Reliability Engineering',
    avatarInitials: 'KT',
    onlineStatus: 'online',
  },
  {
    id: 'usr-elena',
    name: 'Elena Rostova',
    email: 'elena.rostova@acmecorp.com',
    role: 'agent',
    department: 'Identity & Access Management',
    avatarInitials: 'ER',
    onlineStatus: 'busy',
  },
  {
    id: 'usr-marcus',
    name: 'Marcus Vance',
    email: 'marcus.vance@acmecorp.com',
    role: 'agent',
    department: 'Security Operations',
    avatarInitials: 'MV',
    onlineStatus: 'online',
  },
  {
    id: 'usr-priya',
    name: 'Priya Nair',
    email: 'priya.nair@acmecorp.com',
    role: 'agent',
    department: 'Network Engineering',
    avatarInitials: 'PN',
    onlineStatus: 'online',
  },
  {
    id: 'usr-sarah',
    name: 'Sarah Jenkins',
    email: 'sarah.jenkins@acmecorp.com',
    role: 'requester',
    department: 'Finance',
    avatarInitials: 'SJ',
    onlineStatus: 'offline',
  },
];

export const CURRENT_USER = AGENTS[0];

/**
 * Requesters are not agents — they exist to own seeded tickets. Kept here
 * rather than beside the tickets because several tickets share them, and
 * `AGENTS[4]` is itself reused as one of them.
 */
export const REQUESTER_FINANCE: UserProfile = AGENTS[4];

export const REQUESTER_ENG: UserProfile = {
  id: 'usr-dan',
  name: 'Daniel Okafor',
  email: 'daniel.okafor@acmecorp.com',
  role: 'requester',
  department: 'Engineering',
  avatarInitials: 'DO',
  onlineStatus: 'online',
};

export const REQUESTER_OPS: UserProfile = {
  id: 'usr-lena',
  name: 'Lena Fischer',
  email: 'lena.fischer@acmecorp.com',
  role: 'requester',
  department: 'Operations',
  avatarInitials: 'LF',
  onlineStatus: 'busy',
};

export const REQUESTER_HR: UserProfile = {
  id: 'usr-tom',
  name: 'Tomas Silva',
  email: 'tomas.silva@acmecorp.com',
  role: 'requester',
  department: 'Human Resources',
  avatarInitials: 'TS',
  onlineStatus: 'offline',
};