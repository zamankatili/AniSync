import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  CONFESSION_COMMENT_MAX,
  CONFESSION_TEXT_MAX,
  CONFESSION_TEXT_MIN,
  confessionCommentFromFirestore,
  confessionModerationRowFromFirestore,
  confessionNoteFromFirestore,
  generateConfessionAlias,
  type ConfessionColor,
  type ConfessionComment,
  type ConfessionModerationRow,
  type ConfessionNote,
  type ConfessionReaction,
  type ConfessionReactionState,
  type ConfessionTopic,
} from '../data/confessions';

export const CONFESSIONS_PAGE_LIMIT = 100;
export const CONFESSION_COMMENTS_LIMIT = 200;

const EMPTY_REACTIONS: ConfessionReactionState = { hearts: false, gasps: false, same: false };
const REPORT_REASONS = ['spam', 'harassment', 'hate', 'other'] as const;
export type ConfessionReportReason = (typeof REPORT_REASONS)[number];

export type ConfessionErrorKind =
  | 'auth'
  | 'permission'
  | 'offline'
  | 'not_found'
  | 'conflict'
  | 'invalid'
  | 'unknown';

export class ConfessionAuthError extends Error {
  readonly code = 'confession/unauthenticated';
  constructor() {
    super('Sign in required');
    this.name = 'ConfessionAuthError';
  }
}

export class ConfessionValidationError extends Error {
  readonly code = 'confession/invalid-argument';
  constructor(message: string) {
    super(message);
    this.name = 'ConfessionValidationError';
  }
}

export class ConfessionNotFoundError extends Error {
  readonly code = 'confession/not-found';
  constructor() {
    super('Confession not found');
    this.name = 'ConfessionNotFoundError';
  }
}

const errorCode = (error: unknown): string => {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
};

export const classifyConfessionError = (error: unknown): ConfessionErrorKind => {
  const code = errorCode(error);
  if (code === 'confession/unauthenticated' || code === 'auth/unauthenticated') return 'auth';
  if (code === 'confession/invalid-argument') return 'invalid';
  if (code === 'confession/not-found' || code === 'not-found') return 'not_found';
  if (code === 'permission-denied') return 'permission';
  if (code === 'unavailable' || code === 'deadline-exceeded' || code === 'cancelled') return 'offline';
  if (code === 'already-exists' || code === 'aborted' || code === 'failed-precondition') return 'conflict';
  if (
    typeof navigator !== 'undefined' &&
    navigator.onLine === false &&
    (code === '' || code === 'unavailable')
  ) {
    return 'offline';
  }
  return 'unknown';
};

/** UI'nin `t()` ile çevireceği hata anahtarı. */
export const confessionErrorKey = (error: unknown): string => {
  const kind = classifyConfessionError(error);
  return `confession_error_${kind}`;
};

const requireSignedInUser = () => {
  const user = auth.currentUser;
  if (!user) throw new ConfessionAuthError();
  return user;
};

const trimNoteText = (value: string): string => {
  const text = value.trim();
  if (text.length < CONFESSION_TEXT_MIN || text.length > CONFESSION_TEXT_MAX) {
    throw new ConfessionValidationError('Invalid confession length');
  }
  return text;
};

const trimCommentText = (value: string): string => {
  const text = value.trim();
  if (text.length < 1 || text.length > CONFESSION_COMMENT_MAX) {
    throw new ConfessionValidationError('Invalid comment length');
  }
  return text;
};

const toReactionState = (data: Record<string, unknown> | undefined): ConfessionReactionState => ({
  hearts: data?.hearts === true,
  gasps: data?.gasps === true,
  same: data?.same === true,
});

/** Paylaşımlı pano: yalnız görünür notları canlı dinler (en yeni 100). */
export const subscribeConfessionNotes = (
  onNotes: (notes: ConfessionNote[]) => void,
  onError: (error: unknown) => void,
): (() => void) => {
  const notesQuery = query(
    collection(db, 'confessions'),
    where('status', '==', 'visible'),
    orderBy('createdAt', 'desc'),
    limit(CONFESSIONS_PAGE_LIMIT),
  );
  return onSnapshot(
    notesQuery,
    (snapshot) => {
      const notes: ConfessionNote[] = [];
      snapshot.forEach((docSnap) => {
        const note = confessionNoteFromFirestore(docSnap.id, docSnap.data());
        if (note) notes.push(note);
      });
      onNotes(notes);
    },
    (error) => onError(error),
  );
};

