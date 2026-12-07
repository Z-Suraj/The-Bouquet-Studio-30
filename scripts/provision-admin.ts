import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizeAdminRole, ROLE_LABELS } from '../src/utils/adminAuth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function parseCliArgs(argv: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eqIndex = arg.indexOf('=');
    if (eqIndex !== -1) {
      result[arg.slice(2, eqIndex)] = arg.slice(eqIndex + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      result[arg.slice(2)] = argv[i + 1];
      i += 1;
    } else {
      result[arg.slice(2)] = 'true';
    }
  }
  return result;
}

function loadServiceAccount(): ServiceAccount {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (inlineJson) {
    return JSON.parse(inlineJson) as ServiceAccount;
  }

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credPath) {
    throw new Error(
      'Missing credentials. Set GOOGLE_APPLICATION_CREDENTIALS to your Firebase service account JSON path, or set FIREBASE_SERVICE_ACCOUNT_JSON.'
    );
  }

  const resolved = path.isAbsolute(credPath) ? credPath : path.resolve(ROOT_DIR, credPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Service account file not found at: ${resolved}`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8')) as ServiceAccount;
}

function loadAppletConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('firebase-applet-config.json not found.');
  }
  return JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: [
        'https://www.googleapis.com/auth/identitytoolkit',
        'https://www.googleapis.com/auth/datastore',
      ].join(' '),
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    })
  ).toString('base64url');

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(sa.private_key).toString('base64url');
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to obtain Google OAuth token (${res.status}): ${errText}`);
  }
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error('OAuth response did not contain access_token.');
  return body.access_token;
}

async function lookupOrCreateUser(params: {
  projectId: string;
  accessToken: string;
  email: string;
  password?: string;
  displayName: string;
}): Promise<{ localId: string; email: string; emailVerified: boolean }> {
  const baseUrl = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(params.projectId)}`;
  const lookupRes = await fetch(`${baseUrl}/accounts:lookup`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: [params.email] }),
  });

  if (lookupRes.ok) {
    const lookupBody = (await lookupRes.json()) as {
      users?: Array<{ localId: string; email: string; emailVerified?: boolean }>;
    };
    const existing = lookupBody.users?.[0];
    if (existing?.localId) {
      return {
        localId: existing.localId,
        email: existing.email,
        emailVerified: Boolean(existing.emailVerified),
      };
    }
  }

  if (!params.password || params.password.length < 8) {
    throw new Error(
      `No existing Firebase Auth account found for ${params.email}. Provide --password (minimum 8 characters) to create the account.`
    );
  }

  const createRes = await fetch(`${baseUrl}/accounts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      displayName: params.displayName,
      emailVerified: true,
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create Firebase user (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as { localId: string; email: string };
  return { localId: created.localId, email: created.email, emailVerified: true };
}

async function setCustomClaims(params: {
  projectId: string;
  accessToken: string;
  localId: string;
  role: string;
  displayName: string;
}): Promise<void> {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
    params.projectId
  )}/accounts:update`;

  const claims = {
    role: params.role,
    admin: params.role === 'owner',
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      localId: params.localId,
      displayName: params.displayName,
      emailVerified: true,
      customAttributes: JSON.stringify(claims),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to set Firebase custom claims (${res.status}): ${errText}`);
  }
}

async function upsertFirestoreAdminDoc(params: {
  projectId: string;
  databaseId: string;
  accessToken: string;
  uid: string;
  email: string;
  displayName: string;
  role: string;
}): Promise<void> {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    params.projectId
  )}/databases/${encodeURIComponent(params.databaseId)}/documents/admins/${encodeURIComponent(params.uid)}`;

  const nowIso = new Date().toISOString();
  const res = await fetch(docUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        uid: { stringValue: params.uid },
        email: { stringValue: params.email.toLowerCase() },
        displayName: { stringValue: params.displayName },
        role: { stringValue: params.role },
        active: { booleanValue: true },
        createdAt: { timestampValue: nowIso },
        updatedAt: { timestampValue: nowIso },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to sync /admins/${params.uid} in Firestore (${res.status}): ${errText}`);
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const email = (args.email || process.env.PROVISION_ADMIN_EMAIL || '').trim();
  const password = args.password || process.env.PROVISION_ADMIN_PASSWORD;
  const displayName = (args['display-name'] || args.name || 'Anushka').trim();
  const rawRole = args.role || 'owner';
  const role = normalizeAdminRole(rawRole);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(
      'Usage: npm run provision:admin -- --email <admin-email> --role <owner|store_manager|order_manager|product_manager> [--password <initial-password>] [--display-name <name>]'
    );
    process.exit(1);
  }

  if (!role || role === 'admin') {
    console.error('Invalid role. Allowed roles: owner, store_manager, order_manager, product_manager');
    process.exit(1);
  }

  const sa = loadServiceAccount();
  const appletConfig = loadAppletConfig();
  const projectId = appletConfig.projectId || sa.project_id;
  const databaseId = appletConfig.firestoreDatabaseId || '(default)';

  const accessToken = await getGoogleAccessToken(sa);
  const user = await lookupOrCreateUser({
    projectId,
    accessToken,
    email,
    password,
    displayName,
  });

  await setCustomClaims({
    projectId,
    accessToken,
    localId: user.localId,
    role,
    displayName,
  });

  await upsertFirestoreAdminDoc({
    projectId,
    databaseId,
    accessToken,
    uid: user.localId,
    email: user.email,
    displayName,
    role,
  });

  console.log(`Provisioned ${ROLE_LABELS[role]} (${role}) successfully:`);
  console.log(`  UID: ${user.localId}`);
  console.log(`  Email: ${user.email}`);
  console.log(`  Custom Claims: { role: "${role}", admin: ${role === 'owner'} }`);
  console.log(`  Firestore Registry: /admins/${user.localId} (active: true)`);
}

main().catch((err) => {
  console.error('Provisioning failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
