import { compressJsonLz4, decompressJsonLz4 } from '../src/common/utils/lz4.util';

describe('LZ4 JSON Compression', () => {
  it('compresses and decompresses JSON payloads accurately with size reduction', () => {
    const sample = {
      success: true,
      data: Array.from({ length: 20 }).map((_, idx) => ({
        id: `user-${idx}`,
        fullName: 'Aarav Sharma',
        city: 'Kathmandu',
        profession: 'Software Engineer & Founder',
        bio: 'Building scalable fintech and developer tools in South Asia.',
        skills: ['TypeScript', 'React Native', 'NestJS', 'PostgreSQL'],
      })),
    };

    const rawBytes = Buffer.byteLength(JSON.stringify(sample), 'utf8');
    const compressed = compressJsonLz4(sample);
    const decoded = decompressJsonLz4<typeof sample>(compressed);

    expect(decoded).toEqual(sample);
    expect(compressed.length).toBeLessThan(rawBytes);
  });
});