/** Bir notun görünür yorumlarını canlı dinler (eskiden yeniye). */
export const subscribeConfessionComments = (
  noteId: string,
  onComments: (comments: ConfessionComment[]) => void,
  onError: (error: unknown) => void,
): (() => void) => {
  const commentsQuery = query(
    collection(db, 'confessions', noteId, 'comments'),
    where('status', '==', 'visible'),
    orderBy('createdAt', 'asc'),
    limit(CONFESSION_COMMENTS_LIMIT),
  );
  return onSnapshot(
    commentsQuery,
    (snapshot) => {
      const comments: ConfessionComment[] = [];
      snapshot.forEach((docSnap) => {
        const comment = confessionCommentFromFirestore(docSnap.id, docSnap.data());
        if (comment) comments.push(comment);
      });
      onComments(comments);
    },
    (error) => onError(error),
  );
};

export interface CreateConfessionInput {
  text: string;
  topic: ConfessionTopic;
  color: ConfessionColor;
}

/**
 * Yeni itirafı `confessions/{id}` + `private/author` batch'i olarak yazar.
 * Yazar uid'i herkese açık belgeye hiç girmez; panoda yalnız takma ad görünür.
 */
export const createConfessionNote = async (
  input: CreateConfessionInput,
): Promise<{ noteId: string; authorAlias: string }> => {
  const user = requireSignedInUser();
  const text = trimNoteText(input.text);
  const authorAlias = generateConfessionAlias();
  const noteRef = doc(collection(db, 'confessions'));
  const batch = writeBatch(db);
  batch.set(noteRef, {
    text,
    topic: input.topic,
    color: input.color,
    authorAlias,
    createdAt: serverTimestamp(),
    hearts: 0,
    gasps: 0,
    same: 0,
    commentCount: 0,
    reportCount: 0,
    status: 'visible',
  });
  batch.set(doc(db, 'confessions', noteRef.id, 'private', 'author'), {
    authorUid: user.uid,
  });
  await batch.commit();
  return { noteId: noteRef.id, authorAlias };
};

/**
 * Kullanıcının bu nottaki tepki bayraklarını okur. Giriş yoksa hepsi false.
 * Yalnız kendi reaction belgesi okunur (kurallar başkasınınkini reddeder).
 */
export const getMyConfessionReactions = async (
  noteId: string,
): Promise<ConfessionReactionState> => {
  const user = auth.currentUser;
  if (!user) return { ...EMPTY_REACTIONS };
  const snap = await getDoc(doc(db, 'confessions', noteId, 'reactions', user.uid));
  return snap.exists() ? toReactionState(snap.data()) : { ...EMPTY_REACTIONS };
};

/**
 * Tepkiyi açar/kapatır: reaction belgesi + not sayacı tek transaction'da
 * güncellenir; kurallar +1/-1'i bu belge değişimine bağlar.
 */
export const toggleConfessionReaction = async (
  noteId: string,
  reaction: ConfessionReaction,
): Promise<{ active: boolean }> => {
  const user = requireSignedInUser();
  const noteRef = doc(db, 'confessions', noteId);
  const reactionRef = doc(db, 'confessions', noteId, 'reactions', user.uid);
  return runTransaction(db, async (transaction) => {
    const noteSnap = await transaction.get(noteRef);
    const reactionSnap = await transaction.get(reactionRef);
    if (!noteSnap.exists() || noteSnap.data().status !== 'visible') {
      throw new ConfessionNotFoundError();
    }
    const previous = toReactionState(reactionSnap.exists() ? reactionSnap.data() : undefined);
    const active = !previous[reaction];
    transaction.set(reactionRef, { ...previous, [reaction]: active });
    transaction.update(noteRef, { [reaction]: increment(active ? 1 : -1) });
    return { active };
  });
};

/** Yeni yorum + not.commentCount/lastCommentId aynı batch'te yazılır. */
export const addConfessionComment = async (
  noteId: string,
  rawText: string,
): Promise<{ commentId: string; authorAlias: string }> => {
  requireSignedInUser();
  const text = trimCommentText(rawText);
  const authorAlias = generateConfessionAlias();
  const commentRef = doc(collection(db, 'confessions', noteId, 'comments'));
  const batch = writeBatch(db);
  batch.set(commentRef, {
    text,
    authorAlias,
    createdAt: serverTimestamp(),
    likes: 0,
    status: 'visible',
  });
  batch.update(doc(db, 'confessions', noteId), {
    commentCount: increment(1),
    lastCommentId: commentRef.id,
  });
  await batch.commit();
  return { commentId: commentRef.id, authorAlias };
};

