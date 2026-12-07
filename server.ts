import 'dotenv/config';
import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import QRCode from 'qrcode';
import { fileURLToPath } from 'url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import {
  ADMIN_ORDER_STATUSES,
  AdminPermission,
  AdminRole,
  hasAdminPermission,
  normalizeAdminRole,
} from './src/utils/adminAuth';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS, SHOP_COLLECTIONS } from './src/data/catalog';
import { OrderRecord, OrderStatus, Product, StoreSettingsRecord } from './src/types/store';
import { generateOrderCode, sanitizeText, validateCheckoutForm } from './src/utils/commerce';
import { buildUpiPaymentUri, isValidUpiId, isValidUtrReference } from './src/utils/upi';
import { buildWhatsAppClickToChatUrl, OFFICIAL_WHATSAPP_NUMBER } from './src/utils/whatsapp';
import {
  appendServerAuditLog,
  buildOrderNotificationSummary,
  dispatchWhatsAppNotification,
  findOrderRecord,
  getPublicStoreConfig,
  loadStudioDb,
  PRIVATE_TEST_PRODUCT_ID,
  saveStudioDb,
} from './server-store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Also load .env.local if present (without overriding existing process.env or .env secrets)
dotenv.config({ path: path.resolve(__dirname, '.env.local'), override: false });

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseConfig;
    if (!parsed.projectId || !parsed.apiKey || parsed.projectId === 'remixed-project-id') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const BOOTSTRAPPED_ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

// Single-owner password hash (derived from ADMIN_SECRET_PASSWORD or ADMIN_SECRET_PASSWORD_HASH; never hardcoded or exposed)
let adminPasswordHash: string | null = (() => {
  const preHashed = (process.env.ADMIN_SECRET_PASSWORD_HASH || '').trim();
  if (preHashed && /^\$2[aby]\$\d{2}\$/.test(preHashed)) {
    return preHashed;
  }
  const rawSecret = process.env.ADMIN_SECRET_PASSWORD || '';
  if (rawSecret.length >= 6) {
    return bcrypt.hashSync(rawSecret, 12);
  }
  return null;
})();

const SESSION_COOKIE_NAME = 'tbs30_admin_session';
const CSRF_COOKIE_NAME = 'tbs30_csrf_token';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const MAX_LOGIN_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const COOLDOWN_MS = 15 * 60 * 1000;

interface ServerAdminSession {
  sessionId: string;
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  idToken: string;
  refreshToken: string;
  csrfToken: string;
  createdAt: number;
  expiresAt: number;
}

const activeSessions = new Map<string, ServerAdminSession>();
const loginAttempts = new Map<
  string,
  { count: number; firstAttemptAt: number; lockedUntil: number }
>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('base64url');
  return `${sessionId}.${sig}`;
}

function verifySignedSessionId(rawCookie: string | undefined): string | null {
  if (!rawCookie) return null;
  const dotIdx = rawCookie.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = rawCookie.slice(0, dotIdx);
  const sig = rawCookie.slice(dotIdx + 1);
  if (!sessionId || !sig) return null;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return sessionId;
}

function isHttpsRequest(req: Request): boolean {
  return Boolean(
    isProduction ||
      req.secure ||
      String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https'
  );
}

function setSessionCookies(req: Request, res: Response, session: ServerAdminSession) {
  const secureAttr = isHttpsRequest(req) ? '; Secure' : '';
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      signSessionId(session.sessionId)
    )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secureAttr}`,
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(
      session.csrfToken
    )}; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secureAttr}`,
  ]);
}

function clearSessionCookies(req: Request, res: Response) {
  const secureAttr = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`,
    `${CSRF_COOKIE_NAME}=; Path=/; SameSite=Lax; Max-Age=0${secureAttr}`,
  ]);
}

function getClientIp(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.ip || req.socket.remoteAddress || 'unknown';
}

interface VerifiedAdmin {
  uid: string;
  email: string;
  displayName?: string;
  emailVerified: boolean;
  role: AdminRole;
  active: boolean;
}

interface AdminVerificationResult {
  admin?: VerifiedAdmin;
  statusCode: number;
  code: string;
  error?: string;
}

function parseFirestoreString(field: unknown): string | undefined {
  if (field && typeof field === 'object' && 'stringValue' in field) {
    const val = (field as { stringValue?: unknown }).stringValue;
    return typeof val === 'string' ? val : undefined;
  }
  return undefined;
}

function parseFirestoreBool(field: unknown): boolean | undefined {
  if (field && typeof field === 'object' && 'booleanValue' in field) {
    const val = (field as { booleanValue?: unknown }).booleanValue;
    return typeof val === 'boolean' ? val : undefined;
  }
  return undefined;
}

async function verifyFirebaseAdminToken(idToken: string): Promise<AdminVerificationResult> {
  const fbConfig = loadFirebaseConfig();
  if (!fbConfig) {
    return {
      statusCode: 503,
      code: 'FIREBASE_UNCONFIGURED',
      error: 'Firebase Authentication is not configured on this server.',
    };
  }

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!response.ok) {
      return {
        statusCode: 401,
        code: 'TOKEN_EXPIRED',
        error: 'Session token is invalid or expired. Please sign in again.',
      };
    }

    const data = (await response.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
        disabled?: boolean;
        customAttributes?: string;
      }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user.email) {
      return {
        statusCode: 401,
        code: 'INVALID_USER',
        error: 'Unable to verify Firebase user identity.',
      };
    }

    if (user.disabled === true) {
      return {
        statusCode: 403,
        code: 'ACCOUNT_DISABLED',
        error: 'This administrator account has been disabled.',
      };
    }

    const emailLower = user.email.toLowerCase();
    const isBootstrapped = BOOTSTRAPPED_ADMIN_EMAILS.has(emailLower) && user.emailVerified === true;

    let resolvedRole: AdminRole | null = isBootstrapped ? 'owner' : null;
    let resolvedActive = isBootstrapped;
    let resolvedDisplayName = user.displayName;

    // Inspect custom claims if present
    if (user.customAttributes) {
      try {
        const claims = JSON.parse(user.customAttributes) as Record<string, unknown>;
        const claimRole = normalizeAdminRole(claims.role || (claims.admin === true ? 'owner' : null));
        if (claimRole && user.emailVerified === true) {
          resolvedRole = claimRole;
          resolvedActive = true;
        }
      } catch {
        // Ignore malformed customAttributes
      }
    }

    // Check Firestore /admins/{uid} using caller's own ID token (works cleanly on Starter Tier)
    const dbId = fbConfig.firestoreDatabaseId || '(default)';
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(user.localId)}`;

    try {
      const adminDocRes = await fetch(docUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (adminDocRes.ok) {
        const docBody = (await adminDocRes.json()) as {
          fields?: Record<string, unknown>;
        };
        const fields = docBody.fields || {};
        const docRole = normalizeAdminRole(parseFirestoreString(fields.role));
        const docActive = parseFirestoreBool(fields.active);
        const docName = parseFirestoreString(fields.displayName);

        if (docName) resolvedDisplayName = docName;
        if (docActive === false) {
          return {
            statusCode: 403,
            code: 'ACCOUNT_DISABLED',
            error: 'This administrator account has been deactivated by the studio owner.',
          };
        }
        if (docRole && user.emailVerified === true) {
          resolvedRole = docRole;
          resolvedActive = true;
        }
      }
    } catch {
      // Fall through to bootstrapped/claim checks
    }

    if (!resolvedRole || !resolvedActive) {
      return {
        statusCode: 403,
        code: 'UNAUTHORIZED_ADMIN',
        error: 'This account does not have authorized studio administrator privileges.',
      };
    }

    return {
      statusCode: 200,
      code: 'AUTHORIZED',
      admin: {
        uid: user.localId,
        email: user.email,
        displayName: resolvedDisplayName || 'Anushka',
        emailVerified: Boolean(user.emailVerified),
        role: resolvedRole,
        active: true,
      },
    };
  } catch {
    return {
      statusCode: 503,
      code: 'AUTH_SERVICE_UNREACHABLE',
      error: 'Unable to reach Firebase Authentication verification service.',
    };
  }
}

interface AuthedRequest extends Request {
  adminUser?: VerifiedAdmin;
  adminSession?: ServerAdminSession;
}

function requireAdminPermission(permission?: AdminPermission) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken || idToken.length > 4096) {
        res.status(401).json({
          authorized: false,
          code: 'INVALID_TOKEN',
          error: 'Invalid authentication token.',
        });
        return;
      }

      const result = await verifyFirebaseAdminToken(idToken);
      if (!result.admin) {
        res.status(result.statusCode).json({
          authorized: false,
          code: result.code,
          error: result.error || 'Administrator authorization denied.',
        });
        return;
      }

      if (permission && !hasAdminPermission(result.admin.role, permission)) {
        res.status(403).json({
          authorized: false,
          code: 'INSUFFICIENT_ROLE',
          error: `Role "${result.admin.role}" does not have permission "${permission}".`,
        });
        return;
      }

      req.adminUser = result.admin;
      next();
      return;
    }

    // Fallback: HttpOnly signed session cookie + CSRF validation on state-changing requests
    const cookies = parseCookies(req.headers.cookie);
    const sessionId = verifySignedSessionId(cookies[SESSION_COOKIE_NAME]);
    const session = sessionId ? activeSessions.get(sessionId) : undefined;

    if (!session) {
      res.status(401).json({
        authorized: false,
        code: 'MISSING_TOKEN',
        error: 'Authentication required.',
      });
      return;
    }

    if (Date.now() >= session.expiresAt) {
      activeSessions.delete(session.sessionId);
      clearSessionCookies(req, res);
      res.status(401).json({
        authorized: false,
        code: 'TOKEN_EXPIRED',
        error: 'Your studio session has expired. Please unlock again.',
      });
      return;
    }

    const isStateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
    if (isStateChanging) {
      const csrfHeader = String(req.headers['x-csrf-token'] || '').trim();
      const csrfCookie = String(cookies[CSRF_COOKIE_NAME] || '').trim();
      if (!csrfHeader || !csrfCookie || csrfHeader !== session.csrfToken || csrfCookie !== session.csrfToken) {
        res.status(403).json({
          authorized: false,
          code: 'CSRF_INVALID',
          error: 'Invalid or missing CSRF security token.',
        });
        return;
      }
    }

    if (permission && !hasAdminPermission(session.role, permission)) {
      res.status(403).json({
        authorized: false,
        code: 'INSUFFICIENT_ROLE',
        error: `Role "${session.role}" does not have permission "${permission}".`,
      });
      return;
    }

    req.adminSession = session;
    req.adminUser = {
      uid: session.uid,
      email: session.email,
      displayName: session.displayName,
      emailVerified: true,
      role: session.role,
      active: true,
    };
    next();
  };
}

