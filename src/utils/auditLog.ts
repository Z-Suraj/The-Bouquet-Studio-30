import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { AuditLogAction } from '../types/store';
import { sanitizeText } from './commerce';

export interface AuditActor {
  uid: string;
  email: string;
  role: string;
}

export async function recordAdminAuditLog(params: {
  actor: AuditActor | null | undefined;
  action: AuditLogAction;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  if (!db || !isFirebaseConfigured || !params.actor?.uid || !params.actor?.email) {
    return;
  }

  const logId = `AUD_${Date.now()}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const cleanSummary = sanitizeText(params.summary, 480);

  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorUid: sanitizeText(params.actor.uid, 128),
      actorEmail: sanitizeText(params.actor.email, 160),
      actorRole: sanitizeText(params.actor.role || 'owner', 40),
      action: params.action,
      targetType: sanitizeText(params.targetType, 60),
      targetId: sanitizeText(params.targetId, 128),
      summary: cleanSummary || params.action,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit trail write so UI never crashes if offline
  }
}
