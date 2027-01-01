export interface UserProfile {
  id: string;
  isVerifiedProfile: boolean;
  fullName: string;
  avatarUrl: string | null;
  city: string | null;
  area?: string | null;
  distanceKm?: number | null;
  profession: string | null;
  experienceYears?: number;
  bio: string | null;
  currentGoal?: string | null;
  availability?: string | null;
  emailVerified?: boolean;
  verificationChecks?: string[];
  discussionTopics?: string[];
  collaborationGoals?: string[];
  startupInterests?: string[];
  completedGuffsCount: number;
  skills: string[];
  skillsOffered?: string[];
  skillsWanted?: string[];
  interests: string[];
  followersCount?: number;
  followingCount?: number;
  storiesCount?: number;
  isFollowing?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string | null;
}

export interface SynergyMatch extends UserProfile {
  synergyScore: number;
  matchReasons: string[];
  matchedProblemId?: string | null;
  matchedProblemTitle?: string | null;
  suggestedIcebreaker: string;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  emailVerified: boolean;
  isVerifiedProfile: boolean;
  onboardingCompleted: boolean;
  privacyVisibility: 'PUBLIC' | 'CONNECTIONS_ONLY' | 'HIDDEN';
  showLocationInDiscover: boolean;
  profile: UserProfile | null;
}

export interface ProposalItem {
  id: string;
  senderId: string;
  recipientId: string;
  title: string;
  topic: string;
  message: string;
  proposedDateTime: string;
  durationMinutes: number;
  suggestedLocation: string;
  locationLat?: number | null;
  locationLng?: number | null;
  locationMapUrl?: string | null;
  senderContact?: string | null;
  agenda?: string | null;
  status:
    | 'PENDING'
    | 'ACCEPTED'
    | 'REJECTED'
    | 'COUNTER_PROPOSED'
    | 'CONFIRMED'
    | 'CANCELLED'
    | 'COMPLETED'
    | 'EXPIRED';
  senderConfirmed: boolean;
  recipientConfirmed: boolean;
  sender?: { id: string; profile?: { fullName: string; avatarUrl?: string | null; profession?: string | null } | null };
  recipient?: { id: string; profile?: { fullName: string; avatarUrl?: string | null; profession?: string | null } | null };
  meetup?: { id: string; status: string; scheduledAt: string } | null;
}

export interface MeetupItem {
  id: string;
  proposalId: string;
  title: string;
  topic: string;
  location: string;
  locationLat?: number | null;
  locationLng?: number | null;
  locationMapUrl?: string | null;
  scheduledAt: string;
  durationMinutes: number;
  agenda?: string | null;
  status: 'SCHEDULED' | 'RESCHEDULED' | 'COMPLETED' | 'CANCELLED';
  participants: Array<{
    userId: string;
    role: string;
    user: { id: string; profile?: { fullName: string; avatarUrl?: string | null; profession?: string | null } | null };
  }>;
  confirmations: Array<{ userId: string; attended: boolean }>;
}

export interface ProblemItem {
  id: string;
  authorId: string;
  title: string;
  description: string;
  location?: string | null;
  requiredSkills: string[];
  expectedOutcome: string;
  opportunityCategory?: 'PROBLEM' | 'BUILDING_NOW' | 'COLLABORATION' | 'GUFF_STORY' | 'DISCUSSION';
  opportunityMeta?: Record<string, string> | null;
  status: 'OPEN' | 'IN_DISCUSSION' | 'EXPLORING' | 'TEAM_FORMED' | 'RESOLVED' | 'SOLVED' | 'CLOSED' | 'ARCHIVED';
  createdAt: string;
  author: {
    id: string;
    isVerifiedProfile?: boolean;
    profile?: { fullName: string; avatarUrl?: string | null; profession?: string | null } | null;
  };
  category?: { id: string; name: string } | null;
  _count?: { interests: number; comments: number };
}

export interface StoryItem {
  id: string;
  authorId: string;
  title: string;
  summary: string;
  content: string;
  discussionTopics: string[];
  keyTakeaways: string[];
  conclusions?: string | null;
  lessons?: string | null;
  collaborationOutcome?: string | null;
  visibility: string;
  publishedAt?: string | null;
  createdAt: string;
  author: {
    id: string;
    isVerifiedProfile?: boolean;
    profile?: { fullName: string; avatarUrl?: string | null; profession?: string | null } | null;
  };
  media: Array<{ id: string; imageUrl: string; caption?: string | null }>;
}

export interface FeedItem {
  itemType: 'STORY' | 'PROBLEM';
  id: string;
  createdAt: string;
  payload: StoryItem | ProblemItem;
  reactions: {
    likes: number;
    dislikes: number;
    myReaction: 'LIKE' | 'DISLIKE' | null;
  };
  commentsCount?: number;
  isFollowingAuthor?: boolean;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  data?: Record<string, unknown> | null;
}