// Validate PNG / JPEG / WebP binary magic bytes to prevent spoofed file uploads
function hasValidImageSignature(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 12) return false;
  if (mimetype === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimetype === 'image/jpeg' || mimetype === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, JPEG, PNG, and WebP images are permitted.'));
    }
  },
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  const uploadsDir = path.resolve(__dirname, 'public', 'uploads');
  const catalogAssetsDir = path.resolve(__dirname, 'public', 'assets', 'aistudio');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // Serve uploaded product photographs cleanly (no directory listing)
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', index: false }));

  // Public health check (performs real Firebase Admin SDK Firestore probe; never hardcoded)
  app.get('/api/health', async (_req, res) => {
    const fbConfig = loadFirebaseConfig();
    const sa = loadServiceAccount();
    const projectId = sa?.project_id || fbConfig?.projectId || null;
    const databaseId = sa?.project_id ? '(default)' : fbConfig?.firestoreDatabaseId || '(default)';

    let firestoreConnected = false;
    let firestoreError: string | null = null;

    if (!sa) {
      firestoreError =
        'Service account credentials not found (GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON).';
    } else if (!projectId) {
      firestoreError = 'Firebase projectId is not configured.';
    } else {
      try {
        const adminDb = getAdminFirestore();
        if (!adminDb) {
          firestoreError = 'Firebase Admin Firestore failed to initialize.';
        } else {
          await adminDb.collection('products').limit(1).get();
          firestoreConnected = true;
        }
      } catch (err) {
        firestoreError = err instanceof Error ? err.message : 'Unable to reach Firestore.';
      }
    }

    res.json({
      status: 'ok',
      brand: 'The Bouquet Studio 30',
      firebaseConfigured: Boolean(fbConfig || sa),
      firebaseProjectId: projectId,
      firestoreDatabaseId: databaseId,
      serviceAccountPresent: Boolean(sa),
      firestoreConnected,
      firestoreWriteReady: firestoreConnected,
      firestoreError,
      databaseMode: firestoreConnected ? 'firestore+local-studio-db' : 'local-studio-db',
    });
  });

  // Server-verified administrator session verification
  app.post('/api/admin/verify-session', requireAdminPermission(), (req: AuthedRequest, res: Response) => {
    res.json({
      authorized: true,
      admin: {
        uid: req.adminUser?.uid,
        email: req.adminUser?.email,
        displayName: req.adminUser?.displayName,
        role: req.adminUser?.role,
        active: req.adminUser?.active,
      },
    });
  });

  // Public check of whether server-side ADMIN_SECRET_PASSWORD & Firebase are configured (never leaks secrets)
  app.get('/api/admin/owner-status', (_req: Request, res: Response) => {
    const fbConfig = loadFirebaseConfig();
    res.json({
      firebaseConfigured: Boolean(fbConfig),
      passwordConfigured: Boolean(adminPasswordHash),
      ownerConfigured: Boolean(adminPasswordHash),
    });
  });

  // Password-only owner login (bcrypt-verified against ADMIN_SECRET_PASSWORD, rate-limited, HttpOnly cookie + CSRF)
  app.post('/api/admin/owner-login', async (req: Request, res: Response) => {
    if (!adminPasswordHash) {
      res.status(503).json({
        authorized: false,
        code: 'ADMIN_PASSWORD_NOT_CONFIGURED',
        error:
          'Server configuration required: ADMIN_SECRET_PASSWORD is not configured in the server environment.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const now = Date.now();
    const record = loginAttempts.get(clientIp);
    if (record && record.lockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.lockedUntil - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        authorized: false,
        code: 'RATE_LIMITED',
        retryAfterSeconds,
        error: `Too many incorrect password attempts. Please wait ${Math.ceil(
          retryAfterSeconds / 60
        )} minute(s) before trying again.`,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({
        authorized: false,
        code: 'INVALID_INPUT',
        error: 'Please enter your studio password.',
      });
      return;
    }

    const isMatch = await bcrypt.compare(password, adminPasswordHash);
    if (!isMatch) {
      const current =
        record && now - record.firstAttemptAt < ATTEMPT_WINDOW_MS
          ? record
          : { count: 0, firstAttemptAt: now, lockedUntil: 0 };
      current.count += 1;
      if (current.count >= MAX_LOGIN_ATTEMPTS) {
        current.lockedUntil = now + COOLDOWN_MS;
      }
      loginAttempts.set(clientIp, current);

      if (current.lockedUntil > now) {
        const retryAfterSeconds = Math.ceil(COOLDOWN_MS / 1000);
        res.setHeader('Retry-After', String(retryAfterSeconds));
        res.status(429).json({
          authorized: false,
          code: 'RATE_LIMITED',
          retryAfterSeconds,
          error:
            'Too many incorrect password attempts. Studio access is temporarily paused for 15 minutes.',
        });
        return;
      }

      res.status(401).json({
        authorized: false,
        code: 'INVALID_PASSWORD',
        error: 'Incorrect password. Access denied.',
      });
      return;
    }

    loginAttempts.delete(clientIp);

    const sessionId = crypto.randomBytes(24).toString('hex');
    const csrfToken = crypto.randomBytes(24).toString('hex');
    const session: ServerAdminSession = {
      sessionId,
      uid: 'owner-anushka',
      email: 'owner@thebouquetstudio30.local',
      displayName: 'Anushka (Gulu)',
      role: 'owner',
      idToken: '',
      refreshToken: '',
      csrfToken,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    activeSessions.set(sessionId, session);
    setSessionCookies(req, res, session);

    res.json({
      authorized: true,
      csrfToken,
      sessionExpiresAt: session.expiresAt,
      admin: {
        uid: session.uid,
        email: session.email,
        displayName: session.displayName,
        role: session.role,
        active: true,
      },
    });
  });

  // Restore/validate active HttpOnly cookie session
  app.get('/api/admin/session', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const sessionId = verifySignedSessionId(cookies[SESSION_COOKIE_NAME]);
    const session = sessionId ? activeSessions.get(sessionId) : undefined;

    if (!session) {
      res.status(401).json({ authorized: false, code: 'UNAUTHENTICATED' });
      return;
    }

    if (Date.now() >= session.expiresAt) {
      activeSessions.delete(session.sessionId);
      clearSessionCookies(req, res);
      res.status(401).json({
        authorized: false,
        code: 'TOKEN_EXPIRED',
        error: 'Your studio session has expired. Please unlock again.',
      });
      return;
    }

    const activeCountForUser = Array.from(activeSessions.values()).filter(
      (s) => s.uid === session.uid && s.expiresAt > Date.now()
    ).length;

    res.json({
      authorized: true,
      csrfToken: session.csrfToken,
      sessionExpiresAt: session.expiresAt,
      activeSessionCount: activeCountForUser,
      admin: {
        uid: session.uid,
        email: session.email,
        displayName: session.displayName,
        role: session.role,
        active: true,
      },
    });
  });

  // Secure logout (revokes current session + clears HttpOnly cookie)
  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const sessionId = verifySignedSessionId(cookies[SESSION_COOKIE_NAME]);
    if (sessionId) {
      const session = activeSessions.get(sessionId);
      const csrfHeader = String(req.headers['x-csrf-token'] || '').trim();
      if (session && (!csrfHeader || csrfHeader === session.csrfToken)) {
        activeSessions.delete(sessionId);
      }
    }
    clearSessionCookies(req, res);
    res.json({ ok: true });
  });

  // Revoke all active owner sessions
  app.post(
    '/api/admin/revoke-sessions',
    requireAdminPermission('settings:write'),
    (req: AuthedRequest, res: Response) => {
      const uid = req.adminUser?.uid;
      let revoked = 0;
      if (uid) {
        for (const [sid, s] of activeSessions.entries()) {
          if (s.uid === uid) {
            activeSessions.delete(sid);
            revoked += 1;
          }
        }
      }
      clearSessionCookies(req, res);
      res.json({ ok: true, revoked });
    }
  );

  // Secure owner password change (verifies current password via bcrypt, updates active hash & rotates session)
  app.post(
    '/api/admin/change-password',
    requireAdminPermission('settings:write'),
    async (req: AuthedRequest, res: Response) => {
      if (!adminPasswordHash) {
        res.status(503).json({ error: 'ADMIN_SECRET_PASSWORD is not configured on the server.' });
        return;
      }

      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword || !newPassword || newPassword.length < 8) {
        res.status(400).json({
          error: 'Current password and a new password (minimum 8 characters) are required.',
        });
        return;
      }

      const validCurrent = await bcrypt.compare(currentPassword, adminPasswordHash);
      if (!validCurrent) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      adminPasswordHash = await bcrypt.hash(newPassword, 12);

      if (req.adminSession) {
        const currentSid = req.adminSession.sessionId;
        for (const [sid, s] of activeSessions.entries()) {
          if (s.uid === req.adminSession.uid && sid !== currentSid) {
            activeSessions.delete(sid);
          }
        }
        req.adminSession.csrfToken = crypto.randomBytes(24).toString('hex');
        setSessionCookies(req, res, req.adminSession);
        res.json({
          ok: true,
          csrfToken: req.adminSession.csrfToken,
          message:
            'Studio password updated for this session. Remember to update ADMIN_SECRET_PASSWORD in your environment before restarting.',
        });
        return;
      }

      res.json({ ok: true, message: 'Studio password updated successfully.' });
    }
  );

