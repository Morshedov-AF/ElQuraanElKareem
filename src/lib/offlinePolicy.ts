export type PlayPolicy = 'auto' | 'online' | 'offline';

export function toOfflinePolicy(policy: PlayPolicy, online: boolean): PlayPolicy {
  if (!online && (policy === 'auto' || policy === 'online')) return 'offline';
  return policy;
}
