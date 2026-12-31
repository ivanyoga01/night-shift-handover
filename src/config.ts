export interface AppConfig {
  trustProxyHops: number;
  rateLimit: { windowMs: number; max: number };
}
export interface Config extends AppConfig {
  port: number;
  modelTimeoutMs: number;
}

const whole = (env: NodeJS.ProcessEnv, name: string, fallback: number, min: number): number => {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  // The value is not repeated, because a secret pasted on the wrong line would end up in the logs.
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < min) throw new Error(`${name} must be a whole number of at least ${min}`);
  return Number(raw);
};

export const readConfig = (env: NodeJS.ProcessEnv): Config => ({
  port: whole(env, 'PORT', 3000, 0),
  // A count, never "true": trusting every hop would let a client choose its own address.
  trustProxyHops: whole(env, 'TRUST_PROXY_HOPS', 0, 0),
  modelTimeoutMs: whole(env, 'MODEL_TIMEOUT_MS', 30_000, 1),
  rateLimit: {
    windowMs: whole(env, 'RATE_LIMIT_WINDOW_MS', 60_000, 1),
    max: whole(env, 'RATE_LIMIT_MAX', 30, 0),
  },
});
