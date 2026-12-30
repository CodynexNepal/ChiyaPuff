export interface OverviewAnalytics {
  totalUsers: number;
  activeUsers: number;
  totalProposals: number;
  confirmedMeetups: number;
  completedMeetups: number;
  openProblems: number;
  publishedStories: number;
  openReports: number;
}

export interface AdminUser {
  id: string;
  email: string;
  role: 'USER' | 'MODERATOR' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';
  emailVerified: boolean;
  isVerifiedProfile: boolean;
  createdAt: string;
  profile?: {
    fullName: string;
    city?: string | null;
    profession?: string | null;
    completedGuffsCount: number;
  } | null;
}

export interface AdminProposal {
  id: string;
  title: string;
  topic: string;
  status: string;
  proposedDateTime: string;
  suggestedLocation: string;
  sender: { id: string; email: string; profile?: { fullName: string } | null };
  recipient: { id: string; email: string; profile?: { fullName: string } | null };
}

export interface AdminMeetup {
  id: string;
  title: string;
  topic: string;
  location: string;
  scheduledAt: string;
  status: string;
  participants: Array<{
    userId: string;
    role: string;
    user: { id: string; profile?: { fullName: string } | null };
  }>;
}

export interface AdminStory {
  id: string;
  title: string;
  summary: string;
  visibility: string;
  createdAt: string;
  author: { id: string; email: string; profile?: { fullName: string } | null };
}

export interface AdminProblem {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  author: { id: string; email: string; profile?: { fullName: string } | null };
  category?: { id: string; name: string } | null;
}

export interface AdminReport {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  description?: string | null;
  status: string;
  resolution?: string | null;
  createdAt: string;
  reporter: { id: string; email: string; profile?: { fullName: string } | null };
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  isActive: boolean;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  createdAt: string;
  actor?: { id: string; email: string; role: string } | null;
  metadata?: Record<string, unknown> | null;
}
