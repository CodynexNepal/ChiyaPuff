import { PresenceService } from '../src/modules/messaging/services/presence.service';

describe('PresenceService', () => {
  it('tracks multi-device online status and only goes OFFLINE on last disconnect', async () => {
    const presence = new PresenceService();

    const s1 = await presence.onSocketConnected('u-1', 'sock-1', 'conv-1');
    expect(s1.status).toBe('ONLINE');
    expect(s1.connectedSockets).toBe(1);
    expect(presence.isViewingConversation('u-1', 'conv-1')).toBe(true);

    const s2 = await presence.onSocketConnected('u-1', 'sock-2');
    expect(s2.status).toBe('ONLINE');
    expect(s2.connectedSockets).toBe(2);

    const d1 = await presence.onSocketDisconnected('u-1', 'sock-1');
    expect(d1.status).toBe('ONLINE');
    expect(d1.connectedSockets).toBe(1);

    const d2 = await presence.onSocketDisconnected('u-1', 'sock-2');
    expect(d2.status).toBe('OFFLINE');
    expect(d2.connectedSockets).toBe(0);
    expect(presence.isViewingConversation('u-1', 'conv-1')).toBe(false);
  });
});
