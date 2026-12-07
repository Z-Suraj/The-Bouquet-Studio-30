import crypto from 'crypto';
import {
  AdminPermission,
  AdminRole,
  hasAdminPermission,
  isTokenExpired,
  normalizeAdminRole,
  ROLE_LABELS,
} from './adminAuth';

export interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  auth_time?: number;
  user_id?: string;
  sub?: string;
  iat?: number;
  exp?: number;
  email?: string;
  email_verified?: boolean;
  role?: string;
  admin?: boolean;
  disabled?: boolean;
  name?: string;
  firebase?: {
    sign_in_provider?: string;
  };
  [key: string]: unknown;
}

export interface DecodedJwt {
  header: { alg?: string; kid?: string; typ?: string };
  payload: FirebaseJwtPayload;
  signingInput: string;
  signature: Buffer;
}

export function decodeJwtParts(token: string): DecodedJwt | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const [rawHeader, rawPayload, rawSig] = parts;
    const header = JSON.parse(Buffer.from(rawHeader, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
      typ?: string;
    };
    const payload = JSON.parse(Buffer.from(rawPayload, 'base64url').toString('utf8')) as FirebaseJwtPayload;
    const signature = Buffer.from(rawSig, 'base64url');
    return {
      header,
      payload,
      signingInput: `${rawHeader}.${rawPayload}`,
      signature,
    };
  } catch {
    return null;
  }
}

export function validateFirebaseJwtClaims(
  payload: FirebaseJwtPayload,
  projectId: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): { ok: true; uid: string } | { ok: false; code: string; error: string } {
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (!payload.aud || payload.aud !== projectId) {
    return { ok: false, code: 'INVALID_AUDIENCE', error: 'Authentication token audience mismatch.' };
  }
  if (!payload.iss || payload.iss !== expectedIssuer) {
    return { ok: false, code: 'INVALID_ISSUER', error: 'Authentication token issuer mismatch.' };
  }
  const uid = payload.sub || payload.user_id || '';
  if (!uid || typeof uid !== 'string' || uid.length > 128) {
    return { ok: false, code: 'INVALID_SUBJECT', error: 'Authentication token missing valid user ID.' };
  }
  if (typeof payload.exp !== 'number' || isTokenExpired(payload.exp, nowSeconds)) {
    return { ok: false, code: 'SESSION_EXPIRED', error: 'Your session has expired. Please sign in again.' };
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 300) {
    return { ok: false, code: 'INVALID_IAT', error: 'Authentication token issued-at timestamp is invalid.' };
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSeconds + 300) {
    return { ok: false, code: 'INVALID_AUTH_TIME', error: 'Authentication token auth_time is invalid.' };
  }
  if (payload.disabled === true) {
    return { ok: false, code: 'ACCOUNT_DISABLED', error: 'This administrator account has been disabled.' };
  }
  return { ok: true, uid };
}

export function verifyRs256JwtSignature(
  decoded: DecodedJwt,
  pemCertificate: string
): boolean {
  if (decoded.header.alg !== 'RS256') return false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(decoded.signingInput);
    verifier.end();
    return verifier.verify(pemCertificate, decoded.signature);
  } catch {
    return false;
  }
}

export interface AdminDocState {
  exists: boolean;
  active?: boolean;
  role?: string;
  displayName?: string;
  nickname?: string;
}

export interface ResolvedAdminAccess {
  authorized: boolean;
  statusCode: number;
  code?: string;
  error?: string;
  role?: AdminRole;
  roleLabel?: string;
  displayName?: string;
  nickname?: string;
  claimSource?: 'custom_claim' | 'firestore_registry' | 'env_allowlist';
}

export function resolveAdminAuthorization(params: {
  emailVerified: boolean;
  accountDisabled: boolean;
  email?: string;
  jwtClaims: FirebaseJwtPayload;
  adminDoc: AdminDocState;
  allowedEnvEmails: Set<string>;
  requiredPermission?: AdminPermission;
}): ResolvedAdminAccess {
  if (params.accountDisabled || params.jwtClaims.disabled === true) {
    return {
      authorized: false,
      statusCode: 403,
      code: 'ACCOUNT_DISABLED',
      error: 'This administrator account is currently disabled.',
    };
  }

  if (!params.emailVerified) {
    return {
      authorized: false,
      statusCode: 403,
      code: 'EMAIL_UNVERIFIED',
      error: 'Please verify your administrator email address before accessing Studio Admin.',
    };
  }

  if (params.adminDoc.exists && params.adminDoc.active === false) {
    return {
      authorized: false,
      statusCode: 403,
      code: 'ACCOUNT_DISABLED',
      error: 'Administrator access for this account has been deactivated by the studio owner.',
    };
  }

  let resolvedRole: AdminRole | null = null;
  let claimSource: ResolvedAdminAccess['claimSource'];

  // 1. Trusted server-assigned Firebase Custom Claims
  const claimRole = normalizeAdminRole(params.jwtClaims.role);
  if (claimRole) {
    resolvedRole = claimRole;
    claimSource = 'custom_claim';
  } else if (params.jwtClaims.admin === true) {
    resolvedRole = 'owner';
    claimSource = 'custom_claim';
  }

  // 2. Trusted Firestore /admins/{uid} registry (must be active === true)
  if (!resolvedRole && params.adminDoc.exists && params.adminDoc.active === true) {
    const docRole = normalizeAdminRole(params.adminDoc.role);
    if (docRole) {
      resolvedRole = docRole;
      claimSource = 'firestore_registry';
    }
  }

  // 3. Explicit server environment ADMIN_EMAILS allowlist (never hardcoded)
  const emailLower = (params.email || '').trim().toLowerCase();
  if (!resolvedRole && emailLower && params.allowedEnvEmails.has(emailLower)) {
    resolvedRole = 'owner';
    claimSource = 'env_allowlist';
  }

  if (!resolvedRole) {
    return {
      authorized: false,
      statusCode: 403,
      code: 'FORBIDDEN_NOT_ADMIN',
      error: 'Access denied. This account does not hold studio administrator privileges.',
    };
  }

  if (params.requiredPermission && !hasAdminPermission(resolvedRole, params.requiredPermission)) {
    return {
      authorized: false,
      statusCode: 403,
      code: 'INSUFFICIENT_PERMISSIONS',
      error: `Insufficient permissions for role "${ROLE_LABELS[resolvedRole]}".`,
      role: resolvedRole,
      roleLabel: ROLE_LABELS[resolvedRole],
    };
  }

  return {
    authorized: true,
    statusCode: 200,
    role: resolvedRole,
    roleLabel: ROLE_LABELS[resolvedRole],
    displayName: params.adminDoc.displayName || (typeof params.jwtClaims.name === 'string' ? params.jwtClaims.name : undefined),
    nickname: params.adminDoc.nickname,
    claimSource,
  };
}
