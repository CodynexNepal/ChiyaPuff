import React from 'react';

export function ChiyaLogo({ size = 32 }: { size?: number }) {
  return (
    <img
      src="/logo.png"
      alt="Chiya Puff logo"
      width={size}
      height={size}
      className="rounded-lg border border-border object-cover shrink-0"
      style={{ width: size, height: size }}
    />
  );
}