/** Yorum beğenisini açar/kapatır: like belgesi + comment.likes tek transaction. */
export const toggleConfessionCommentLike = async (
  noteId: string,
  commentId: string,
): Promise<{ liked: boolean }> => {
  const user = requireSignedInUser();
  const commentRef = doc(db, 'confessions', noteId, 'comments', commentId);
  const likeRef = doc(db, 'confessions', noteId, 'comments', commentId, 'likes', user.uid);
  return runTransaction(db, async (transaction) => {
    const commentSnap = await transaction.get(commentRef);
    const likeSnap = await transaction.get(likeRef);
    if (!commentSnap.exists() || commentSnap.data().status !== 'visible') {
      throw new ConfessionNotFoundError();
    }
    if (likeSnap.exists()) {
      transaction.delete(likeRef);
      transaction.update(commentRef, { likes: increment(-1) });
      return { liked: false };
    }
    transaction.set(likeRef, { likerUid: user.uid, createdAt: serverTimestamp() });
    transaction.update(commentRef, { likes: increment(1) });
    return { liked: true };
  });
};

/**
 * Kullanıcının bu yorumlardaki beğenilerini okur. Yorum başına tek küçük
 * belge okunur; hata tek tek yutulur (beğeni yokmuş gibi davranılır).
 */
export const fetchMyCommentLikes = async (
  noteId: string,
  commentIds: string[],
): Promise<Set<string>> => {
  const user = auth.currentUser;
  if (!user || commentIds.length === 0) return new Set();
  const results = await Promise.allSettled(
    commentIds.map(async (commentId) => {
      const snap = await getDoc(
        doc(db, 'confessions', noteId, 'comments', commentId, 'likes', user.uid),
      );
      return snap.exists() ? commentId : null;
    }),
  );
  const liked = new Set<string>();
  for (const result of results) {
    if (result.status === 'fulfilled' && result.value) liked.add(result.value);
  }
  return liked;
};

export const hasReportedConfession = async (noteId: string): Promise<boolean> => {
  const user = auth.currentUser;
  if (!user) return false;
  const snap = await getDoc(doc(db, 'confessions', noteId, 'reports', user.uid));
  return snap.exists();
};

/**
 * Gerçek bildirim: kullanıcı başına tek rapor belgesi + not.reportCount +1.
 * Rapor yalnız moderasyon kuyruğuna düşer; notu başkaları için otomatik gizlemez.
 */
export const reportConfession = async (
  noteId: string,
  reason: ConfessionReportReason = 'other',
): Promise<void> => {
  const user = requireSignedInUser();
  if (!REPORT_REASONS.includes(reason)) {
    throw new ConfessionValidationError('Invalid report reason');
  }
  const batch = writeBatch(db);
  batch.set(doc(db, 'confessions', noteId, 'reports', user.uid), {
    noteId,
    reporterUid: user.uid,
    reason,
    status: 'open',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'confessions', noteId), { reportCount: increment(1) });
  await batch.commit();
};

// ─── Admin moderasyon ─────────────────────────────────────────

export type ConfessionModerationAction = 'hide' | 'remove' | 'restore' | 'dismiss';

/** Admin: bildirilen notları rapor sayısına göre sıralı getirir (en fazla 100). */
export const fetchConfessionModerationQueue = async (): Promise<ConfessionModerationRow[]> => {
  const snapshot = await getDocs(query(collection(db, 'confessions'), limit(CONFESSIONS_PAGE_LIMIT)));
  const rows: ConfessionModerationRow[] = [];
  snapshot.forEach((docSnap) => {
    const row = confessionModerationRowFromFirestore(docSnap.id, docSnap.data());
    if (row) rows.push(row);
  });
  return rows
    .filter((row) => row.reportCount > 0)
    .sort((a, b) => {
      if (b.reportCount !== a.reportCount) return b.reportCount - a.reportCount;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
};

/**
 * Admin moderasyon işlemi. Kayıtlar silinmez; durum/rapor sayacı güncellenir
 * (denetim izi ve geri alma için). `dismiss` raporları yok sayar.
 */
export const moderateConfessionNote = async (
  noteId: string,
  action: ConfessionModerationAction,
): Promise<void> => {
  const ref = doc(db, 'confessions', noteId);
  if (action === 'hide') {
    await updateDoc(ref, { status: 'hidden' });
  } else if (action === 'remove') {
    await updateDoc(ref, { status: 'removed' });
  } else if (action === 'restore') {
    await updateDoc(ref, { status: 'visible' });
  } else {
    await updateDoc(ref, { reportCount: 0 });
  }
};
