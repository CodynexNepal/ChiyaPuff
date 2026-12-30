import { ConflictException, BadRequestException } from '@nestjs/common';
import { ProposalStatus } from '@prisma/client';
import { ALLOWED_PROPOSAL_TRANSITIONS, ProposalsService } from '../src/modules/proposals/proposals.service';

describe('ProposalsService State Machine', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mockPrisma: Record<string, any> = {
    block: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    proposal: {
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    proposalHistory: { create: jest.fn() },
    meetup: { findUnique: jest.fn(), create: jest.fn() },
    $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>): Promise<unknown> => cb(mockPrisma)),
  };

  const mockNotifications = {
    createNotification: jest.fn(),
  };

  let service: ProposalsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProposalsService(mockPrisma as never, mockNotifications as never);
  });

  it('rejects self-proposals', async () => {
    await expect(
      service.create('user-1', {
        recipientId: 'user-1',
        title: 'Coffee',
        topic: 'Startups',
        message: 'Let us meet',
        proposedDateTime: new Date(Date.now() + 86400000).toISOString(),
        suggestedLocation: 'Himalayan Java, Thamel',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks invalid state transitions (REJECTED -> ACCEPTED)', async () => {
    mockPrisma.proposal.findUnique.mockResolvedValue({
      id: 'prop-1',
      senderId: 'user-1',
      recipientId: 'user-2',
      status: ProposalStatus.REJECTED,
    });

    await expect(service.accept('user-2', 'prop-1')).rejects.toThrow(ConflictException);
  });

  it('creates a Meetup atomically when both participants confirm an ACCEPTED proposal', async () => {
    mockPrisma.proposal.findUnique.mockResolvedValue({
      id: 'prop-1',
      senderId: 'user-1',
      recipientId: 'user-2',
      title: 'Seed Stage Strategy',
      topic: 'Startups',
      suggestedLocation: 'Chiya Pasal, Patan',
      proposedDateTime: new Date(Date.now() + 86400000),
      durationMinutes: 45,
      agenda: 'Discuss GTM',
      status: ProposalStatus.ACCEPTED,
      senderConfirmed: true,
      recipientConfirmed: false,
    });
    mockPrisma.proposal.update.mockResolvedValue({
      id: 'prop-1',
      senderId: 'user-1',
      recipientId: 'user-2',
      title: 'Seed Stage Strategy',
      topic: 'Startups',
      suggestedLocation: 'Chiya Pasal, Patan',
      proposedDateTime: new Date(Date.now() + 86400000),
      durationMinutes: 45,
      agenda: 'Discuss GTM',
      status: ProposalStatus.CONFIRMED,
      senderConfirmed: true,
      recipientConfirmed: true,
    });
    mockPrisma.meetup.findUnique.mockResolvedValue(null);
    mockPrisma.meetup.create.mockResolvedValue({ id: 'meetup-1', status: 'SCHEDULED' });

    const result = await service.confirm('user-2', 'prop-1');
    expect(result.meetup).toEqual({ id: 'meetup-1', status: 'SCHEDULED' });
    expect(mockPrisma.meetup.create).toHaveBeenCalledTimes(1);
    expect(mockNotifications.createNotification).toHaveBeenCalledTimes(2);
  });

  it('defines terminal states with no outgoing transitions', () => {
    expect(ALLOWED_PROPOSAL_TRANSITIONS.REJECTED).toEqual([]);
    expect(ALLOWED_PROPOSAL_TRANSITIONS.CANCELLED).toEqual([]);
    expect(ALLOWED_PROPOSAL_TRANSITIONS.COMPLETED).toEqual([]);
    expect(ALLOWED_PROPOSAL_TRANSITIONS.EXPIRED).toEqual([]);
  });
});
