export function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise((r) => setTimeout(r, ms));
}

export const typingDelay = () => randomDelay(30, 120);
export const actionDelay = () => randomDelay(800, 2500);
export const scrollDelay = () => randomDelay(1500, 4000);
