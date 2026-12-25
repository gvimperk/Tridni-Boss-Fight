import {
  get,
  onValue,
  ref,
  remove,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { BOT_ROSTER } from '../data/bosses';
import { DEFAULT_QUIZZES } from '../data/defaultQuizzes';
import {
  calculateBossMaxHp,
  calculateClassShieldMax,
  generateRoomCode,
  normalizeRoomCode,
  TEACHER_LIBRARY_PIN,
} from '../game/rules';
import type {
  AvatarIconId,
  BossId,
  Player,
  PlayerAnswer,
  Question,
  QuizPack,
  RoomState,
} from '../types/game';
import { getRealtimeDb } from './firebaseConfig';

// Výhradní cesty v Firebase Realtime Database dle zadání
const ROOMS_ROOT = 'apps/boss-fight/rooms';
const QUIZZES_ROOT = 'apps/boss-fight/quizzes';
const ROOM_TTL_MS = 24 * 60 * 60 * 1000; // 24 hodin

const LOCAL_QUIZZES_KEY = 'bossfight_local_quizzes_v1';
const LOCAL_ROOM_PREFIX = 'bossfight_local_room_';
const CREATED_ROOMS_INDEX_KEY = 'bossfight_created_rooms_v1';

/** Vytvoří objekt 8 simulovaných botů pro okamžité vyzkoušení třídy. */
export const createDemoBotsMap = (): Record<string, Player> => {
  const now = Date.now();
  const bots: Record<string, Player> = {};
  BOT_ROSTER.forEach((b, idx) => {
    const id = `bot-${idx + 1}`;
    bots[id] = {
      id,
      name: b.name,
      color: b.color,
      icon: b.icon,
      isBot: true,
      joinedAt: now + idx * 120,
      totalDamage: 0,
      correctCount: 0,
      answeredCount: 0,
      accuracySum: 0,
      currentStreak: 0,
      maxStreak: 0,
    };
  });
  return bots;
};

/**
 * Vygeneruje realistickou odpověď jednoho bota na danou otázku
 * na základě jeho dovednostního profilu.
 */
export const generateBotAnswerValue = (
  question: Question,
  botIndex: number
): number | boolean => {
  const skill = BOT_ROSTER[botIndex % BOT_ROSTER.length]?.skill ?? 0.78;
  const isSmart = Math.random() < skill;

  if (question.type === 'mcq') {
    const correct = question.correctIndex ?? 0;
    if (isSmart) return correct;
    const wrongChoices = [0, 1, 2, 3].filter((c) => c !== correct);
    return wrongChoices[Math.floor(Math.random() * wrongChoices.length)];
  }

  if (question.type === 'truefalse') {
    const correct = question.correctBool ?? true;
    return isSmart ? correct : !correct;
  }

  // Posuvník: chytrý bot se strefí blízko cíle, méně přesný více vedle
  const min = question.min ?? 0;
  const max = question.max ?? 100;
  const step = question.step ?? 1;
  const target = question.correctNumber ?? Math.round((min + max) / 2);
  const tol = Math.max(step, question.tolerance ?? Math.round((max - min) * 0.08));
  const spread = isSmart ? tol * 1.15 : (max - min) * 0.35;
  const raw = target + (Math.random() * 2 - 1) * spread;
  const snapped = Math.round((raw - min) / step) * step + min;
  return Math.max(min, Math.min(max, snapped));
};

/** Zaznamená vytvořenou místnost pro bezpečný úklid po 24 hodinách bez nutnosti číst rodičovský uzel /rooms. */
const trackCreatedRoom = (roomCode: string, createdAt: number): void => {
  try {
    const raw = localStorage.getItem(CREATED_ROOMS_INDEX_KEY);
    const list: { code: string; createdAt: number }[] = raw ? JSON.parse(raw) : [];
    const next = [
      ...list.filter((r) => r.code !== roomCode),
      { code: roomCode, createdAt },
    ];
    localStorage.setItem(CREATED_ROOMS_INDEX_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
};

/** Smaže staré místnosti starší než 24 hodin po jednotlivých klíčích $roomId (vyhovuje přísným Firebase pravidlům). */
export const cleanupExpiredRooms = async (): Promise<void> => {
  const db = getRealtimeDb();
  if (!db) return;
  try {
    const raw = localStorage.getItem(CREATED_ROOMS_INDEX_KEY);
    if (!raw) return;
    const list: { code: string; createdAt: number }[] = JSON.parse(raw);
    const cutoff = Date.now() - ROOM_TTL_MS;
    const expired = list.filter((r) => r.createdAt < cutoff);
    const active = list.filter((r) => r.createdAt >= cutoff);

    if (expired.length > 0) {
      await Promise.allSettled(
        expired.map((r) => remove(ref(db, `${ROOMS_ROOT}/${r.code}`)))
      );
      localStorage.setItem(CREATED_ROOMS_INDEX_KEY, JSON.stringify(active));
    }
  } catch {
    // Tiché ignorování při offline nebo omezených pravidlech
  }
};

/** Uloží zrcadlo lokální místnosti do localStorage (pro lokální Demo s boty i test v druhé záložce). */
const saveLocalRoom = (room: RoomState): void => {
  try {
    localStorage.setItem(`${LOCAL_ROOM_PREFIX}${room.roomCode}`, JSON.stringify(room));
  } catch {
    // Ignore storage quota errors
  }
};

const loadLocalRoom = (roomCode: string): RoomState | null => {
  try {
    const raw = localStorage.getItem(`${LOCAL_ROOM_PREFIX}${roomCode}`);
    return raw ? (JSON.parse(raw) as RoomState) : null;
  } catch {
    return null;
  }
};

const removeLocalRoom = (roomCode: string): void => {
  try {
    localStorage.removeItem(`${LOCAL_ROOM_PREFIX}${roomCode}`);
  } catch {
    // Ignore
  }
};

/** Vytvoří novou herní místnost v cloudu (nebo lokálně v Demo režimu). */
export const createRoom = async (params: {
  bossId: BossId;
  quiz: QuizPack;
  roundDurationSec: 15 | 20 | 30;
  demoBots: boolean;
}): Promise<{ room: RoomState; cloudConnected: boolean }> => {
  const roomCode = generateRoomCode();
  const players = params.demoBots ? createDemoBotsMap() : {};
  const initialCount = Math.max(1, Object.keys(players).length);

  const room: RoomState = {
    roomCode,
    createdAt: Date.now(),
    phase: 'lobby',
    bossId: params.bossId,
    bossMaxHp: calculateBossMaxHp(initialCount, params.quiz.questions.length),
    bossHp: calculateBossMaxHp(initialCount, params.quiz.questions.length),
    shieldMax: calculateClassShieldMax(params.quiz.questions.length),
    shieldHp: calculateClassShieldMax(params.quiz.questions.length),
    roundDurationSec: params.roundDurationSec,
    currentQuestionIndex: 0,
    questionStartedAt: 0,
    quiz: params.quiz,
    demoBots: params.demoBots,
    players,
    answers: {},
    lastEvaluation: null,
    outcome: null,
  };

  saveLocalRoom(room);

  const db = getRealtimeDb();
  if (!db || params.demoBots) {
    return { room, cloudConnected: false };
  }

  try {
    // Úklid místností starších než 24 hodin při založení nové místnosti
    void cleanupExpiredRooms();
    await set(ref(db, `${ROOMS_ROOT}/${roomCode}`), room);
    trackCreatedRoom(roomCode, room.createdAt);
    return { room, cloudConnected: true };
  } catch {
    return { room, cloudConnected: false };
  }
};

/** Aktualizuje stav místnosti (učitel -> Firebase nebo lokální úložiště). */
export const syncRoomState = async (
  room: RoomState,
  useCloud: boolean
): Promise<void> => {
  saveLocalRoom(room);
  if (!useCloud) return;
  const db = getRealtimeDb();
  if (!db) return;
  try {
    await set(ref(db, `${ROOMS_ROOT}/${room.roomCode}`), room);
  } catch {
    // Fallback už běží lokálně
  }
};

/** Odstraní místnost po ukončení bitvy učitelem. */
export const deleteRoom = async (roomCode: string, useCloud: boolean): Promise<void> => {
  removeLocalRoom(roomCode);
  if (!useCloud) return;
  const db = getRealtimeDb();
  if (!db) return;
  try {
    await remove(ref(db, `${ROOMS_ROOT}/${roomCode}`));
  } catch {
    // Ignore
  }
};

/** Bezpečně převede pole nebo objekt z Firebase RTDB (kde prázdná pole mizí) zpět na pole. */
const toArray = <T,>(val: T[] | Record<string, T> | undefined | null): T[] => {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((item): item is T => item !== undefined && item !== null);
  if (typeof val === 'object') return Object.values(val);
  return [];
};

/**
 * Normalizuje stav místnosti načtený z Firebase Realtime Database.
 * Firebase RTDB automaticky maže prázdná pole ([]) a prázdné objekty ({}),
 * takže např. po kole se samými špatnými odpověďmi přijde lastEvaluation.shots jako undefined.
 */
export const normalizeRoomState = (raw: RoomState): RoomState => {
  // Firebase může numerické klíče answers ("0", "1") vrátit jako pole — převedeme zpět na mapu
  const rawAnswers = raw.answers as unknown;
  const normalizedAnswers: Record<string, Record<string, PlayerAnswer>> = {};
  if (Array.isArray(rawAnswers)) {
    rawAnswers.forEach((entry, idx) => {
      if (entry && typeof entry === 'object') {
        normalizedAnswers[String(idx)] = entry as Record<string, PlayerAnswer>;
      }
    });
  } else if (rawAnswers && typeof rawAnswers === 'object') {
    Object.entries(rawAnswers as Record<string, Record<string, PlayerAnswer>>).forEach(
      ([k, v]) => {
        if (v && typeof v === 'object') {
          normalizedAnswers[k] = v;
        }
      }
    );
  }

  const normalizedEval = raw.lastEvaluation
    ? {
        ...raw.lastEvaluation,
        shots: toArray(raw.lastEvaluation.shots),
        fastestShooters: toArray(raw.lastEvaluation.fastestShooters),
        distribution: toArray(raw.lastEvaluation.distribution),
      }
    : null;

  const normalizedQuestions = toArray(raw.quiz?.questions).map((q) =>
    q.type === 'mcq' && q.options
      ? { ...q, options: toArray(q.options) as [string, string, string, string] }
      : q
  );

  return {
    ...raw,
    quiz: {
      ...raw.quiz,
      questions: normalizedQuestions,
    },
    players: raw.players && typeof raw.players === 'object' ? raw.players : {},
    answers: normalizedAnswers,
    lastEvaluation: normalizedEval,
    outcome: raw.outcome ?? null,
  };
};

/** Přihlásí odběr živých změn místnosti (Firebase RTDB nebo localStorage storage události). */
export const subscribeToRoom = (
  roomCode: string,
  useCloud: boolean,
  onRoomChange: (room: RoomState | null) => void
): (() => void) => {
  const code = normalizeRoomCode(roomCode);
  const db = useCloud ? getRealtimeDb() : null;

  if (db) {
    const roomRef = ref(db, `${ROOMS_ROOT}/${code}`);
    const unsub: Unsubscribe = onValue(
      roomRef,
      (snap) => {
        if (!snap.exists()) {
          onRoomChange(null);
          return;
        }
        onRoomChange(normalizeRoomState(snap.val() as RoomState));
      },
      () => {
        const local = loadLocalRoom(code);
        onRoomChange(local ? normalizeRoomState(local) : null);
      }
    );
    return () => unsub();
  }

  // Lokální synchronizace přes localStorage (pro multi-tab testování i offline Demo)
  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === `${LOCAL_ROOM_PREFIX}${code}`) {
      const local = loadLocalRoom(code);
      onRoomChange(local ? normalizeRoomState(local) : null);
    }
  };
  window.addEventListener('storage', handleStorage);
  return () => window.removeEventListener('storage', handleStorage);
};

/** Připojí žáka do místnosti (ověří existenci v Firebase nebo v lokální místnosti). */
export const joinRoomAsStudent = async (params: {
  roomCode: string;
  name: string;
  color: string;
  icon: AvatarIconId;
}): Promise<
  | { ok: true; player: Player; room: RoomState; isCloud: boolean }
  | { ok: false; error: string }
> => {
  const code = normalizeRoomCode(params.roomCode);
  if (code.length !== 4) {
    return { ok: false, error: 'Zadej platný 4místný kód místnosti z tabule.' };
  }

  const playerId = `stu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const player: Player = {
    id: playerId,
    name: params.name,
    color: params.color,
    icon: params.icon,
    isBot: false,
    joinedAt: Date.now(),
    totalDamage: 0,
    correctCount: 0,
    answeredCount: 0,
    accuracySum: 0,
    currentStreak: 0,
    maxStreak: 0,
  };

  // 1) Zkusíme nejprve Firebase Realtime Database
  const db = getRealtimeDb();
  if (db) {
    try {
      const roomRef = ref(db, `${ROOMS_ROOT}/${code}`);
      const snap = await get(roomRef);
      if (snap.exists()) {
        const room = normalizeRoomState(snap.val() as RoomState);
        await set(ref(db, `${ROOMS_ROOT}/${code}/players/${playerId}`), player);
        return {
          ok: true,
          player,
          room: {
            ...room,
            players: { ...room.players, [playerId]: player },
          },
          isCloud: true,
        };
      }
    } catch {
      // Zkusíme lokální fallback níže
    }
  }

  // 2) Zkusíme lokální místnost v prohlížeči
  const localRoom = loadLocalRoom(code);
  if (localRoom) {
    const updated: RoomState = {
      ...localRoom,
      players: { ...(localRoom.players ?? {}), [playerId]: player },
    };
    saveLocalRoom(updated);
    return { ok: true, player, room: updated, isCloud: false };
  }

  return {
    ok: false,
    error: `Místnost „${code}“ nebyla nalezena. Zkontroluj kód na tabuli nebo vyzkoušej Demo režim.`,
  };
};

/** Odešle odpověď žáka v aktivním kole. */
export const submitStudentAnswer = async (params: {
  roomCode: string;
  questionIndex: number;
  answer: PlayerAnswer;
  isCloud: boolean;
}): Promise<void> => {
  const code = normalizeRoomCode(params.roomCode);
  const { questionIndex, answer, isCloud } = params;

  if (isCloud) {
    const db = getRealtimeDb();
    if (db) {
      try {
        await set(
          ref(db, `${ROOMS_ROOT}/${code}/answers/${questionIndex}/${answer.playerId}`),
          answer
        );
        return;
      } catch {
        // Fallback lokálně
      }
    }
  }

  const localRoom = loadLocalRoom(code);
  if (localRoom) {
    const qKey = String(questionIndex);
    const updated: RoomState = {
      ...localRoom,
      answers: {
        ...(localRoom.answers ?? {}),
        [qKey]: {
          ...((localRoom.answers ?? {})[qKey] ?? {}),
          [answer.playerId]: answer,
        },
      },
    };
    saveLocalRoom(updated);
  }
};

/** Změna konfigurace v lobby přes atomický update (používá se v cloud režimu). */
export const updateRoomFields = async (
  roomCode: string,
  partial: Partial<RoomState>,
  useCloud: boolean
): Promise<void> => {
  const local = loadLocalRoom(roomCode);
  if (local) {
    saveLocalRoom({ ...local, ...partial });
  }
  if (!useCloud) return;
  const db = getRealtimeDb();
  if (!db) return;
  try {
    await update(ref(db, `${ROOMS_ROOT}/${roomCode}`), partial);
  } catch {
    // Ignore
  }
};

// ============================================================================
// SPOLEČNÁ ŠKOLNÍ KNIHOVNA SAD OTÁZEK (vestavěné + localStorage + Firebase RTDB)
// ============================================================================

const readLocalCustomQuizzes = (): QuizPack[] => {
  try {
    const raw = localStorage.getItem(LOCAL_QUIZZES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QuizPack[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalCustomQuizzes = (list: QuizPack[]): void => {
  try {
    localStorage.setItem(LOCAL_QUIZZES_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
};

/** Načte všechny dostupné sady: 3 vestavěné + lokální vlastní + společnou školní knihovnu z Firebase. */
export const loadAllQuizzes = async (): Promise<QuizPack[]> => {
  const mergedMap = new Map<string, QuizPack>();
  DEFAULT_QUIZZES.forEach((q) => mergedMap.set(q.id, q));
  readLocalCustomQuizzes().forEach((q) => mergedMap.set(q.id, { ...q, isBuiltIn: false }));

  const db = getRealtimeDb();
  if (db) {
    try {
      const snap = await get(ref(db, QUIZZES_ROOT));
      if (snap.exists()) {
        const remote = snap.val() as Record<string, QuizPack>;
        Object.values(remote).forEach((q) => {
          if (q && q.id && Array.isArray(q.questions) && q.questions.length > 0) {
            mergedMap.set(q.id, { ...q, isBuiltIn: false });
          }
        });
      }
    } catch {
      // Offline nebo omezená pravidla — máme lokální + vestavěné sady
    }
  }

  return Array.from(mergedMap.values());
};

/** Uloží sadu lokálně v prohlížeči učitele (okamžitě dostupná i bez internetu). */
export const saveQuizLocally = (quiz: QuizPack): QuizPack[] => {
  const existing = readLocalCustomQuizzes().filter((q) => q.id !== quiz.id);
  const next = [{ ...quiz, isBuiltIn: false }, ...existing];
  writeLocalCustomQuizzes(next);
  return next;
};

/**
 * Uloží sadu do společné školní knihovny v Firebase pod cestu "apps/boss-fight/quizzes/{quizId}".
 * Chráněno učitelským PINem (2026).
 */
export const saveQuizToSharedLibrary = async (
  quiz: QuizPack,
  pin: string
): Promise<{ ok: true; savedToCloud: boolean } | { ok: false; error: string }> => {
  if (pin.trim() !== TEACHER_LIBRARY_PIN) {
    return {
      ok: false,
      error: 'Neplatný učitelský PIN. Pro uložení do společné školní knihovny zadej PIN 2026.',
    };
  }

  const cleanQuiz: QuizPack = {
    ...quiz,
    id: quiz.id.startsWith('builtin-') ? `school-${Date.now()}` : quiz.id,
    isBuiltIn: false,
    createdAt: Date.now(),
  };

  saveQuizLocally(cleanQuiz);

  const db = getRealtimeDb();
  if (!db) {
    return { ok: true, savedToCloud: false };
  }

  try {
    await set(ref(db, `${QUIZZES_ROOT}/${cleanQuiz.id}`), cleanQuiz);
    return { ok: true, savedToCloud: true };
  } catch {
    return { ok: true, savedToCloud: false };
  }
};
