// eslint-disable-next-line @typescript-eslint/no-require-imports
const lz4 = require('lz4js') as {
  compress: (input: Uint8Array) => Uint8Array;
  decompress: (input: Uint8Array) => Uint8Array;
};

export function compressJsonLz4(payload: unknown): string {
  const json = JSON.stringify(payload);
  const input = Buffer.from(json, 'utf8');
  const compressed = lz4.compress(input);
  return Buffer.from(compressed).toString('base64');
}

export function decompressJsonLz4<T = unknown>(base64: string): T {
  const input = Buffer.from(base64, 'base64');
  const decompressed = lz4.decompress(input);
  const json = Buffer.from(decompressed).toString('utf8');
  return JSON.parse(json) as T;
}
