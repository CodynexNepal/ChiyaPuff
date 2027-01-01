import { compressJsonLz4, decompressJsonLz4 } from '../utils/lz4';
import { useRealtimeStore } from '../store/realtimeStore';

describe('lz4 payload helpers', () => {
  it('round-trips JSON payloads losslessly', () => {
    const sample = {
      id: 'user-1',
      name: 'Cup of Tea Builder',
      skills: ['TypeScript', 'React Native', 'NestJS'],
      nested: { count: 3, active: true },
    };

    const compressed = compressJsonLz4(sample);
    expect(typeof compressed).toBe('string');
    expect(compressed.length).toBeGreaterThan(0);

    const restored = decompressJsonLz4<typeof sample>(compressed);
    expect(restored).toEqual(sample);
  });
});

describe('useRealtimeStore', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('increments topic versions and clears live toast', () => {
    const before = useRealtimeStore.getState().versions.discover;
    useRealtimeStore.getState().bumpTopic('discover');
    expect(useRealtimeStore.getState().versions.discover).toBe(before + 1);

    useRealtimeStore.getState().showToast(
      { title: 'New Tea Proposal', body: 'Meet at 4 PM' },
      false,
    );
    expect(useRealtimeStore.getState().liveToast?.title).toBe('New Tea Proposal');

    useRealtimeStore.getState().clearToast();
    expect(useRealtimeStore.getState().liveToast).toBeNull();
  });
});
