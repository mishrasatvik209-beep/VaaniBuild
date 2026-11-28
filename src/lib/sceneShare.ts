import { StudioSceneState } from '../types/studio';
import { DEFAULT_ATMOSPHERE } from './defaultScene';

const HASH_PREFIX = '#scene=';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSceneToHash(scene: StudioSceneState): string {
  const compact = JSON.stringify(scene);
  return `${HASH_PREFIX}${toBase64Url(compact)}`;
}

export function decodeSceneFromHash(hash: string): StudioSceneState | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  try {
    const encoded = hash.slice(HASH_PREFIX.length);
    if (!encoded) return null;
    const jsonStr = fromBase64Url(encoded);
    const parsed = JSON.parse(jsonStr) as Partial<StudioSceneState>;
    if (
      parsed &&
      typeof parsed.title === 'string' &&
      Array.isArray(parsed.elements) &&
      parsed.elements.length > 0
    ) {
      return {
        title: parsed.title,
        summary: parsed.summary || '',
        designLens: parsed.designLens || 'balanced',
        atmosphere: parsed.atmosphere || DEFAULT_ATMOSPHERE,
        elements: parsed.elements,
      };
    }
    return null;
  } catch {
    return null;
  }
}
