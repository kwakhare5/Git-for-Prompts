import { lookup } from 'dns/promises';
import { isIP } from 'net';

export interface SsrfValidationResult {
  valid: boolean;
  reason?: string;
  resolvedIps?: string[];
  pinnedUrl?: string;
}

/**
 * Expands a valid IPv6 literal into eight lowercase hex groups.
 * Returns null when the literal cannot be parsed unambiguously.
 */
function expandIpv6(ip: string): string[] | null {
  let text = ip.toLowerCase();

  // Fold an embedded dotted IPv4 tail (::ffff:127.0.0.1) into two hex groups
  const lastColon = text.lastIndexOf(':');
  const tail = text.substring(lastColon + 1);
  if (tail.includes('.')) {
    const octets = tail.split('.').map(Number);
    if (octets.length !== 4 || octets.some((o) => isNaN(o) || o < 0 || o > 255)) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    text = `${text.substring(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonIndex = text.indexOf('::');
  const headPart = doubleColonIndex === -1 ? text : text.substring(0, doubleColonIndex);
  const tailPart = doubleColonIndex === -1 ? '' : text.substring(doubleColonIndex + 2);
  const headGroups = headPart ? headPart.split(':') : [];
  const tailGroups = tailPart ? tailPart.split(':') : [];

  let groups: string[];
  if (doubleColonIndex === -1) {
    groups = headGroups;
  } else {
    const missing = 8 - headGroups.length - tailGroups.length;
    if (missing < 0) return null;
    groups = [...headGroups, ...Array<string>(missing).fill('0'), ...tailGroups];
  }

  if (groups.length !== 8) return null;
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups;
}

/**
 * Returns the IPv4 address embedded in an IPv4-mapped IPv6 literal
 * (::ffff:a.b.c.d in any zero-expanded, hex, or dotted form), else null.
 */
function extractMappedIpv4(ip: string): string | null {
  const groups = expandIpv6(ip);
  if (!groups) return null;
  const isMapped =
    groups.slice(0, 5).every((g) => parseInt(g, 16) === 0) && parseInt(groups[5], 16) === 0xffff;
  if (!isMapped) return null;

  const hi = parseInt(groups[6], 16);
  const lo = parseInt(groups[7], 16);
  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}

/**
 * Checks if a string or IPv4/IPv6 address falls into private, loopback, link-local,
 * multicast, cloud metadata, or reserved IP ranges.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  let normalizedIp = ip.trim().replace(/^\[|\]$/g, '');

  // Normalize every IPv4-mapped IPv6 form (::ffff:127.0.0.1, 0:0:0:0:0:ffff:7f00:1,
  // 0000:0000:0000:0000:0000:FFFF:A9FE:A9FE) to plain IPv4 before classification.
  if (isIP(normalizedIp) === 6) {
    const mapped = extractMappedIpv4(normalizedIp);
    if (mapped) normalizedIp = mapped;
  }

  // Handle IPv4
  if (isIP(normalizedIp) === 4) {
    const parts = normalizedIp.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
      return true; // Malformed IPv4
    }

    const [a, b, c] = parts;

    // 0.0.0.0/8 (Current network / "this" network)
    if (a === 0) return true;

    // 127.0.0.0/8 (Loopback)
    if (a === 127) return true;

    // 10.0.0.0/8 (Private RFC1918)
    if (a === 10) return true;

    // 172.16.0.0/12 (Private RFC1918)
    if (a === 172 && b >= 16 && b <= 31) return true;

    // 192.168.0.0/16 (Private RFC1918)
    if (a === 192 && b === 168) return true;

    // 169.254.0.0/16 (Link-Local & Cloud Metadata 169.254.169.254)
    if (a === 169 && b === 254) return true;

    // 100.64.0.0/10 (Carrier-grade NAT)
    if (a === 100 && b >= 64 && b <= 127) return true;

    // 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 (TEST-NET-1, TEST-NET-2, TEST-NET-3)
    if (a === 192 && b === 0 && c === 2) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;

    // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved)
    if (a >= 224) return true;

    return false;
  }

  // Handle IPv6
  if (isIP(normalizedIp) === 6) {
    const lower = normalizedIp.toLowerCase();

    // Loopback ::1 or ::
    if (lower === '::1' || lower === '::' || lower === '0:0:0:0:0:0:0:1' || lower === '0:0:0:0:0:0:0:0') {
      return true;
    }

    // Unique Local Unicast fc00::/7 (fc00:: and fd00::)
    if (lower.startsWith('fc') || lower.startsWith('fd')) {
      return true;
    }

    // Link-Local fe80::/10 (fe8, fe9, fea, feb)
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }

    // Multicast ff00::/8
    if (lower.startsWith('ff')) {
      return true;
    }

    return false;
  }

  // Any unrecognized IP string is treated as unsafe
  return true;
}

export type DnsLookupFn = (
  hostname: string,
  options: { all: boolean }
) => Promise<{ address: string; family: number }[]>;

/**
 * Validates a target URL against SSRF vulnerabilities:
 * 1. Scheme must be HTTPS (`https:`)
 * 2. Port must be default 443 (or omit)
 * 3. Username/Password credentials forbidden (`https://user:pass@host`)
 * 4. Hostname resolved via DNS; ALL resolved IPs must be public (non-RFC1918, non-loopback, non-metadata)
 * 5. Returns pinned URL targeting resolved IP address to prevent DNS rebinding TOCTOU attacks.
 */
export async function validateWebhookUrl(
  inputUrl: string,
  dnsResolver: DnsLookupFn = lookup as unknown as DnsLookupFn
): Promise<SsrfValidationResult> {
  let parsed: URL;
  try {
    parsed = new URL(inputUrl);
  } catch {
    return { valid: false, reason: 'Malformed URL' };
  }

  // 1. Enforce HTTPS
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only HTTPS URLs are allowed for webhooks' };
  }

  // 2. Reject credentials in URL
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs containing embedded credentials are not allowed' };
  }

  // 3. Restrict port to 443
  if (parsed.port && parsed.port !== '443') {
    return { valid: false, reason: `Port ${parsed.port} is not allowed. Webhooks must use port 443.` };
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, ''); // strip brackets from IPv6

  // Direct IP check (e.g. https://127.0.0.1 or https://169.254.169.254)
  if (isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      return { valid: false, reason: `Direct connection to private/reserved IP ${hostname} is blocked` };
    }
    return { valid: true, resolvedIps: [hostname], pinnedUrl: parsed.toString() };
  }

  // 4. DNS Resolution & IP classification check
  try {
    const addresses = await dnsResolver(hostname, { all: true });
    if (!addresses || addresses.length === 0) {
      return { valid: false, reason: 'DNS resolution returned no addresses' };
    }

    const resolvedIps = addresses.map((a) => a.address);

    // Verify EVERY resolved IP address is public
    for (const ip of resolvedIps) {
      if (isPrivateOrReservedIp(ip)) {
        return {
          valid: false,
          reason: `Domain ${hostname} resolved to private/reserved IP ${ip}`,
          resolvedIps,
        };
      }
    }

    // 5. DNS Rebinding TOCTOU Defense:
    // Pin the URL directly to the first validated IP address while preserving hostname in Host header
    const targetIp = resolvedIps[0];
    const isV6 = isIP(targetIp) === 6;
    const formattedIpHost = isV6 ? `[${targetIp}]` : targetIp;

    const pinnedUrl = new URL(parsed.toString());
    pinnedUrl.hostname = formattedIpHost;

    return {
      valid: true,
      resolvedIps,
      pinnedUrl: pinnedUrl.toString(),
    };
  } catch (err) {
    return { valid: false, reason: `DNS resolution failed: ${String(err)}` };
  }
}