interface ServiceAccountCreds {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

let cachedAdminDb: Firestore | null = null;

function loadServiceAccount(): ServiceAccountCreds | null {
  try {
    const inlineJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
    if (inlineJson) {
      const parsed = JSON.parse(inlineJson) as ServiceAccountCreds;
      if (parsed.client_email && parsed.private_key) return parsed;
    }
    const credPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
    if (credPath) {
      const resolved = path.isAbsolute(credPath) ? credPath : path.resolve(__dirname, credPath);
      if (fs.existsSync(resolved)) {
        const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as ServiceAccountCreds;
        if (parsed.client_email && parsed.private_key) return parsed;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function getAdminFirestore(): Firestore | null {
  if (cachedAdminDb) return cachedAdminDb;
  const sa = loadServiceAccount();
  if (!sa) return null;
  const fbConfig = loadFirebaseConfig();
  const projectId = sa.project_id || fbConfig?.projectId || 'the-bouquet-studio-30';
  const appName = `tbs30-admin-${projectId}`;
  const existing = getApps().find((a) => a.name === appName);
  const adminApp =
    existing ||
    initializeApp(
      {
        credential: cert({
          projectId,
          clientEmail: sa.client_email,
          privateKey: sa.private_key,
        }),
        projectId,
      },
      appName
    );
  cachedAdminDb = getFirestore(adminApp);
  return cachedAdminDb;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

async function migrateStudioDataToFirestore(adminDb: Firestore) {
  const dbState = loadStudioDb();
  let migratedProducts = 0;
  let migratedOrders = 0;
  let migratedCategories = 0;

  // 1. Migrate all 22 INITIAL_PRODUCTS + any non-test local products (preserve IDs, prices, images)
  const productsById = new Map<string, Product>(INITIAL_PRODUCTS.map((p) => [p.id, p]));
  for (const localProd of Object.values(dbState.products || {})) {
    if (!localProd.isPrivateTest && localProd.id !== PRIVATE_TEST_PRODUCT_ID) {
      productsById.set(localProd.id, localProd);
    }
  }
  for (const product of productsById.values()) {
    await adminDb
      .collection('products')
      .doc(product.id)
      .set(stripUndefined({ ...product, updatedAt: product.updatedAt || new Date().toISOString() }), {
        merge: true,
      });
    migratedProducts += 1;
  }

  // 2. Migrate categories & collections
  for (const cat of INITIAL_CATEGORIES) {
    await adminDb
      .collection('categories')
      .doc(cat.id)
      .set(stripUndefined({ ...cat }), { merge: true });
    migratedCategories += 1;
  }
  for (const col of SHOP_COLLECTIONS) {
    await adminDb
      .collection('collections')
      .doc(col.id)
      .set(stripUndefined({ ...col }), { merge: true });
  }

  // 3. Migrate business & payment settings
  await adminDb
    .collection('settings')
    .doc('public')
    .set(stripUndefined({ ...dbState.settings }), { merge: true });

  // 4. Migrate existing real orders and demo orders separately
  let migratedDemoOrders = 0;
  for (const order of Object.values(dbState.orders || {})) {
    await adminDb
      .collection('orders')
      .doc(order.orderNumber)
      .set(stripUndefined({ ...order }), { merge: true });
    migratedOrders += 1;
  }
  for (const demoOrder of Object.values(dbState.demoOrders || {})) {
    await adminDb
      .collection('demoOrders')
      .doc(demoOrder.orderNumber)
      .set(stripUndefined({ ...demoOrder }), { merge: true });
    migratedDemoOrders += 1;
  }

  // 5. Migrate audit logs (idempotent by log.id)
  let migratedAuditLogs = 0;
  for (const log of dbState.auditLogs || []) {
    if (log.id) {
      await adminDb
        .collection('auditLogs')
        .doc(log.id)
        .set(stripUndefined({ ...log }), { merge: true });
      migratedAuditLogs += 1;
    }
  }

  return {
    migratedProducts,
    migratedCategories,
    migratedCollections: SHOP_COLLECTIONS.length,
    migratedOrders,
    migratedDemoOrders,
    migratedAuditLogs,
  };
}

  // Protected system status report for Admin Dashboard & Media/Payments pages
  app.get(
    '/api/admin/status',
    requireAdminPermission('dashboard:view'),
    async (_req: AuthedRequest, res: Response) => {
      const fbConfig = loadFirebaseConfig();
      const sa = loadServiceAccount();
      const adminDb = getAdminFirestore();
      let firestoreConnected = false;
      let firestoreError: string | null = null;
      if (adminDb) {
        try {
          await adminDb.collection('products').limit(1).get();
          firestoreConnected = true;
        } catch (err) {
          firestoreError = err instanceof Error ? err.message : 'Unable to reach Cloud Firestore.';
        }
      }
      res.json({
        firebaseConfigured: Boolean(fbConfig || sa),
        firestoreWriteReady: firestoreConnected,
        firestoreNote: firestoreConnected
          ? `Cloud Firestore (${sa?.project_id || fbConfig?.projectId} / (default)) persistence is active.`
          : firestoreError ||
            'Cloud Firestore server writes require valid GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON.',
        projectId: sa?.project_id || fbConfig?.projectId || null,
        databaseId: '(default)',
        storageMode: 'local-server-uploads',
        cloudStorageConfigured: false,
        cloudStorageNote:
          'Product photographs are saved securely to the application server (/uploads). Firebase Cloud Storage is not enabled because it requires a paid Blaze billing plan.',
        paymentGatewayStatus: 'pending-integration',
        paymentGatewayNote:
          'Automated payment gateway (Razorpay / Cashfree) is pending integration. Manual UTR/bank transfer verification is active.',
      });
    }
  );

  // Public storefront published products from Firestore (default) database via Firebase Admin SDK
  app.get('/api/store/products', async (_req: Request, res: Response) => {
    const adminDb = getAdminFirestore();
    if (!adminDb) {
      res.json({ products: [], source: 'static-fallback' });
      return;
    }
    try {
      const snap = await adminDb.collection('products').where('published', '==', true).get();
      const products: Record<string, unknown>[] = [];
      for (const docSnap of snap.docs) {
        const out = docSnap.data() as Record<string, unknown>;
        if (typeof out.id === 'string' && !out.archived && !out.isPrivateTest) {
          products.push(out);
        }
      }
      res.json({ products, source: 'firestore' });
    } catch (err) {
      res.status(502).json({
        products: [],
        error: err instanceof Error ? err.message : 'Unable to reach Cloud Firestore.',
      });
    }
  });

  // Protected catalog read for authenticated admin (reads Firestore (default) via Admin SDK + local private test product)
  app.get(
    '/api/admin/products',
    requireAdminPermission('products:view'),
    async (_req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const mergedById = new Map<string, Record<string, unknown>>();
      for (const localProd of Object.values(dbState.products || {})) {
        if (localProd.isPrivateTest || localProd.id === PRIVATE_TEST_PRODUCT_ID) {
          mergedById.set(localProd.id, localProd as unknown as Record<string, unknown>);
        }
      }

      const adminDb = getAdminFirestore();
      if (!adminDb) {
        res.status(503).json({
          products: Array.from(mergedById.values()),
          firestoreWriteReady: false,
          error:
            'Firestore service account credentials (GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON) are not configured.',
        });
        return;
      }
      try {
        const snap = await adminDb.collection('products').get();
        for (const docSnap of snap.docs) {
          const out = docSnap.data() as Record<string, unknown>;
          if (typeof out.id === 'string' && !mergedById.has(out.id)) {
            mergedById.set(out.id, out);
          }
        }
        res.json({ products: Array.from(mergedById.values()), firestoreWriteReady: true });
      } catch (err) {
        res.status(502).json({
          products: Array.from(mergedById.values()),
          firestoreWriteReady: false,
          error: err instanceof Error ? err.message : 'Unable to reach Cloud Firestore.',
        });
      }
    }
  );

  // Protected product create/update/publish/archive endpoint (persists to Cloud Firestore via Admin SDK without silent fallback)
  app.post(
    '/api/admin/products',
    requireAdminPermission('products:write'),
    async (req: AuthedRequest, res: Response) => {
      const raw = (req.body || {}) as Record<string, unknown>;
      const id = typeof raw.id === 'string' ? raw.id.trim() : '';
      const name = typeof raw.name === 'string' ? raw.name.trim() : '';
      const price = Number(raw.price);
      const category = typeof raw.category === 'string' ? raw.category.trim() : '';
      const image = typeof raw.image === 'string' ? raw.image.trim() : '';

      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      if (name.length < 2 || name.length > 140) {
        res.status(400).json({ error: 'Product name must be between 2 and 140 characters.' });
        return;
      }
      if (!Number.isFinite(price) || price < 1 || price > 500000) {
        res.status(400).json({ error: 'Selling price must be between INR 1 and INR 500,000.' });
        return;
      }
      if (
        !['Chocolate Bouquets', 'Forever Flowers', 'Personalized Gifts', 'Luxury Hampers'].includes(
          category
        )
      ) {
        res.status(400).json({ error: 'Invalid product category.' });
        return;
      }
      if (!image || image.length > 500) {
        res.status(400).json({ error: 'A primary product photograph is required.' });
        return;
      }

      const isPrivateTest = Boolean(raw.isPrivateTest || id === PRIVATE_TEST_PRODUCT_ID);
      const cleanProduct: Record<string, unknown> = stripUndefined({
        ...raw,
        id,
        name,
        price: Math.round(price),
        pricePaise: Math.round(price * 100),
        category,
        image,
        published: isPrivateTest ? false : Boolean(raw.published),
        archived: Boolean(raw.archived),
        ...(isPrivateTest ? { isPrivateTest: true, freeShippingOverride: true, featured: false } : {}),
        inStock: Boolean(raw.inStock),
        updatedAt: new Date().toISOString(),
      });

      const dbState = loadStudioDb();

      // Private test product remains local-only so it never leaks to public Firestore
      if (isPrivateTest) {
        dbState.products[id] = cleanProduct as unknown as Product;
        appendServerAuditLog(dbState, {
          actorUid: req.adminUser?.uid || 'owner-anushka',
          actorEmail: req.adminUser?.email || 'owner',
          actorRole: req.adminUser?.role || 'owner',
          action: 'PRODUCT_UPDATED',
          targetType: 'product',
          targetId: id,
          summary: `Saved private test product ${id} (${name}) — archived=${Boolean(cleanProduct.archived)}.`,
        });

      saveStudioDb(dbState);
        res.json({ ok: true, product: cleanProduct, storage: 'local-private-test' });
        return;
      }

      const adminDb = getAdminFirestore();
      const sa = loadServiceAccount();
      if (!adminDb || !sa) {
        res.status(503).json({
          code: 'FIRESTORE_ADMIN_UNCONFIGURED',
          error:
            'Firestore server write credentials (GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON) are not configured. Product was NOT saved.',
        });
        return;
      }

      try {
        await adminDb.collection('products').doc(id).set(cleanProduct, { merge: true });

        // Sync local cache only after Firestore write succeeds
        dbState.products[id] = cleanProduct as unknown as Product;
        appendServerAuditLog(dbState, {
          actorUid: req.adminUser?.uid || 'owner-anushka',
          actorEmail: req.adminUser?.email || 'owner',
          actorRole: req.adminUser?.role || 'owner',
          action: 'PRODUCT_UPDATED',
          targetType: 'product',
          targetId: id,
          summary: `Saved product ${id} (${name}) to Firestore (${sa.project_id}/(default)) — published=${Boolean(
            cleanProduct.published
          )}, archived=${Boolean(cleanProduct.archived)}.`,
        });

      saveStudioDb(dbState);

        res.json({
          ok: true,
          product: cleanProduct,
          storage: 'firestore',
          projectId: sa.project_id,
          databaseId: '(default)',
        });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? `Firestore write failed: ${err.message}`
              : 'Unable to write product to Cloud Firestore.',
        });
      }
    }
  );

  // Protected migration endpoint to sync all 22 products, categories, settings & orders into Firestore (default)
  app.post(
    '/api/admin/migrate-firestore',
    requireAdminPermission('settings:write'),
    async (_req: AuthedRequest, res: Response) => {
      const adminDb = getAdminFirestore();
      if (!adminDb) {
        res.status(503).json({ error: 'Firebase Admin Firestore is not initialized.' });
        return;
      }
      try {
        const result = await migrateStudioDataToFirestore(adminDb);
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error ? `Firestore migration failed: ${err.message}` : 'Migration failed.',
        });
      }
    }
  );

  // Protected private test product fetch & archive/restore endpoints
  app.get(
    '/api/admin/test-product',
    requireAdminPermission('products:view'),
    (_req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const product = dbState.products[PRIVATE_TEST_PRODUCT_ID];
      res.json({ ok: true, product });
    }
  );

  app.post(
    '/api/admin/test-product/archive',
    requireAdminPermission('products:write'),
    (req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const product = dbState.products[PRIVATE_TEST_PRODUCT_ID];
      if (!product) {
        res.status(404).json({ error: 'Private test product not found.' });
        return;
      }
      const archived = req.body?.archived !== false;
      product.archived = archived;
      product.published = false;
      product.updatedAt = new Date().toISOString();
      dbState.products[PRIVATE_TEST_PRODUCT_ID] = product;

      appendServerAuditLog(dbState, {
        actorUid: req.adminUser?.uid || 'owner-anushka',
        actorEmail: req.adminUser?.email || 'owner',
        actorRole: req.adminUser?.role || 'owner',
        action: 'PRODUCT_UPDATED',
        targetType: 'product',
        targetId: PRIVATE_TEST_PRODUCT_ID,
        summary: archived
          ? `Archived private test product ${PRIVATE_TEST_PRODUCT_ID}.`
          : `Restored private test product ${PRIVATE_TEST_PRODUCT_ID} for testing.`,
      });

      saveStudioDb(dbState);
      res.json({ ok: true, product });
    }
  );

  // Protected category/collection create/update endpoint
  app.post(
    '/api/admin/categories',
    requireAdminPermission('categories:write'),
    async (req: AuthedRequest, res: Response) => {
      const adminDb = getAdminFirestore();
      if (!adminDb) {
        res.status(503).json({
          code: 'FIRESTORE_ADMIN_UNCONFIGURED',
          error:
            'Firestore server write credentials (GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON) are not configured. Database write aborted.',
        });
        return;
      }
      const raw = (req.body || {}) as Record<string, unknown>;
      const id = typeof raw.id === 'string' ? raw.id.trim() : '';
      const name = typeof raw.name === 'string' ? raw.name.trim() : '';
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id) || name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Invalid collection ID or name.' });
        return;
      }
      try {
        await adminDb.collection('categories').doc(id).set(stripUndefined({ ...raw, id, name }), {
          merge: true,
        });
        res.json({ ok: true, category: raw });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? `Firestore write failed: ${err.message}`
              : 'Unable to write collection to Cloud Firestore.',
        });
      }
    }
  );

  // ============================================================================
  // PHASE 11: CHECKOUT, DYNAMIC UPI QR, PAYMENT VERIFICATION & WHATSAPP
  // ============================================================================

  // Public storefront configuration (reads Firestore settings/public as primary source of truth)
  app.get('/api/store/public-config', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const dbState = loadStudioDb();
    const adminDb = getAdminFirestore();
    if (adminDb) {
      try {
        const snap = await adminDb.collection('settings').doc('public').get();
        if (snap.exists) {
          const merged = { ...dbState.settings, ...(snap.data() as Partial<StoreSettingsRecord>) };
          res.json(getPublicStoreConfig(merged));
          return;
        }
      } catch {
        // Fallback only if Firestore read throws transiently
      }
    }
    res.json(getPublicStoreConfig(dbState.settings));
  });

  // Server-authoritative checkout: validates inputs, computes totals from catalog, creates pending order & dynamic UPI QR
  app.post('/api/orders/checkout', async (req: Request, res: Response) => {
    const dbState = loadStudioDb();
    const raw = (req.body || {}) as {
      idempotencyKey?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
      shippingAddress?: string;
      city?: string;
      state?: string;
      pincode?: string;
      preferredDeliveryDate?: string;
      giftNote?: string;
      items?: Array<{
        productId?: string;
        quantity?: number;
        customNote?: string;
        personalization?: Record<string, unknown>;
      }>;
    };

    // Idempotency check prevents duplicate orders on repeated clicks
    const idempotencyKey = typeof raw.idempotencyKey === 'string' ? raw.idempotencyKey.trim() : '';
    if (idempotencyKey && dbState.idempotencyMap[idempotencyKey]) {
      const foundExisting = findOrderRecord(dbState, dbState.idempotencyMap[idempotencyKey]);
      if (foundExisting) {
        const existingOrder = foundExisting.order;
        let qrDataUrl: string | null = null;
        const qrPayload =
          existingOrder.paymentMode === 'DEMO'
            ? `DEMO-PAYMENT://thebouquetstudio30?order=${encodeURIComponent(
                existingOrder.orderNumber
              )}&amount=${existingOrder.totalAmount.toFixed(2)}&currency=INR&mode=DEMO`
            : existingOrder.upiUri;
        if (qrPayload) {
          qrDataUrl = await QRCode.toDataURL(qrPayload, {
            width: 280,
            margin: 2,
            color: { dark: '#512D3B', light: '#FFF9FB' },
          });
        }
        res.json({
          ok: true,
          order: existingOrder,
          paymentMode: existingOrder.paymentMode || 'DEMO',
          isDemoOrder: Boolean(existingOrder.isDemoOrder),
          qrDataUrl,
          upiConfigured: Boolean(existingOrder.upiUri),
          whatsappFallbackUrl: null,
        });
        return;
      }
    }

    const customerName = sanitizeText(String(raw.customerName || ''), 120);
    const customerPhone = sanitizeText(String(raw.customerPhone || ''), 20);
    const customerEmail = sanitizeText(String(raw.customerEmail || ''), 160);
    const shippingAddress = sanitizeText(String(raw.shippingAddress || ''), 400);
    const city = sanitizeText(String(raw.city || ''), 80);
    const state = sanitizeText(String(raw.state || ''), 80);
    const pincode = sanitizeText(String(raw.pincode || ''), 10);
    const preferredDeliveryDate = sanitizeText(String(raw.preferredDeliveryDate || ''), 32);
    const giftNote = sanitizeText(String(raw.giftNote || ''), 500);

    const validationErr = validateCheckoutForm({
      customerName,
      customerEmail: customerEmail || 'guest@thebouquetstudio30.in',
      customerPhone,
      shippingAddress,
      city,
      state,
      pincode,
    });
    const firstValidationErr = Object.values(validationErr)[0];
    if (firstValidationErr) {
      res.status(400).json({ error: firstValidationErr, fields: validationErr });
      return;
    }

    // Check serviceable PIN codes if configured
    const serviceable = dbState.settings.serviceablePincodes || [];
    if (serviceable.length > 0 && !serviceable.includes(pincode)) {
      res.status(400).json({
        error: `Delivery is currently unavailable for PIN code ${pincode}. Contact us on WhatsApp (+91 98740 41803) for special arrangements.`,
      });
      return;
    }

    const requestedItems = Array.isArray(raw.items) ? raw.items.slice(0, 30) : [];
    if (requestedItems.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }

    // Resolve authoritative catalog prices on the server (never trust browser prices)
    const catalogById = new Map<string, Product>(INITIAL_PRODUCTS.map((p) => [p.id, p]));
    for (const localProd of Object.values(dbState.products || {})) {
      catalogById.set(localProd.id, localProd);
    }
    const adminDb = getAdminFirestore();
    if (adminDb) {
      try {
        const snap = await adminDb.collection('products').get();
        for (const docSnap of snap.docs) {
          const p = docSnap.data() as Record<string, unknown>;
          if (typeof p.id === 'string') {
            catalogById.set(p.id, p as unknown as Product);
          }
        }
      } catch {
        // Use local catalog if Firestore lookup fails
      }
    }

    const cookies = parseCookies(req.headers.cookie);
    const adminSessionId = verifySignedSessionId(cookies[SESSION_COOKIE_NAME]);
    const adminSession =
      adminSessionId && activeSessions.get(adminSessionId)
        ? activeSessions.get(adminSessionId)
        : undefined;
    const isAuthenticatedAdmin = Boolean(adminSession && adminSession.expiresAt > Date.now());

    let subtotal = 0;
    let hasPrivateTestItem = false;
    let allPrivateTestItems = true;
    const verifiedItems: OrderRecord['items'] = [];
    for (const item of requestedItems) {
      const pid = String(item.productId || '').trim();
      const product = catalogById.get(pid);
      const isPrivateTest = Boolean(
        product && (product.isPrivateTest || product.id === PRIVATE_TEST_PRODUCT_ID)
      );
      if (isPrivateTest) {
        hasPrivateTestItem = true;
        if (!isAuthenticatedAdmin) {
          res.status(403).json({
            error: 'Private test product is only accessible to authenticated studio administrators.',
          });
          return;
        }
        if (!product || product.archived || !product.inStock) {
          res.status(400).json({
            error: `Private test product "${pid}" is archived or unavailable.`,
          });
          return;
        }
      } else {
        allPrivateTestItems = false;
        if (!product || !product.published || product.archived || !product.inStock) {
          res.status(400).json({
            error: `Product "${pid}" is unavailable or unpublished.`,
          });
          return;
        }
      }
      const qty = Math.min(20, Math.max(1, Math.floor(Number(item.quantity) || 1)));
      const unitPrice =
        product.promoPrice && product.promoPrice > 0 && product.promoPrice < product.price
          ? product.promoPrice
          : product.price;
      subtotal += unitPrice * qty;
      verifiedItems.push({
        productId: product.id,
        name: product.name,
        price: unitPrice,
        image: product.image,
        quantity: qty,
        ...(product.freeShippingOverride ? { freeShippingOverride: true } : {}),
        ...(item.customNote ? { customNote: sanitizeText(String(item.customNote), 200) } : {}),
        ...(item.personalization ? { personalization: item.personalization } : {}),
      });
    }

    if (hasPrivateTestItem && !allPrivateTestItems) {
      res.status(400).json({
        error: 'Private test products cannot be combined with regular storefront items in the same order.',
      });
      return;
    }

    const isPrivateTestOrder = hasPrivateTestItem && allPrivateTestItems;
    const shippingFee = isPrivateTestOrder
      ? 0
      : subtotal >= dbState.settings.freeShippingThreshold
      ? 0
      : dbState.settings.shippingFee;
    const taxRate = isPrivateTestOrder ? 0 : Math.max(0, Number(dbState.settings.taxRatePercent || 0));
    const taxAmount = isPrivateTestOrder ? 0 : Math.round((subtotal * taxRate) / 100);
    const totalAmount = subtotal + shippingFee + taxAmount;

    const orderNumber = generateOrderCode();
    const trackingToken = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date().toISOString();

    const paymentMode: 'DEMO' | 'LIVE' = isPrivateTestOrder
      ? 'DEMO'
      : dbState.settings.paymentMode === 'LIVE'
      ? 'LIVE'
      : 'DEMO';
    const merchantUpiId = (dbState.settings.merchantUpiId || '').trim();
    const receiverName =
      (dbState.settings.paymentReceiverName || '').trim() || 'Anushka (The Bouquet Studio 30)';
    const upiConfigured = Boolean(
      !isPrivateTestOrder &&
        paymentMode === 'LIVE' &&
        dbState.settings.upiEnabled !== false &&
        isValidUpiId(merchantUpiId)
    );

    let upiUri: string | undefined;
    let qrDataUrl: string | null = null;
    let configurationError: string | null = null;

    if (isPrivateTestOrder) {
      const testQrPayload = `DEMO-PAYMENT://thebouquetstudio30?order=${encodeURIComponent(
        orderNumber
      )}&amount=${totalAmount.toFixed(2)}&currency=INR&mode=TEST&product=${encodeURIComponent(
        PRIVATE_TEST_PRODUCT_ID
      )}`;
      qrDataUrl = await QRCode.toDataURL(testQrPayload, {
        width: 280,
        margin: 2,
        color: { dark: '#512D3B', light: '#FFFFFF' },
      });
    } else if (paymentMode !== 'LIVE') {
      configurationError =
        'Online UPI QR payment is awaiting merchant activation in Admin Settings.';
    } else if (!isValidUpiId(merchantUpiId)) {
      configurationError = 'Configured Merchant UPI ID is missing or invalid.';
    } else if (upiConfigured) {
      upiUri = buildUpiPaymentUri({
        upiId: merchantUpiId,
        receiverName,
        amountInr: totalAmount,
        orderNumber,
      });
      qrDataUrl = await QRCode.toDataURL(upiUri, {
        width: 280,
        margin: 2,
        color: { dark: '#512D3B', light: '#FFFFFF' },
      });
    }

    const summaryText = buildOrderNotificationSummary({
      orderNumber,
      items: verifiedItems,
      totalAmount,
      paymentStatus: 'Awaiting Payment',
      orderDateIso: nowIso,
    });

    const newOrder: OrderRecord = {
      orderNumber,
      customerName,
      customerEmail: customerEmail || '',
      customerPhone,
      shippingAddress,
      city,
      state,
      pincode,
      ...(preferredDeliveryDate ? { preferredDeliveryDate } : {}),
      ...(giftNote ? { giftNote } : {}),
      items: verifiedItems,
      subtotal,
      shippingFee,
      taxAmount,
      totalAmount,
      paymentMethod: 'UPI Verification Pending',
      paymentStatus: 'Awaiting Payment',
      status: 'Pending Payment',
      trackingToken,
      paymentMode,
      isDemoOrder: paymentMode === 'DEMO',
      ...(upiConfigured
        ? {
            paymentDestinationSnapshot: { receiverName, upiId: merchantUpiId },
            upiUri,
          }
        : paymentMode === 'DEMO'
        ? {
            paymentDestinationSnapshot: {
              receiverName,
              upiId: isPrivateTestOrder
                ? 'Private Test Mode (Non-Payable)'
                : isValidUpiId(merchantUpiId)
                ? merchantUpiId
                : 'Pending activation',
            },
          }
        : {}),
      notificationStatus: isPrivateTestOrder ? 'Demo Disabled' : 'Pending',
      notificationMode: isPrivateTestOrder ? 'disabled' : 'manual_fallback',
      notificationNote: 'Order created; awaiting notification dispatch.',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // 1. Persist order to Firestore FIRST before triggering any WhatsApp notification
    if (adminDb) {
      const targetCol = paymentMode === 'DEMO' ? 'demoOrders' : 'orders';
      try {
        await adminDb
          .collection(targetCol)
          .doc(orderNumber)
          .set(stripUndefined({ ...newOrder }), { merge: true });
      } catch (err) {
        if (paymentMode === 'LIVE') {
          res.status(502).json({
            error:
              err instanceof Error
                ? `Firestore order write failed: ${err.message}`
                : 'Unable to save order to Cloud Firestore.',
          });
          return;
        }
      }
    }

    // 2. Trigger WhatsApp notification ONLY AFTER successful Firestore order creation
    const notif = isPrivateTestOrder
      ? {
          status: 'Demo Disabled' as const,
          mode: 'disabled' as const,
          attempts: 0,
          note: 'Real WhatsApp notifications disabled for private test orders.',
          fallbackUrl: null as string | null,
        }
      : paymentMode === 'DEMO'
      ? {
          status: 'Demo Disabled' as const,
          mode: 'manual_fallback' as const,
          attempts: 0,
          note: 'Online payment collection is pending activation. Manual click-to-chat summary ready.',
          fallbackUrl: buildWhatsAppClickToChatUrl(
            summaryText,
            dbState.settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER
          ),
        }
      : dbState.settings.orderNotificationsEnabled === false
      ? {
          status: 'Manual Fallback' as const,
          mode: 'manual_fallback' as const,
          attempts: 0,
          note: 'Automatic WhatsApp notifications disabled in Admin Settings. Manual click-to-chat available.',
          fallbackUrl: buildWhatsAppClickToChatUrl(
            summaryText,
            dbState.settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER
          ),
        }
      : await dispatchWhatsAppNotification({
          state: dbState,
          eventType: 'NEW_ORDER',
          dedupeKey: `new_order_${orderNumber}`,
          summaryText,
          adminDb,
          orderNumber,
        });

    newOrder.notificationStatus = notif.status;
    newOrder.notificationMode = notif.mode;
    newOrder.notificationAttempts = notif.attempts;
    newOrder.notificationNote = notif.note;

    // 3. Record final notification status in Firestore order document
    if (adminDb) {
      const targetCol = paymentMode === 'DEMO' ? 'demoOrders' : 'orders';
      try {
        await adminDb.collection(targetCol).doc(orderNumber).set(
          {
            notificationStatus: notif.status,
            notificationMode: notif.mode,
            notificationAttempts: notif.attempts,
            notificationNote: notif.note,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch {
        // Order itself is already persisted
      }
    }

    if (paymentMode === 'DEMO') {
      dbState.demoOrders[orderNumber] = newOrder;
    } else {
      dbState.orders[orderNumber] = newOrder;
    }
    if (idempotencyKey) {
      dbState.idempotencyMap[idempotencyKey] = orderNumber;
    }
    appendServerAuditLog(dbState, {
      actorUid: 'customer-checkout',
      actorEmail: customerEmail || customerPhone,
      actorRole: 'customer',
      action: 'ORDER_STATUS_CHANGED',
      targetType: paymentMode === 'DEMO' ? 'demo_order' : 'order',
      targetId: orderNumber,
      summary: `Created ${paymentMode} pending order ${orderNumber} for INR ${totalAmount}.`,
    });
    saveStudioDb(dbState);

    res.status(201).json({
      ok: true,
      order: newOrder,
      paymentMode,
      isDemoOrder: paymentMode === 'DEMO',
      isPrivateTestOrder,
      qrDataUrl,
      upiConfigured,
      configurationError,
      whatsappFallbackUrl: notif.fallbackUrl,
    });
  });

  // Customer submits UPI UTR / transaction reference (sets status to Awaiting Verification, never Verified)
  app.post('/api/orders/:orderNumber/submit-payment', async (req: Request, res: Response) => {
    const dbState = loadStudioDb();
    const adminDb = getAdminFirestore();
    const orderNumber = String(req.params.orderNumber || '').trim();
    const found = await findOrderInFirestoreOrLocal(adminDb, dbState, orderNumber);
    if (!found) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const { order, isDemo } = found;

    const token = typeof req.body?.trackingToken === 'string' ? req.body.trackingToken.trim() : '';
    if (!token || token !== order.trackingToken) {
      res.status(403).json({ error: 'Invalid tracking token for this order.' });
      return;
    }

    const rawUtr = typeof req.body?.utr === 'string' ? req.body.utr.trim().toUpperCase() : '';
    const utr = rawUtr;

    if (!isValidUtrReference(utr)) {
      res.status(400).json({
        error: 'Please enter a valid 6–32 character UPI transaction reference / UTR number.',
      });
      return;
    }

    // Prevent duplicate use of previously verified or submitted UTRs across orders (local + Firestore)
    const existingVerifiedOrder = dbState.verifiedUtrs[utr];
    const duplicateSubmitted = Object.values(dbState.orders).find(
      (o) => o.orderNumber !== orderNumber && (o.paymentReference || '').toUpperCase() === utr
    );
    if ((existingVerifiedOrder && existingVerifiedOrder !== orderNumber) || duplicateSubmitted) {
      res.status(409).json({
        error: 'This UPI transaction reference has already been submitted for another order.',
      });
      return;
    }

    if (adminDb && !isDemo) {
      try {
        const refSnap = await adminDb.collection('paymentReferences').doc(utr).get();
        if (refSnap.exists && refSnap.data()?.orderNumber !== orderNumber) {
          res.status(409).json({
            error: 'This UPI transaction reference has already been submitted for another order.',
          });
          return;
        }
        await adminDb.collection('paymentReferences').doc(utr).set(
          {
            utr,
            orderNumber,
            status: 'Awaiting Verification',
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? `Firestore payment reference check failed: ${err.message}`
              : 'Unable to validate payment reference in Cloud Firestore.',
        });
        return;
      }
    }

    if (order.paymentStatus === 'Verified') {
      res.status(400).json({ error: 'Payment for this order is already verified.' });
      return;
    }

    order.paymentReference = utr;
    order.paymentSubmittedAt = new Date().toISOString();
    order.paymentStatus = 'Awaiting Verification';
    order.status = 'Awaiting Verification';
    order.updatedAt = new Date().toISOString();

    const notif = isDemo
      ? {
          status: 'Demo Disabled' as const,
          note: 'WhatsApp notifications are disabled in Demo Mode.',
          fallbackUrl: null as string | null,
        }
      : await dispatchWhatsAppNotification({
          state: dbState,
          eventType: 'PAYMENT_SUBMITTED',
          dedupeKey: `payment_submitted_${orderNumber}_${utr}`,
          summaryText: `Payment Submitted for ${orderNumber} | UTR: ${utr} | Expected: INR ${order.totalAmount} | Awaiting Owner Verification`,
        });
    order.notificationStatus = notif.status;
    order.notificationNote = notif.note;

    if (adminDb) {
      try {
        await adminDb
          .collection(isDemo ? 'demoOrders' : 'orders')
          .doc(orderNumber)
          .set(stripUndefined({ ...order }), { merge: true });
      } catch (err) {
        if (!isDemo) {
          res.status(502).json({
            error:
              err instanceof Error
                ? `Firestore payment update failed: ${err.message}`
                : 'Unable to update order in Cloud Firestore.',
          });
          return;
        }
      }
    }

    saveStudioDb(dbState);

    res.json({
      ok: true,
      order,
      whatsappFallbackUrl: notif.fallbackUrl,
    });
  });

async function findOrderInFirestoreOrLocal(
  adminDb: Firestore | null,
  dbState: ReturnType<typeof loadStudioDb>,
  orderNumber: string
): Promise<{ order: OrderRecord; isDemo: boolean } | null> {
  if (adminDb) {
    try {
      const liveSnap = await adminDb.collection('orders').doc(orderNumber).get();
      if (liveSnap.exists) {
        const ord = liveSnap.data() as OrderRecord;
        dbState.orders[orderNumber] = ord;
        return { order: ord, isDemo: false };
      }
      const demoSnap = await adminDb.collection('demoOrders').doc(orderNumber).get();
      if (demoSnap.exists) {
        const ord = demoSnap.data() as OrderRecord;
        dbState.demoOrders[orderNumber] = ord;
        return { order: ord, isDemo: true };
      }
    } catch {
      // Fallback to local cache only if Firestore read throws transiently
    }
  }
  return findOrderRecord(dbState, orderNumber);
}

  // Private token-gated customer order tracking (reads Firestore primary; never exposes PII to predictable order IDs alone)
  app.get('/api/orders/track/:orderNumber', async (req: Request, res: Response) => {
    const dbState = loadStudioDb();
    const orderNumber = String(req.params.orderNumber || '').trim();
    const token = String(req.query.token || '').trim();
    const found = await findOrderInFirestoreOrLocal(getAdminFirestore(), dbState, orderNumber);
    if (!found) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const { order } = found;
    if (!token || token !== order.trackingToken) {
      res.status(403).json({
        error: 'A valid private tracking token is required to view this order.',
      });
      return;
    }

    res.json({
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentReference: order.paymentReference,
      isDemoOrder: Boolean(order.isDemoOrder),
      totalAmount: order.totalAmount,
      itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
      items: order.items.map((i) => ({ name: i.name, quantity: i.quantity, price: i.price })),
      city: order.city,
      preferredDeliveryDate: order.preferredDeliveryDate,
      trackingNote: order.trackingNote,
      updatedAt: order.updatedAt,
    });
  });

  // Admin: Get & Update Centralized Business Settings (Owner Only — Firestore primary)
  app.get(
    '/api/admin/settings',
    requireAdminPermission('settings:write'),
    async (_req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const adminDb = getAdminFirestore();
      if (adminDb) {
        try {
          const snap = await adminDb.collection('settings').doc('public').get();
          if (snap.exists) {
            const merged = { ...dbState.settings, ...(snap.data() as Partial<StoreSettingsRecord>) };
            res.json({ settings: merged });
            return;
          }
        } catch {
          // Fall back to local cache if Firestore read fails
        }
      }
      res.json({ settings: dbState.settings });
    }
  );

  // Admin: Explicit Payment Activation / Deactivation endpoint (requires owner re-authentication)
  app.post(
    '/api/admin/activate-payments',
    requireAdminPermission('settings:write'),
    async (req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const active = Boolean(req.body?.active);
      const reauthPassword =
        typeof req.body?.reauthPassword === 'string' ? req.body.reauthPassword : '';

      if (!adminPasswordHash) {
        res.status(503).json({ error: 'ADMIN_SECRET_PASSWORD is not configured.' });
        return;
      }

      const reauthOk = reauthPassword
        ? await bcrypt.compare(reauthPassword, adminPasswordHash)
        : false;
      if (!reauthOk) {
        res.status(403).json({
          code: 'REAUTH_REQUIRED',
          error:
            'Owner password re-authentication is required to approve or change payment activation.',
        });
        return;
      }

      if (active && !isValidUpiId(dbState.settings.merchantUpiId)) {
        res.status(400).json({
          error:
            'Save a valid Merchant UPI ID in Payment Settings before activating real UPI payments.',
        });
        return;
      }

      dbState.settings.paymentMode = active ? 'LIVE' : 'DEMO';
      dbState.settings.upiEnabled = true;
      dbState.settings.updatedAt = new Date().toISOString();

      const adminDb = getAdminFirestore();
      if (adminDb) {
        try {
          await adminDb
            .collection('settings')
            .doc('public')
            .set(stripUndefined({ ...dbState.settings }), { merge: true });
        } catch (err) {
          res.status(502).json({
            error:
              err instanceof Error
                ? `Firestore settings write failed: ${err.message}`
                : 'Unable to persist payment activation to Cloud Firestore.',
          });
          return;
        }
      }

      appendServerAuditLog(dbState, {
        actorUid: req.adminUser?.uid || 'owner-anushka',
        actorEmail: req.adminUser?.email || 'owner',
        actorRole: req.adminUser?.role || 'owner',
        action: 'SETTINGS_UPDATED',
        targetType: 'payment_activation',
        targetId: 'public',
        summary: active
          ? `Owner approved and activated LIVE UPI payments for "${dbState.settings.merchantUpiId}".`
          : 'Owner paused LIVE UPI payments (pending activation).',
      });

      saveStudioDb(dbState);
      res.json({
        ok: true,
        settings: dbState.settings,
        status: getPublicStoreConfig(dbState.settings),
      });
    }
  );

  // Admin: Dynamic QR Preview for Payment Settings
  app.post(
    '/api/admin/upi-preview',
    requireAdminPermission('settings:write'),
    async (req: AuthedRequest, res: Response) => {
      const mode = req.body?.paymentMode === 'LIVE' ? 'LIVE' : 'DEMO';
      const upiId = typeof req.body?.merchantUpiId === 'string' ? req.body.merchantUpiId.trim() : '';
      const receiverName =
        typeof req.body?.paymentReceiverName === 'string' && req.body.paymentReceiverName.trim()
          ? req.body.paymentReceiverName.trim()
          : 'Anushka (The Bouquet Studio 30)';

      if (mode === 'LIVE') {
        if (!isValidUpiId(upiId)) {
          res.status(400).json({
            error: 'Enter a valid Merchant UPI ID (e.g., name@bankhandle) to preview Live QR.',
          });
          return;
        }
        const uri = buildUpiPaymentUri({
          upiId,
          receiverName,
          amountInr: 499,
          orderNumber: 'PREVIEW-499',
        });
        const qrDataUrl = await QRCode.toDataURL(uri, {
          width: 240,
          margin: 2,
          color: { dark: '#512D3B', light: '#FFF9FB' },
        });
        res.json({ mode: 'LIVE', uri, qrDataUrl });
        return;
      }

      const demoUri = 'DEMO-PAYMENT://thebouquetstudio30?order=PREVIEW-499&amount=499.00&currency=INR&mode=DEMO';
      const qrDataUrl = await QRCode.toDataURL(demoUri, {
        width: 240,
        margin: 2,
        color: { dark: '#512D3B', light: '#FFF9FB' },
      });
      res.json({ mode: 'DEMO', uri: demoUri, qrDataUrl });
    }
  );

  app.post(
    '/api/admin/settings',
    requireAdminPermission('settings:write'),
    async (req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const raw = (req.body || {}) as Partial<StoreSettingsRecord> & { reauthPassword?: string };

      const nextUpi =
        typeof raw.merchantUpiId === 'string'
          ? raw.merchantUpiId.trim()
          : dbState.settings.merchantUpiId || '';

      if (nextUpi && !isValidUpiId(nextUpi)) {
        res.status(400).json({
          error:
            'Invalid Merchant UPI ID format (expected e.g. name@bankhandle, not a plain phone number).',
        });
        return;
      }

      const prevUpi = dbState.settings.merchantUpiId || '';
      const prevReceiver = dbState.settings.paymentReceiverName || '';
      const prevMode = dbState.settings.paymentMode === 'LIVE' ? 'LIVE' : 'DEMO';
      const nextMode: 'DEMO' | 'LIVE' =
        raw.paymentMode === 'LIVE' ? 'LIVE' : raw.paymentMode === 'DEMO' ? 'DEMO' : prevMode;

      const nextReceiver = sanitizeText(
        String(
          raw.paymentReceiverName ||
            dbState.settings.paymentReceiverName ||
            'Anushka (The Bouquet Studio 30)'
        ),
        120
      );

      const isSensitivePaymentChange =
        nextUpi !== prevUpi ||
        nextReceiver !== prevReceiver ||
        (nextMode === 'LIVE' && prevMode !== 'LIVE');

      if (isSensitivePaymentChange) {
        if (!adminPasswordHash) {
          res.status(503).json({ error: 'ADMIN_SECRET_PASSWORD is not configured.' });
          return;
        }
        const reauthPw = typeof raw.reauthPassword === 'string' ? raw.reauthPassword : '';
        const reauthOk = reauthPw ? await bcrypt.compare(reauthPw, adminPasswordHash) : false;
        if (!reauthOk) {
          res.status(403).json({
            code: 'REAUTH_REQUIRED',
            error:
              'Owner password re-authentication is required before changing payment destinations or activating Live Mode.',
          });
          return;
        }
      }

      if (nextMode === 'LIVE' && !isValidUpiId(nextUpi)) {
        res.status(400).json({
          error: 'A valid Merchant UPI ID must be configured before activating Live Mode.',
        });
        return;
      }

      const updated: StoreSettingsRecord = {
        ...dbState.settings,
        businessName: sanitizeText(String(raw.businessName || dbState.settings.businessName || 'The Bouquet Studio 30'), 120),
        announcementText: sanitizeText(String(raw.announcementText || dbState.settings.announcementText), 200),
        shippingFee: Math.max(0, Math.round(Number(raw.shippingFee ?? dbState.settings.shippingFee))),
        freeShippingThreshold: Math.max(
          0,
          Math.round(Number(raw.freeShippingThreshold ?? dbState.settings.freeShippingThreshold))
        ),
        taxRatePercent: Math.max(0, Math.min(28, Number(raw.taxRatePercent ?? dbState.settings.taxRatePercent ?? 0))),
        whatsappNumber: sanitizeText(
          String(raw.whatsappNumber || dbState.settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER).replace(/\D/g, '') ||
            OFFICIAL_WHATSAPP_NUMBER,
          20
        ),
        supportPhone: sanitizeText(String(raw.supportPhone || dbState.settings.supportPhone || '+91 98740 41803'), 30),
        paymentReceiverName: nextReceiver,
        merchantUpiId: nextUpi,
        paymentMode: nextMode,
        upiEnabled: raw.upiEnabled !== undefined ? Boolean(raw.upiEnabled) : dbState.settings.upiEnabled !== false,
        serviceablePincodes: Array.isArray(raw.serviceablePincodes)
          ? raw.serviceablePincodes.map((p) => String(p).trim()).filter((p) => /^\d{6}$/.test(p))
          : dbState.settings.serviceablePincodes || [],
        acceptingCustomOrders:
          raw.acceptingCustomOrders !== undefined
            ? Boolean(raw.acceptingCustomOrders)
            : dbState.settings.acceptingCustomOrders,
        orderNotificationsEnabled:
          raw.orderNotificationsEnabled !== undefined
            ? Boolean(raw.orderNotificationsEnabled)
            : dbState.settings.orderNotificationsEnabled !== false,
        instagramHandle: sanitizeText(String(raw.instagramHandle || dbState.settings.instagramHandle), 60),
        studioCity: sanitizeText(String(raw.studioCity || dbState.settings.studioCity), 80),
        updatedAt: new Date().toISOString(),
      };

      const adminDb = getAdminFirestore();
      if (adminDb) {
        try {
          await adminDb
            .collection('settings')
            .doc('public')
            .set(stripUndefined({ ...updated }), { merge: true });
        } catch (err) {
          res.status(502).json({
            error:
              err instanceof Error
                ? `Firestore settings write failed: ${err.message}`
                : 'Unable to save settings to Cloud Firestore.',
          });
          return;
        }
      }

      dbState.settings = updated;

      if (isSensitivePaymentChange) {
        appendServerAuditLog(dbState, {
          actorUid: req.adminUser?.uid || 'owner-anushka',
          actorEmail: req.adminUser?.email || 'owner',
          actorRole: req.adminUser?.role || 'owner',
          action: 'SETTINGS_UPDATED',
          targetType: 'payment_destination',
          targetId: 'public',
          summary: `Updated payment config: mode=${updated.paymentMode}, receiver="${updated.paymentReceiverName}", upi="${updated.merchantUpiId || 'unset'}".`,
        });
      }

      saveStudioDb(dbState);
      res.json({ ok: true, settings: updated });
    }
  );

  // Admin: List live orders and separate demo test orders (Firestore primary)
  app.get(
    '/api/admin/orders',
    requireAdminPermission('orders:view'),
    async (_req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const ordersMap = new Map<string, OrderRecord>(Object.entries(dbState.orders));
      const demoOrdersMap = new Map<string, OrderRecord>(Object.entries(dbState.demoOrders));

      const adminDb = getAdminFirestore();
      if (adminDb) {
        try {
          const [ordersSnap, demoSnap] = await Promise.all([
            adminDb.collection('orders').get(),
            adminDb.collection('demoOrders').get(),
          ]);
          for (const d of ordersSnap.docs) {
            const ord = d.data() as OrderRecord;
            if (ord?.orderNumber) ordersMap.set(ord.orderNumber, ord);
          }
          for (const d of demoSnap.docs) {
            const ord = d.data() as OrderRecord;
            if (ord?.orderNumber) demoOrdersMap.set(ord.orderNumber, ord);
          }
        } catch {
          // Use local cache if Firestore read throws
        }
      }

      const orders = Array.from(ordersMap.values()).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      const demoOrders = Array.from(demoOrdersMap.values()).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
      res.json({ orders, demoOrders });
    }
  );

  // Admin: Owner Payment Verification (Verify / Reject / Request Info)
  app.post(
    '/api/admin/orders/:orderNumber/verify-payment',
    requireAdminPermission('payments:write'),
    async (req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const adminDb = getAdminFirestore();
      const orderNumber = String(req.params.orderNumber || '').trim();
      const found = await findOrderInFirestoreOrLocal(adminDb, dbState, orderNumber);
      if (!found) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const { order } = found;

      const decision = String(req.body?.decision || '');
      const notes = sanitizeText(String(req.body?.notes || ''), 400);

      if (!['verify', 'reject', 'needs_info'].includes(decision)) {
        res.status(400).json({ error: 'Invalid payment verification decision.' });
        return;
      }

      if (decision === 'verify') {
        const utr = (order.paymentReference || '').trim().toUpperCase();
        if (utr && dbState.verifiedUtrs[utr] && dbState.verifiedUtrs[utr] !== orderNumber) {
          res.status(409).json({
            error: `Duplicate UTR "${utr}" was already verified on order ${dbState.verifiedUtrs[utr]}.`,
          });
          return;
        }
        if (utr && adminDb && !found.isDemo) {
          const refSnap = await adminDb.collection('paymentReferences').doc(utr).get();
          if (refSnap.exists && refSnap.data()?.orderNumber && refSnap.data()?.orderNumber !== orderNumber) {
            res.status(409).json({
              error: `Duplicate UTR "${utr}" is already linked to order ${refSnap.data()?.orderNumber}.`,
            });
            return;
          }
          await adminDb.collection('paymentReferences').doc(utr).set(
            {
              utr,
              orderNumber,
              status: 'Verified',
              verifiedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        }
        if (utr) dbState.verifiedUtrs[utr] = orderNumber;
        order.paymentStatus = 'Verified';
        if (order.status === 'Pending Payment' || order.status === 'Awaiting Verification') {
          order.status = 'Confirmed';
        }
        if (adminDb && !found.isDemo) {
          await adminDb.collection('paymentRecords').doc(orderNumber).set(
            stripUndefined({
              orderNumber,
              amount: order.totalAmount,
              method: order.paymentMethod,
              referenceId: utr || undefined,
              paymentStatus: 'Verified',
              settlementStatus: 'Settled',
              notes: notes || undefined,
              updatedAt: new Date().toISOString(),
            }),
            { merge: true }
          );
        }
        appendServerAuditLog(dbState, {
          actorUid: req.adminUser?.uid || 'owner-anushka',
          actorEmail: req.adminUser?.email || 'owner',
          actorRole: req.adminUser?.role || 'owner',
          action: 'PAYMENT_VERIFIED',
          targetType: 'order',
          targetId: orderNumber,
          summary: `Verified payment of INR ${order.totalAmount} (UTR: ${utr || 'N/A'}) for ${orderNumber}.`,
        });
      } else if (decision === 'reject') {
        if (order.paymentStatus === 'Verified') {
          res.status(403).json({ error: 'Verified payments cannot be arbitrarily rejected.' });
          return;
        }
        order.paymentStatus = 'Rejected';
        order.status = 'Pending Payment';
        appendServerAuditLog(dbState, {
          actorUid: req.adminUser?.uid || 'owner-anushka',
          actorEmail: req.adminUser?.email || 'owner',
          actorRole: req.adminUser?.role || 'owner',
          action: 'PAYMENT_REJECTED',
          targetType: 'order',
          targetId: orderNumber,
          summary: `Rejected payment submission for ${orderNumber}. ${notes}`,
        });
      } else {
        if (order.paymentStatus === 'Verified') {
          res.status(403).json({ error: 'Payment is already verified.' });
          return;
        }
        order.paymentStatus = 'Needs Info';
      }

      if (notes) order.paymentNotes = notes;
      order.updatedAt = new Date().toISOString();

      if (adminDb) {
        try {
          await adminDb
            .collection(found.isDemo ? 'demoOrders' : 'orders')
            .doc(orderNumber)
            .set(stripUndefined({ ...order }), { merge: true });
        } catch (err) {
          if (!found.isDemo) {
            res.status(502).json({
              error:
                err instanceof Error
                  ? `Firestore order update failed: ${err.message}`
                  : 'Unable to update order in Cloud Firestore.',
            });
            return;
          }
        }
      }

      saveStudioDb(dbState);

      res.json({ ok: true, order });
    }
  );

  // Admin: Order status transition (blocks unverified orders from entering Confirmed/Preparing workflow)
  app.post(
    '/api/admin/orders/:orderNumber/status',
    requireAdminPermission('orders:write'),
    async (req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const orderNumber = String(req.params.orderNumber || '').trim();
      const found = findOrderRecord(dbState, orderNumber);
      if (!found) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const { order, isDemo } = found;

      const nextStatus = req.body?.status as OrderStatus;
      const trackingNote = sanitizeText(String(req.body?.trackingNote || order.trackingNote || ''), 300);

      if (!ADMIN_ORDER_STATUSES.includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }

      const preparationStatuses = new Set<OrderStatus>([
        'Confirmed',
        'Preparing',
        'Handcrafting',
        'Quality Check',
        'Ready for Dispatch',
        'Out for Delivery',
        'Shipped',
        'Dispatched',
        'Delivered',
      ]);

      if (preparationStatuses.has(nextStatus) && order.paymentStatus !== 'Verified') {
        res.status(409).json({
          error:
            'Unverified orders cannot enter the Confirmed or Preparation workflow. Verify payment first.',
        });
        return;
      }

      order.status = nextStatus;
      order.trackingNote = trackingNote;
      order.updatedAt = new Date().toISOString();

      if (nextStatus === 'Cancelled' && !isDemo) {
        const notif = await dispatchWhatsAppNotification({
          state: dbState,
          eventType: 'ORDER_CANCELLED',
          dedupeKey: `order_cancelled_${orderNumber}`,
          summaryText: `Order Cancelled: ${orderNumber} | ${order.customerName} | INR ${order.totalAmount}`,
        });
        order.notificationStatus = notif.status;
        order.notificationNote = notif.note;
      }

      appendServerAuditLog(dbState, {
        actorUid: req.adminUser?.uid || 'owner-anushka',
        actorEmail: req.adminUser?.email || 'owner',
        actorRole: req.adminUser?.role || 'owner',
        action: 'ORDER_STATUS_CHANGED',
        targetType: 'order',
        targetId: orderNumber,
        summary: `Updated ${orderNumber} status to ${nextStatus}.`,
      });
      const adminDb = getAdminFirestore();
      if (adminDb) {
        try {
          await adminDb
            .collection(isDemo ? 'demoOrders' : 'orders')
            .doc(orderNumber)
            .set(stripUndefined({ ...order }), { merge: true });
        } catch (err) {
          if (!isDemo) {
            res.status(502).json({
              error:
                err instanceof Error
                  ? `Firestore status update failed: ${err.message}`
                  : 'Unable to update order status in Cloud Firestore.',
            });
            return;
          }
        }
      }

      saveStudioDb(dbState);

      res.json({ ok: true, order });
    }
  );

  // Admin: Retry failed WhatsApp notification for an existing Firestore order
  app.post(
    '/api/admin/orders/:orderNumber/retry-notification',
    requireAdminPermission('orders:write'),
    async (req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      const adminDb = getAdminFirestore();
      const orderNumber = String(req.params.orderNumber || '').trim();
      const found = await findOrderInFirestoreOrLocal(adminDb, dbState, orderNumber);
      if (!found) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const { order, isDemo } = found;
      if (isDemo) {
        res.status(400).json({ error: 'Real WhatsApp notifications are disabled for demo/test orders.' });
        return;
      }

      const summaryText = buildOrderNotificationSummary({
        orderNumber: order.orderNumber,
        items: order.items,
        totalAmount: order.totalAmount,
        paymentStatus: order.paymentStatus,
        orderDateIso: String(order.createdAt || new Date().toISOString()),
      });

      const notif = await dispatchWhatsAppNotification({
        state: dbState,
        eventType: 'NEW_ORDER',
        dedupeKey: `new_order_${order.orderNumber}`,
        summaryText,
        adminDb,
        orderNumber: order.orderNumber,
      });

      order.notificationStatus = notif.status;
      order.notificationMode = notif.mode;
      order.notificationAttempts = notif.attempts;
      order.notificationNote = notif.note;
      order.updatedAt = new Date().toISOString();

      if (adminDb) {
        try {
          await adminDb.collection('orders').doc(order.orderNumber).set(
            {
              notificationStatus: notif.status,
              notificationMode: notif.mode,
              notificationAttempts: notif.attempts,
              notificationNote: notif.note,
              updatedAt: order.updatedAt,
            },
            { merge: true }
          );
        } catch (err) {
          res.status(502).json({
            error:
              err instanceof Error
                ? `Firestore notification update failed: ${err.message}`
                : 'Unable to update notification status in Cloud Firestore.',
          });
          return;
        }
      }

      saveStudioDb(dbState);
      res.json({
        ok: true,
        order,
        notification: notif,
      });
    }
  );

  app.get(
    '/api/admin/audit-logs',
    requireAdminPermission('audit:view'),
    (_req: AuthedRequest, res: Response) => {
      const dbState = loadStudioDb();
      res.json({ logs: dbState.auditLogs.slice(0, 50) });
    }
  );

  // Protected list of studio media assets (uploads + catalog photography; never customer private uploads)
  app.get(
    '/api/admin/media',
    requireAdminPermission('media:manage'),
    (_req: AuthedRequest, res: Response) => {
      const assets: Array<{
        filename: string;
        url: string;
        source: 'uploads' | 'catalog';
        size: number;
        updatedAt: string;
        deletable: boolean;
      }> = [];

      const imageExtRegex = /\.(jpe?g|png|webp)$/i;

      if (fs.existsSync(uploadsDir)) {
        for (const entry of fs.readdirSync(uploadsDir)) {
          if (!imageExtRegex.test(entry)) continue;
          const fullPath = path.join(uploadsDir, entry);
          const stat = fs.statSync(fullPath);
          if (!stat.isFile()) continue;
          assets.push({
            filename: entry,
            url: `/uploads/${entry}`,
            source: 'uploads',
            size: stat.size,
            updatedAt: stat.mtime.toISOString(),
            deletable: true,
          });
        }
      }

      if (fs.existsSync(catalogAssetsDir)) {
        for (const entry of fs.readdirSync(catalogAssetsDir)) {
          if (!imageExtRegex.test(entry)) continue;
          const fullPath = path.join(catalogAssetsDir, entry);
          const stat = fs.statSync(fullPath);
          if (!stat.isFile()) continue;
          assets.push({
            filename: entry,
            url: `/assets/aistudio/${entry}`,
            source: 'catalog',
            size: stat.size,
            updatedAt: stat.mtime.toISOString(),
            deletable: false,
          });
        }
      }

      assets.sort((a, b) => {
        if (a.source !== b.source) return a.source === 'uploads' ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });

      res.json({ assets });
    }
  );

  // Protected JPG/JPEG/PNG/WebP product image upload endpoint
  app.post(
    '/api/admin/upload',
    requireAdminPermission('media:manage'),
    (req: Request, res: Response, next: NextFunction) => {
      upload.single('image')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Upload rejected.' });
          return;
        }
        next();
      });
    },
    (req: AuthedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }

      if (!hasValidImageSignature(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Invalid JPG, PNG, or WebP binary file signature.' });
        return;
      }

      const ext =
        file.mimetype === 'image/png'
          ? '.png'
          : file.mimetype === 'image/webp'
          ? '.webp'
          : '.jpg';
      const safeFilename = `product_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
      const destination = path.resolve(uploadsDir, safeFilename);
      if (!destination.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(destination, file.buffer);

      res.status(201).json({
        url: `/uploads/${safeFilename}`,
        filename: safeFilename,
        size: file.size,
        mimetype: file.mimetype,
      });
    }
  );

  // Protected delete endpoint for unused uploaded product images (confined strictly to public/uploads)
  app.delete(
    '/api/admin/media/:filename',
    requireAdminPermission('media:manage'),
    (req: AuthedRequest, res: Response) => {
      const rawFilename = String(req.params.filename || '');
      if (!/^[a-zA-Z0-9._-]+$/.test(rawFilename) || rawFilename.includes('..')) {
        res.status(400).json({ error: 'Invalid media filename.' });
        return;
      }

      const targetPath = path.resolve(uploadsDir, rawFilename);
      if (!targetPath.startsWith(uploadsDir + path.sep)) {
        res.status(403).json({ error: 'Path access denied.' });
        return;
      }

      if (!fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Uploaded media file not found.' });
        return;
      }

      fs.unlinkSync(targetPath);
      res.json({ deleted: true, filename: rawFilename });
    }
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Bouquet Studio 30 server listening on http://localhost:${PORT}`);
    console.log(`ADMIN_SECRET_PASSWORD: ${adminPasswordHash ? 'Configured' : 'Missing'}`);
    console.log(
      `ADMIN_SESSION_SECRET: ${
        process.env.ADMIN_SESSION_SECRET?.trim() ? 'Configured' : 'Missing'
      }`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
