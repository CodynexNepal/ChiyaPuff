// eslint-disable-next-line @typescript-eslint/no-require-imports
const lz4 = require('lz4js') as {
  compress: (input: Uint8Array) => Uint8Array;
  decompress: (input: Uint8Array) => Uint8Array;
};

export function compressJsonLz4(payload: unknown): string {
  const input = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = lz4.compress(input);
  let binary = '';
  for (let i = 0; i < compressed.length; i++) {
    binary += String.fromCharCode(compressed[i]);
  }
  return btoa(binary);
}

export function decompressJsonLz4<T = unknown>(base64: string): T {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const decompressed = lz4.decompress(bytes);
  return JSON.parse(new TextDecoder().decode(decompressed)) as T;
}
