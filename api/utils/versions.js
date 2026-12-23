// "15.0.0-public-beta-1" -> { nums:[15,0,0], pre:'public-beta-1' }
export function parseVersion(text) {
  const match = String(text ?? '').trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[\s.-]*(.*))?$/i);
  if (!match) return { nums: [0, 0, 0], pre: String(text ?? '') };
  return { nums: [match[1], match[2], match[3]].map(n => Number(n || 0)), pre: match[4] || '' };
}

export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < 3; i += 1) if (x.nums[i] !== y.nums[i]) return x.nums[i] - y.nums[i];
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1; // la versión final va después de sus betas
  if (!y.pre) return -1;
  return x.pre.localeCompare(y.pre, 'en', { numeric: true });
}

export function isPrerelease(version, buildType = 'Release') {
  return Boolean(parseVersion(version).pre) || !/^release$/i.test(String(buildType || 'Release'));
}

export function safeToken(text) {
  return String(text).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/\.{2,}/g, '.').slice(0, 80);
}
