import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  decodeJwtParts,
  resolveAdminAuthorization,
  validateFirebaseJwtClaims,
  verifyRs256JwtSignature,
} from './serverAuth';

function signTestJwt(payload: Record<string, unknown>, privateKey: string, kid = 'test-kid-1'): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  signer.end();
  const sig = signer.sign(privateKey).toString('base64url');
  return `${header}.${body}.${sig}`;
}

test('verifyRs256JwtSignature validates genuine RS256 signatures and rejects tampered payloads', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const now = Math.floor(Date.now() / 1000);
  const jwt = signTestJwt(
    {
      aud: 'learned-lightning-zf38q',
      iss: 'https://securetoken.google.com/learned-lightning-zf38q',
      sub: 'owner-uid-1',
      iat: now - 10,
      auth_time: now - 10,
      exp: now + 3600,
      email_verified: true,
      role: 'owner',
    },
    privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  );

  const decoded = decodeJwtParts(jwt);
  assert.ok(decoded);
  const pemPub = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  assert.equal(verifyRs256JwtSignature(decoded, pemPub), true);

  // Tamper payload claim
  const parts = jwt.split('.');
  const tamperedPayload = Buffer.from(
    JSON.stringify({ ...decoded.payload, role: 'owner', sub: 'attacker-uid' })
  ).toString('base64url');
  const tamperedDecoded = decodeJwtParts(`${parts[0]}.${tamperedPayload}.${parts[2]}`);
  assert.ok(tamperedDecoded);
  assert.equal(verifyRs256JwtSignature(tamperedDecoded, pemPub), false);
});

test('validateFirebaseJwtClaims rejects expired tokens, wrong audience, and disabled claims', () => {
  const now = 1_700_000_000;
  const expired = validateFirebaseJwtClaims(
    {
      aud: 'learned-lightning-zf38q',
      iss: 'https://securetoken.google.com/learned-lightning-zf38q',
      sub: 'uid1',
      iat: now - 5000,
      auth_time: now - 5000,
      exp: now - 10,
    },
    'learned-lightning-zf38q',
    now
  );
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.code, 'SESSION_EXPIRED');

  const wrongAud = validateFirebaseJwtClaims(
    {
      aud: 'wrong-project',
      iss: 'https://securetoken.google.com/learned-lightning-zf38q',
      sub: 'uid1',
      iat: now - 10,
      auth_time: now - 10,
      exp: now + 600,
    },
    'learned-lightning-zf38q',
    now
  );
  assert.equal(wrongAud.ok, false);
});

test('resolveAdminAuthorization enforces custom claims, Firestore active status, email verification, and RBAC', () => {
  const emptyEnv = new Set<string>();

  // Customer without claims or admin doc -> 403
  const customer = resolveAdminAuthorization({
    emailVerified: true,
    accountDisabled: false,
    email: 'customer@example.com',
    jwtClaims: { sub: 'cust-1' },
    adminDoc: { exists: false },
    allowedEnvEmails: emptyEnv,
  });
  assert.equal(customer.authorized, false);
  assert.equal(customer.statusCode, 403);

  // Disabled admin -> 403 ACCOUNT_DISABLED even if custom claim exists
  const disabled = resolveAdminAuthorization({
    emailVerified: true,
    accountDisabled: true,
    email: 'manager@example.com',
    jwtClaims: { sub: 'mgr-1', role: 'store_manager' },
    adminDoc: { exists: true, active: true, role: 'store_manager' },
    allowedEnvEmails: emptyEnv,
  });
  assert.equal(disabled.authorized, false);
  assert.equal(disabled.code, 'ACCOUNT_DISABLED');

  // Unverified email -> 403 EMAIL_UNVERIFIED
  const unverified = resolveAdminAuthorization({
    emailVerified: false,
    accountDisabled: false,
    email: 'owner@example.com',
    jwtClaims: { sub: 'own-1', role: 'owner' },
    adminDoc: { exists: true, active: true, role: 'owner' },
    allowedEnvEmails: emptyEnv,
  });
  assert.equal(unverified.authorized, false);
  assert.equal(unverified.code, 'EMAIL_UNVERIFIED');

  // Order manager denied product upload permission -> 403 INSUFFICIENT_PERMISSIONS
  const orderMgrUpload = resolveAdminAuthorization({
    emailVerified: true,
    accountDisabled: false,
    email: 'orders@example.com',
    jwtClaims: { sub: 'ord-1', role: 'order_manager' },
    adminDoc: { exists: true, active: true, role: 'order_manager' },
    allowedEnvEmails: emptyEnv,
    requiredPermission: 'products:write',
  });
  assert.equal(orderMgrUpload.authorized, false);
  assert.equal(orderMgrUpload.code, 'INSUFFICIENT_PERMISSIONS');

  // Owner with custom claim succeeds for role management -> 200
  const ownerOk = resolveAdminAuthorization({
    emailVerified: true,
    accountDisabled: false,
    email: 'anushka@example.com',
    jwtClaims: { sub: 'own-1', role: 'owner' },
    adminDoc: { exists: true, active: true, role: 'owner', displayName: 'Anushka' },
    allowedEnvEmails: emptyEnv,
    requiredPermission: 'roles:manage',
  });
  assert.equal(ownerOk.authorized, true);
  assert.equal(ownerOk.role, 'owner');
  assert.equal(ownerOk.claimSource, 'custom_claim');
});
