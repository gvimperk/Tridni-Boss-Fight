import {
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  LogOut,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BOSS_DEFINITIONS, getBossById } from '../data/bosses';
import {
  calculateBossMaxHp,
  calculateClassShieldMax,
  computeBattleAwards,
  evaluateRound,
} from '../game/rules';
import { isFirebaseConfigured } from '../services/firebaseConfig';
import {
  createDemoBotsMap,
  createRoom,
  deleteRoom,
  generateBotAnswerValue,
  subscribeToRoom,
  syncRoomState,
} from '../services/roomService';
import { soundEngine } from '../services/soundEngine';
import type {
  BossId,
  BossVisualCommand,
  PlayerAnswer,
  QuizPack,
  RoomState,
} from '../types/game';
import { AvatarIcon } from './AvatarIcon';
import { TeacherArenaCanvas } from './TeacherArenaCanvas';

interface TeacherScreenProps {
  quizzes: QuizPack[];
  initialDemoBots?: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenEditor: () => void;
  onExit: () => void;
  onPhaseChange?: (phase: string) => void;
}

const MCQ_COLORS = [
  { letter: 'A', bg: 'bg-[#dc2626]', label: 'text-white' },
  { letter: 'B', bg: 'bg-[#2563eb]', label: 'text-white' },
  { letter: 'C', bg: 'bg-[#d97706]', label: 'text-white' },
  { letter: 'D', bg: 'bg-[#16a34a]', label: 'text-white' },
];

/**
 * Obrazovka učitele pro interaktivní tabuli a projektor.
 * Vykresluje plnou 3D Cartoon arénu, lobby s QR kódem, průběh kola, útoky a pódium.
 */
export function TeacherScreen({
  quizzes,
  initialDemoBots = !isFirebaseConfigured(),
  muted,
  onToggleMute,
  onOpenEditor,
  onExit,
  onPhaseChange,
}: TeacherScreenProps) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [cloudMode, setCloudMode] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [visualCommand, setVisualCommand] = useState<BossVisualCommand | null>(null);
  const [ghostHpPercent, setGhostHpPercent] = useState<number>(100);
  const [shieldFlash, setShieldFlash] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  const cmdCounterRef = useRef<number>(1);
  const roomRef = useRef<RoomState | null>(null);
  const botTimersRef = useRef<number[]>([]);
  const resolvingRef = useRef<boolean>(false);
  const prevPlayerCountRef = useRef<number>(0);

  roomRef.current = room;

  // Oznámení aktuální fáze do dataset.state dokumentu
  useEffect(() => {
    if (!room) return;
    const stateMap: Record<RoomState['phase'], string> = {
      lobby: 'teacher-lobby',
      question: 'teacher-playing',
      review: 'teacher-review',
      finished: 'teacher-victory',
    };
    onPhaseChange?.(stateMap[room.phase]);
  }, [room?.phase, onPhaseChange]);

  // Inicializace místnosti při vstupu učitele
  useEffect(() => {
    let active = true;
    const initialQuiz = quizzes[0];
    if (!initialQuiz) return;

    createRoom({
      bossId: 'malware-drak',
      quiz: initialQuiz,
      roundDurationSec: 20,
      demoBots: initialDemoBots,
    }).then(({ room: created, cloudConnected }) => {
      if (!active) return;
      setRoom(created);
      setCloudMode(cloudConnected);
      setGhostHpPercent(100);
      if (!cloudConnected && !initialDemoBots) {
        setNotice(
          'Firebase není dostupné — automaticky spuštěn lokální režim (Demo s boty lze zapnout vpravo).'
        );
      }
    });

    return () => {
      active = false;
      botTimersRef.current.forEach((t) => window.clearTimeout(t));
      botTimersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Generování QR kódu s parametrem ?join=XXXX přímo v prohlížeči
  useEffect(() => {
    if (!room?.roomCode) return;
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const joinUrl = `${baseUrl}?join=${room.roomCode}`;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0b0e17', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [room?.roomCode]);

  // Odběr živých odpovědí a nových žáků z Firebase / localStorage
  useEffect(() => {
    if (!room?.roomCode) return;
    const unsub = subscribeToRoom(room.roomCode, cloudMode, (remoteRoom) => {
      if (!remoteRoom) return;
      const incomingCount = Object.keys(remoteRoom.players ?? {}).length;
      if (incomingCount > prevPlayerCountRef.current && prevPlayerCountRef.current > 0) {
        soundEngine.playJoin();
      }
      prevPlayerCountRef.current = incomingCount;

      setRoom((prev) => {
        if (!prev) return remoteRoom;
        return {
          ...prev,
          players: remoteRoom.players ?? prev.players,
          answers: remoteRoom.answers ?? prev.answers,
        };
      });
    });
    return () => unsub();
  }, [room?.roomCode, cloudMode]);

  // Zpožděný „ghost“ ukazatel poškození HP Bosse pro výrazný vizuální efekt zásahu
  useEffect(() => {
    if (!room) return;
    const targetPct = Math.max(0, Math.min(100, (room.bossHp / Math.max(1, room.bossMaxHp)) * 100));
    const timer = window.setTimeout(() => {
      setGhostHpPercent(targetPct);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [room?.bossHp, room?.bossMaxHp]);

  // Vyčistí časovače simulovaných botů
  const clearBotTimers = useCallback(() => {
    botTimersRef.current.forEach((t) => window.clearTimeout(t));
    botTimersRef.current = [];
  }, []);

  // Uloží nový stav místnosti do state i do Firebase/localStorage
  const commitRoom = useCallback(
    (next: RoomState, targetCloud = cloudMode) => {
      setRoom(next);
      void syncRoomState(next, targetCloud);
    },
    [cloudMode]
  );

  // Vyhodnocení aktuálního kola: výpočet poškození, střely, Superútok a protiútok Bosse
  const handleResolveRound = useCallback(() => {
    const current = roomRef.current;
    if (!current || current.phase !== 'question' || resolvingRef.current) return;
    resolvingRef.current = true;
    clearBotTimers();

    const qIdx = current.currentQuestionIndex;
    const question = current.quiz.questions[qIdx];
    const playersList = Object.values(current.players);
    const answersForQ = current.answers[String(qIdx)] ?? {};

    const { evaluation, updatedPlayers } = evaluateRound({
      question,
      questionIndex: qIdx,
      players: playersList,
      answersMap: answersForQ,
      roundDurationSec: current.roundDurationSec,
    });

    const nextBossHp = Math.max(0, current.bossHp - evaluation.totalBossDamage);
    const nextShieldHp = Math.max(0, current.shieldHp - evaluation.shieldDamage);

    const nextRoom: RoomState = {
      ...current,
      phase: 'review',
      bossHp: nextBossHp,
      shieldHp: nextShieldHp,
      players: updatedPlayers,
      lastEvaluation: evaluation,
    };

    commitRoom(nextRoom);

    // Zvukové a 3D bojové efekty
    if (evaluation.shots.length > 0) {
      if (evaluation.isSuperAttack) {
        soundEngine.playSuperAttack();
      } else {
        evaluation.shots.slice(0, 6).forEach((_, i) => {
          window.setTimeout(() => soundEngine.playLaserShot(i % 4), i * 85);
        });
      }
      setVisualCommand({
        id: cmdCounterRef.current++,
        type: evaluation.isSuperAttack ? 'super-attack' : 'shots',
        shots: evaluation.shots,
        totalDamage: evaluation.totalBossDamage,
      });
    }

    // Protiútok Bosse proti Štítu třídy při chybných odpovědích
    if (evaluation.shieldDamage > 0 && nextBossHp > 0) {
      const delayMs = evaluation.shots.length > 0 ? 1350 : 250;
      const t = window.setTimeout(() => {
        soundEngine.playShieldHit();
        setShieldFlash(true);
        window.setTimeout(() => setShieldFlash(false), 550);
        setVisualCommand({
          id: cmdCounterRef.current++,
          type: 'counter-attack',
          wrongCount: evaluation.wrongCount,
        });
      }, delayMs);
      botTimersRef.current.push(t);
    }

    // Pokud Boss padl na 0 HP, připravíme vítězné konfety
    if (nextBossHp <= 0) {
      const t = window.setTimeout(() => {
        soundEngine.playVictoryFanfare();
        setVisualCommand({
          id: cmdCounterRef.current++,
          type: 'victory',
        });
      }, 1250);
      botTimersRef.current.push(t);
    }
  }, [clearBotTimers, commitRoom]);

  // Spustí odpovídání simulovaných botů v kole (postupně v reálném čase)
  const scheduleBotAnswers = useCallback(
    (activeRoom: RoomState) => {
      clearBotTimers();
      if (!activeRoom.demoBots) return;
      const qIdx = activeRoom.currentQuestionIndex;
      const question = activeRoom.quiz.questions[qIdx];
      if (!question) return;

      const bots = Object.values(activeRoom.players).filter((p) => p.isBot);
      const maxWaitMs = Math.min(activeRoom.roundDurationSec * 1000 - 1500, 7500);

      bots.forEach((bot, idx) => {
        const delayMs = 950 + Math.round(Math.random() * Math.max(1800, maxWaitMs - 950));
        const timerId = window.setTimeout(() => {
          const latest = roomRef.current;
          if (!latest || latest.phase !== 'question' || latest.currentQuestionIndex !== qIdx) {
            return;
          }
          const ans: PlayerAnswer = {
            playerId: bot.id,
            questionIndex: qIdx,
            value: generateBotAnswerValue(question, idx),
            submittedAt: Date.now(),
            elapsedMs: delayMs,
          };
          const qKey = String(qIdx);
          const nextAnswers = {
            ...latest.answers,
            [qKey]: {
              ...(latest.answers[qKey] ?? {}),
              [bot.id]: ans,
            },
          };
          const updated: RoomState = { ...latest, answers: nextAnswers };
          setRoom(updated);
          void syncRoomState(updated, cloudMode);
        }, delayMs);
        botTimersRef.current.push(timerId);
      });
    },
    [clearBotTimers, cloudMode]
  );

  // Odpočet času aktivního kola + automatické vyhodnocení, když odpoví celá třída nebo vyprší čas
  useEffect(() => {
    if (!room || room.phase !== 'question') return;
    resolvingRef.current = false;

    const totalPlayers = Object.keys(room.players).length;
    const answeredNow = Object.keys(room.answers[String(room.currentQuestionIndex)] ?? {}).length;

    if (totalPlayers > 0 && answeredNow >= totalPlayers) {
      const quickResolve = window.setTimeout(() => handleResolveRound(), 650);
      return () => window.clearTimeout(quickResolve);
    }
  }, [room?.phase, room?.answers, room?.players, room?.currentQuestionIndex, handleResolveRound]);

  useEffect(() => {
    if (!room || room.phase !== 'question') return;

    const updateCountdown = () => {
      const elapsedSec = (Date.now() - room.questionStartedAt) / 1000;
      const remaining = Math.max(0, Math.ceil(room.roundDurationSec - elapsedSec));
      setTimeLeft((prev) => {
        if (remaining !== prev && remaining > 0 && remaining <= 5) {
          soundEngine.playTick(remaining <= 3);
        }
        return remaining;
      });
      if (remaining <= 0) {
        handleResolveRound();
      }
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 250);
    return () => window.clearInterval(interval);
  }, [room?.phase, room?.questionStartedAt, room?.roundDurationSec, handleResolveRound]);

  // Změna Bosse v lobby
  const handleSelectBoss = (bossId: BossId) => {
    if (!room) return;
    soundEngine.playClick();
    commitRoom({ ...room, bossId });
  };

  // Změna sady otázek v lobby
  const handleSelectQuiz = (quizId: string) => {
    if (!room) return;
    const chosen = quizzes.find((q) => q.id === quizId);
    if (!chosen) return;
    soundEngine.playClick();
    const pCount = Math.max(1, Object.keys(room.players).length);
    const maxHp = calculateBossMaxHp(pCount, chosen.questions.length);
    const maxShield = calculateClassShieldMax(chosen.questions.length);
    commitRoom({
      ...room,
      quiz: chosen,
      bossMaxHp: maxHp,
      bossHp: maxHp,
      shieldMax: maxShield,
      shieldHp: maxShield,
    });
  };

  // Změna délky kola (15 / 20 / 30 s)
  const handleSelectDuration = (sec: 15 | 20 | 30) => {
    if (!room) return;
    soundEngine.playClick();
    commitRoom({ ...room, roundDurationSec: sec });
  };

  // Přepínač „Demo s boty“
  const handleToggleDemoBots = async () => {
    if (!room) return;
    soundEngine.playClick();
    const nextDemo = !room.demoBots;
    const nonBotPlayers: Record<string, (typeof room.players)[string]> = {};
    Object.values(room.players).forEach((p) => {
      if (!p.isBot) nonBotPlayers[p.id] = p;
    });
    const nextPlayers = nextDemo
      ? { ...nonBotPlayers, ...createDemoBotsMap() }
      : nonBotPlayers;

    const pCount = Math.max(1, Object.keys(nextPlayers).length);
    const maxHp = calculateBossMaxHp(pCount, room.quiz.questions.length);
    const nextCloud = !nextDemo && isFirebaseConfigured();
    setCloudMode(nextCloud);
    setNotice(null);

    commitRoom(
      {
        ...room,
        demoBots: nextDemo,
        players: nextPlayers,
        bossMaxHp: maxHp,
        bossHp: maxHp,
      },
      nextCloud
    );
  };

  // Spuštění bitvy z lobby
  const handleStartBattle = () => {
    if (!room) return;
    const playerList = Object.values(room.players);
    if (playerList.length === 0) {
      setNotice('V místnosti zatím není žádný žák. Nechte třídu naskenovat QR kód nebo zapněte „Demo s boty“.');
      return;
    }
    soundEngine.playClick();
    setNotice(null);

    const resetPlayers: RoomState['players'] = {};
    playerList.forEach((p) => {
      resetPlayers[p.id] = {
        ...p,
        totalDamage: 0,
        correctCount: 0,
        answeredCount: 0,
        accuracySum: 0,
        currentStreak: 0,
        maxStreak: 0,
      };
    });

    const maxHp = calculateBossMaxHp(playerList.length, room.quiz.questions.length);
    const maxShield = calculateClassShieldMax(room.quiz.questions.length);

    const startedRoom: RoomState = {
      ...room,
      phase: 'question',
      bossMaxHp: maxHp,
      bossHp: maxHp,
      shieldMax: maxShield,
      shieldHp: maxShield,
      currentQuestionIndex: 0,
      questionStartedAt: Date.now(),
      players: resetPlayers,
      answers: {},
      lastEvaluation: null,
      outcome: null,
    };

    setGhostHpPercent(100);
    setTimeLeft(startedRoom.roundDurationSec);
    commitRoom(startedRoom);
    scheduleBotAnswers(startedRoom);
  };

  // Přechod na další otázku nebo slavnostní pódium
  const handleNextStep = () => {
    if (!room) return;
    soundEngine.playClick();
    clearBotTimers();

    const isLastQuestion = room.currentQuestionIndex >= room.quiz.questions.length - 1;
    const bossDefeated = room.bossHp <= 0;
    const shieldBroken = room.shieldHp <= 0;

    if (bossDefeated || isLastQuestion || shieldBroken) {
      const outcome: RoomState['outcome'] = bossDefeated
        ? 'victory'
        : shieldBroken
          ? 'shield-broken'
          : 'survived';
      const finishedRoom: RoomState = {
        ...room,
        phase: 'finished',
        outcome,
      };
      commitRoom(finishedRoom);
      if (bossDefeated) {
        soundEngine.playVictoryFanfare();
        setVisualCommand({ id: cmdCounterRef.current++, type: 'victory' });
      }
      return;
    }

    const nextIndex = room.currentQuestionIndex + 1;
    const nextRoom: RoomState = {
      ...room,
      phase: 'question',
      currentQuestionIndex: nextIndex,
      questionStartedAt: Date.now(),
      lastEvaluation: null,
    };
    setTimeLeft(nextRoom.roundDurationSec);
    commitRoom(nextRoom);
    scheduleBotAnswers(nextRoom);
  };

  // Nová bitva ve stejné místnosti (žáci zůstávají připojení)
  const handleNewBattle = () => {
    if (!room) return;
    soundEngine.playClick();
    clearBotTimers();
    const resetPlayers: RoomState['players'] = {};
    Object.values(room.players).forEach((p) => {
      resetPlayers[p.id] = {
        ...p,
        totalDamage: 0,
        correctCount: 0,
        answeredCount: 0,
        accuracySum: 0,
        currentStreak: 0,
        maxStreak: 0,
      };
    });
    const maxHp = calculateBossMaxHp(Math.max(1, Object.keys(resetPlayers).length), room.quiz.questions.length);
    const maxShield = calculateClassShieldMax(room.quiz.questions.length);
    setGhostHpPercent(100);
    commitRoom({
      ...room,
      phase: 'lobby',
      bossMaxHp: maxHp,
      bossHp: maxHp,
      shieldMax: maxShield,
      shieldHp: maxShield,
      currentQuestionIndex: 0,
      players: resetPlayers,
      answers: {},
      lastEvaluation: null,
      outcome: null,
    });
  };

  // Ukončení místnosti a návrat na úvodní obrazovku
  const handleEndRoom = async () => {
    soundEngine.playClick();
    clearBotTimers();
    if (room) {
      await deleteRoom(room.roomCode, cloudMode);
    }
    onExit();
  };

  const playersList = useMemo(() => {
    if (!room) return [];
    return Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
  }, [room]);

  const awards = useMemo(() => computeBattleAwards(playersList), [playersList]);

  if (!room) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#12172b] text-white">
        <p className="font-display text-2xl font-bold">Připravuji 3D arénu…</p>
      </div>
    );
  }

  const bossMeta = getBossById(room.bossId);
  const currentQuestion = room.quiz.questions[room.currentQuestionIndex];
  const answeredCount = Object.keys(room.answers[String(room.currentQuestionIndex)] ?? {}).length;
  const hpPercent = Math.max(0, Math.min(100, (room.bossHp / Math.max(1, room.bossMaxHp)) * 100));
  const shieldPercent = Math.max(
    0,
    Math.min(100, (room.shieldHp / Math.max(1, room.shieldMax)) * 100)
  );
  const bossDefeated = room.bossHp <= 0;

  return (
    <div className="relative min-h-screen w-full overflow-hidden select-none">
      {/* Živá 3D Cartoon aréna (pouze pro učitele) */}
      <TeacherArenaCanvas
        bossId={room.bossId}
        defeated={bossDefeated}
        visualCommand={visualCommand}
      />

      {/* ======================== FÁZE 1: LOBBY ======================== */}
      {room.phase === 'lobby' && (
        <div className="pointer-events-none relative z-20 flex min-h-screen flex-col justify-between p-4 lg:p-6">
          {/* Horní lišta lobby */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
            <div className="comic-panel-sm flex items-center gap-3 rounded-2xl bg-[#161c36]/95 px-4 py-2.5">
              <Swords size={22} className="text-amber-400" />
              <div>
                <h1 className="font-display text-lg font-bold leading-tight text-white">
                  Třídní Boss Fight
                </h1>
                <p className="text-xs font-semibold text-slate-300">
                  {room.demoBots
                    ? 'Lokální Demo s 8 boty'
                    : cloudMode
                      ? 'Živá místnost Firebase'
                      : 'Lokální místnost'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenEditor();
                }}
                className="comic-btn inline-flex items-center gap-2 rounded-xl bg-[#1e293b] px-3.5 py-2 text-sm font-bold text-white hover:bg-[#293548] whitespace-nowrap"
              >
                <BookOpen size={17} className="text-amber-400" />
                Editor a knihovna sad
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Zapnout zvuk' : 'Ztlumit zvuk'}
                className="comic-btn inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#1e293b] text-white"
              >
                {muted ? <VolumeX size={18} className="text-rose-400" /> : <Volume2 size={18} className="text-cyan-400" />}
              </button>
              <button
                type="button"
                onClick={handleEndRoom}
                className="comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#334155] px-3.5 py-2 text-sm font-bold text-white hover:bg-[#475569] whitespace-nowrap"
              >
                <LogOut size={16} />
                Ukončit
              </button>
            </div>
          </div>

          {/* Kompaktní upozornění s rychlou akcí (bez alert()) */}
          {notice && (
            <div className="pointer-events-auto mx-auto mt-2 flex flex-wrap items-center justify-center gap-3 rounded-xl border-2 border-[#0b0e17] bg-amber-400 px-4 py-2 text-sm font-bold text-[#0b0e17] shadow">
              <span>{notice}</span>
              {!room.demoBots && (
                <button
                  type="button"
                  onClick={handleToggleDemoBots}
                  className="rounded-lg border-2 border-[#0b0e17] bg-[#161c36] px-3 py-1 text-xs font-extrabold text-white hover:bg-[#1e293b]"
                >
                  Zapnout Demo s boty
                </button>
              )}
            </div>
          )}

          {/* Hlavní 3-zónové rozvržení: Vlevo QR & Žáci | Střed VOLNÝ 3D Boss | Vpravo Nastavení */}
          <div className="my-auto grid grid-cols-1 items-start gap-4 py-4 lg:grid-cols-[340px_1fr_360px]">
            {/* LEVÝ PANEL: QR kód, 4místný kód a živé bubliny žáků */}
            <section className="pointer-events-auto comic-panel flex flex-col gap-4 rounded-3xl bg-[#161c36]/95 p-5">
              <div className="flex items-center gap-4">
                <div className="comic-panel-sm shrink-0 overflow-hidden rounded-2xl bg-white p-2">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR kód pro připojení do místnosti ${room.roomCode}`}
                      className="h-28 w-28"
                    />
                  ) : (
                    <div className="flex h-28 w-28 items-center justify-center text-xs font-bold text-slate-600">
                      QR…
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                    Kód místnosti
                  </p>
                  <p
                    className="font-mono-num mt-0.5 text-4xl font-extrabold tracking-widest text-amber-300 comic-text-stroke-sm"
                    data-testid="room-code-display"
                  >
                    {room.roomCode}
                  </p>
                  <p className="mt-1 text-xs leading-snug text-slate-300">
                    Naskenujte QR mobilem nebo zadejte kód na obrazovce žáka.
                  </p>
                </div>
              </div>

              <div className="border-t-2 border-slate-700/80 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                    <Users size={16} className="text-cyan-400" />
                    Připojení žáci
                  </span>
                  <span className="font-mono-num text-sm font-bold text-amber-300">
                    {playersList.length}
                  </span>
                </div>

                {playersList.length === 0 ? (
                  <p className="rounded-xl bg-[#0f172a] p-3 text-center text-xs font-medium text-slate-400">
                    Čekám na připojení třídy… Nebo zapněte vpravo „Demo s boty“.
                  </p>
                ) : (
                  <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto pr-1">
                    {playersList.map((player) => (
                      <div
                        key={player.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#0b0e17] px-2.5 py-1 text-xs font-bold text-white shadow-[0_2px_0_#0b0e17]"
                        style={{ backgroundColor: player.color }}
                      >
                        <AvatarIcon icon={player.icon} size={13} />
                        <span className="max-w-[100px] truncate">{player.name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* STŘEDOVÁ ZÓNA: Čistý výhled na 3D Bosse + jen malý název dole */}
            <div className="flex min-h-[240px] flex-col items-center justify-end lg:min-h-[520px]">
              <div className="rounded-2xl border-2 border-[#0b0e17] bg-[#161c36]/90 px-5 py-2.5 text-center shadow-[0_4px_0_#0b0e17]">
                <p className="font-display text-2xl font-bold text-white">{bossMeta.name}</p>
                <p className="text-xs font-semibold text-cyan-300">
                  {bossMeta.subtitle} · HP Bosse: <span className="font-mono-num">{room.bossMaxHp}</span>
                </p>
              </div>
            </div>

            {/* PRAVÝ PANEL: Výběr Bosse, sady, času, Demo s boty a Start */}
            <section className="pointer-events-auto comic-panel flex flex-col gap-4 rounded-3xl bg-[#161c36]/95 p-5">
              {/* Výběr 3D Bosse */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                  1. Vyberte 3D Bosse
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {BOSS_DEFINITIONS.map((b) => {
                    const selected = b.id === room.bossId;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => handleSelectBoss(b.id)}
                        className={`comic-btn flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left ${
                          selected
                            ? 'bg-[#312e81] text-white ring-2 ring-amber-400'
                            : 'bg-[#1e293b] text-slate-200 hover:bg-[#27354c]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-4 w-4 shrink-0 rounded-md border-2 border-[#0b0e17]"
                            style={{ backgroundColor: b.primaryColor }}
                          />
                          <div>
                            <div className="font-display text-sm font-bold leading-tight">
                              {b.name}
                            </div>
                            <div className="text-[11px] text-slate-300">{b.badgeText}</div>
                          </div>
                        </div>
                        {selected && <CheckCircle2 size={18} className="text-amber-400" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Výběr sady otázek */}
              <div>
                <label
                  htmlFor="quiz-select"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  2. Sada otázek ({room.quiz.questions.length} otázek)
                </label>
                <select
                  id="quiz-select"
                  value={room.quiz.id}
                  onChange={(e) => handleSelectQuiz(e.target.value)}
                  className="w-full rounded-xl border-2 border-[#0b0e17] bg-[#0f172a] px-3 py-2.5 text-sm font-bold text-white focus:outline-2 focus:outline-amber-400"
                >
                  {quizzes.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.title} ({q.questions.length} ot.)
                    </option>
                  ))}
                </select>
              </div>

              {/* Délka kola + Demo s boty */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                    3. Délka kola
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {([15, 20, 30] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => handleSelectDuration(sec)}
                        className={`rounded-lg border-2 border-[#0b0e17] py-1.5 font-mono-num text-xs font-bold transition-colors ${
                          room.roundDurationSec === sec
                            ? 'bg-cyan-400 text-[#0b0e17]'
                            : 'bg-[#0f172a] text-slate-200 hover:bg-[#1e293b]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                    Simulace
                  </p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={room.demoBots}
                    onClick={handleToggleDemoBots}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-lg border-2 border-[#0b0e17] px-2 py-1.5 text-xs font-bold transition-colors ${
                      room.demoBots
                        ? 'bg-emerald-400 text-[#0b0e17]'
                        : 'bg-[#0f172a] text-slate-200 hover:bg-[#1e293b]'
                    }`}
                  >
                    <Bot size={15} />
                    Demo s boty
                  </button>
                </div>
              </div>

              {/* Hlavní CTA tlačítko Spustit bitvu */}
              <button
                type="button"
                data-start="true"
                onClick={handleStartBattle}
                className="comic-btn mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3.5 font-display text-xl font-bold text-[#0b0e17] hover:bg-amber-300"
              >
                <Play size={22} fill="currentColor" />
                Spustit bitvu
              </button>
            </section>
          </div>
        </div>
      )}

      {/* ======================== FÁZE 2 & 3: OTÁZKA A VYHODNOCENÍ ======================== */}
      {(room.phase === 'question' || room.phase === 'review') && currentQuestion && (
        <div className="pointer-events-none relative z-20 flex min-h-screen flex-col justify-between p-4 lg:p-5">
          {/* HORNÍ BOJOVÝ HUD: HP Bosse, Štít třídy, Počítadlo odpovědí, Časovač */}
          <header className="pointer-events-auto mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-3 rounded-2xl border-[3px] border-[#0b0e17] bg-[#161c36]/95 px-4 py-3 shadow-[0_6px_0_#0b0e17] lg:grid-cols-[1.5fr_1fr_auto]">
            {/* Ukazatel HP Bosse se zpožděnou „ghost“ vrstvou */}
            <div>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="font-display text-base font-bold text-white">
                  {bossMeta.name}
                </span>
                <span
                  className="font-mono-num text-sm font-bold text-rose-300"
                  data-testid="boss-hp-text"
                >
                  {room.bossHp} / {room.bossMaxHp} HP
                </span>
              </div>
              <div className="relative h-5 w-full overflow-hidden rounded-full border-2 border-[#0b0e17] bg-[#0f172a]">
                <div
                  className="absolute inset-y-0 left-0 bg-amber-300 transition-all duration-500"
                  style={{ width: `${ghostHpPercent}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#ef4444] transition-all duration-200"
                  style={{ width: `${hpPercent}%` }}
                />
              </div>
            </div>

            {/* Ukazatel Štítu třídy */}
            <div>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-cyan-300">
                  <Shield size={15} />
                  Štít třídy
                </span>
                <span className="font-mono-num text-xs font-bold text-cyan-200">
                  {room.shieldHp} / {room.shieldMax}
                </span>
              </div>
              <div
                className={`relative h-5 w-full overflow-hidden rounded-full border-2 border-[#0b0e17] transition-colors ${
                  shieldFlash ? 'bg-rose-600' : 'bg-[#0f172a]'
                }`}
              >
                <div
                  className="h-full bg-[#06b6d4] transition-all duration-300"
                  style={{ width: `${shieldPercent}%` }}
                />
              </div>
            </div>

            {/* Počítadlo odpovědí, časovač a ovládání */}
            <div className="flex items-center justify-end gap-2.5">
              <div className="rounded-xl border-2 border-[#0b0e17] bg-[#0f172a] px-3 py-1.5 text-center">
                <div className="text-[10px] font-bold uppercase text-slate-400">Odpovědi</div>
                <div
                  className="font-mono-num text-base font-bold text-white"
                  data-testid="answers-counter"
                >
                  {answeredCount} / {playersList.length}
                </div>
              </div>

              <div
                className={`rounded-xl border-2 border-[#0b0e17] px-3 py-1.5 text-center ${
                  room.phase === 'question' && timeLeft <= 5
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#0f172a] text-amber-300'
                }`}
              >
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase opacity-80">
                  <Clock size={10} />
                  Čas
                </div>
                <div className="font-mono-num text-base font-bold">
                  {room.phase === 'question' ? `${timeLeft}s` : 'STOP'}
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Zapnout zvuk' : 'Ztlumit zvuk'}
                className="comic-btn inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#1e293b] text-white"
              >
                {muted ? <VolumeX size={18} className="text-rose-400" /> : <Volume2 size={18} className="text-cyan-400" />}
              </button>
              <button
                type="button"
                onClick={handleEndRoom}
                aria-label="Ukončit místnost"
                className="comic-btn inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#334155] text-white hover:bg-rose-600"
              >
                <LogOut size={17} />
              </button>
            </div>
          </header>

          {/* STŘEDOVÁ ZÓNA: Zlatý banner pro SUPERÚTOK TŘÍDY! (jinak čistý pohled na 3D Bosse) */}
          <div className="flex flex-1 flex-col items-center justify-start pt-4">
            {room.phase === 'review' && room.lastEvaluation?.isSuperAttack && (
              <div className="animate-super-banner comic-panel flex items-center gap-3 rounded-2xl bg-amber-400 px-6 py-2.5 text-[#0b0e17]">
                <Sparkles size={26} />
                <span className="font-display text-2xl font-extrabold tracking-wide sm:text-3xl">
                  SUPERÚTOK TŘÍDY! 1,5× POŠKOZENÍ!
                </span>
                <Sparkles size={26} />
              </div>
            )}
          </div>

          {/* SPODNÍ DOK: Otázka nebo Vyhodnocení kola */}
          {room.phase === 'question' && (
            <section className="pointer-events-auto comic-panel mx-auto w-full max-w-5xl rounded-3xl bg-[#161c36]/95 p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-amber-300">
                  Otázka {room.currentQuestionIndex + 1} / {room.quiz.questions.length} ·{' '}
                  {currentQuestion.type === 'mcq'
                    ? 'Výběr A / B / C / D'
                    : currentQuestion.type === 'truefalse'
                      ? 'Pravda / Mýtus'
                      : 'Číselný odhad na posuvníku'}
                </span>
                <button
                  type="button"
                  onClick={handleResolveRound}
                  className="comic-btn inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-[#0b0e17] hover:bg-amber-300"
                >
                  <Zap size={14} />
                  Vyhodnotit kolo
                </button>
              </div>

              <h2 className="font-display text-xl font-bold leading-snug text-white sm:text-2xl">
                {currentQuestion.prompt}
              </h2>

              {/* Náhled možností pro žáky na tabuli */}
              {currentQuestion.type === 'mcq' && currentQuestion.options && (
                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {currentQuestion.options.map((opt, idx) => (
                    <div
                      key={idx}
                      className={`comic-panel-sm flex items-center gap-3 rounded-2xl px-4 py-3 ${MCQ_COLORS[idx].bg} ${MCQ_COLORS[idx].label}`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#0b0e17] bg-[#0b0e17]/30 font-display text-lg font-extrabold">
                        {MCQ_COLORS[idx].letter}
                      </span>
                      <span className="text-sm font-bold leading-snug sm:text-base">{opt}</span>
                    </div>
                  ))}
                </div>
              )}

              {currentQuestion.type === 'truefalse' && (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="comic-panel-sm rounded-2xl bg-[#16a34a] px-5 py-3.5 text-center font-display text-xl font-bold text-white">
                    PRAVDA
                  </div>
                  <div className="comic-panel-sm rounded-2xl bg-[#dc2626] px-5 py-3.5 text-center font-display text-xl font-bold text-white">
                    MÝTUS
                  </div>
                </div>
              )}

              {currentQuestion.type === 'slider' && (
                <div className="mt-4 rounded-2xl border-2 border-[#0b0e17] bg-[#0f172a] px-5 py-3.5">
                  <div className="flex items-center justify-between font-mono-num text-lg font-bold text-cyan-300">
                    <span>
                      {currentQuestion.min} {currentQuestion.unit}
                    </span>
                    <span className="font-display text-sm font-semibold text-slate-300">
                      Žáci posouvají odhad na svých mobilech
                    </span>
                    <span>
                      {currentQuestion.max} {currentQuestion.unit}
                    </span>
                  </div>
                </div>
              )}
            </section>
          )}

          {room.phase === 'review' && room.lastEvaluation && (
            <section className="pointer-events-auto comic-panel mx-auto w-full max-w-5xl rounded-3xl bg-[#161c36]/95 p-5">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
                {/* Levá část: Správná odpověď + vysvětlení + zásah */}
                <div>
                  <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
                    <span className="text-emerald-400">
                      Správně: {room.lastEvaluation.correctCount} / {room.lastEvaluation.totalPlayers}{' '}
                      ({Math.round(room.lastEvaluation.successRate * 100)} %)
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-amber-300">
                      Poškození Bosse: -{room.lastEvaluation.totalBossDamage} HP
                    </span>
                    {room.lastEvaluation.shieldDamage > 0 && (
                      <>
                        <span className="text-slate-500">·</span>
                        <span className="text-rose-400">
                          Protiútok na štít: -{room.lastEvaluation.shieldDamage}
                        </span>
                      </>
                    )}
                  </div>

                  <p className="mt-2 font-display text-xl font-bold text-emerald-300">
                    Správná odpověď: {room.lastEvaluation.correctAnswerText}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-200">
                    {room.lastEvaluation.explanation}
                  </p>

                  {(room.lastEvaluation.fastestShooters ?? []).length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-cyan-300">Nejrychlejší střelci:</span>
                      {(room.lastEvaluation.fastestShooters ?? []).map((s) => (
                        <span
                          key={s.playerId}
                          className="rounded-lg border-2 border-[#0b0e17] px-2.5 py-0.5 font-bold text-white"
                          style={{ backgroundColor: s.color }}
                        >
                          {s.playerName} (-{s.damage} HP)
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Pravá část: Rozložení odpovědí třídy + tlačítko Další */}
                <div className="flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    {(room.lastEvaluation.distribution ?? []).map((bar, i) => {
                      const pct =
                        room.lastEvaluation!.totalPlayers > 0
                          ? Math.round((bar.count / room.lastEvaluation!.totalPlayers) * 100)
                          : 0;
                      return (
                        <div key={i} className="text-xs">
                          <div className="mb-0.5 flex items-center justify-between gap-2 font-bold">
                            <span
                              className={`truncate ${
                                bar.isCorrect ? 'text-emerald-300' : 'text-slate-300'
                              }`}
                            >
                              {bar.isCorrect ? '✓ ' : ''}
                              {bar.label}
                            </span>
                            <span className="font-mono-num shrink-0 text-white">{bar.count}</span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#0b0e17] bg-[#0f172a]">
                            <div
                              className="h-full transition-all duration-300"
                              style={{ width: `${pct}%`, backgroundColor: bar.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="comic-btn w-full rounded-2xl bg-amber-400 py-3 font-display text-lg font-bold text-[#0b0e17] hover:bg-amber-300"
                  >
                    {bossDefeated ||
                    room.shieldHp <= 0 ||
                    room.currentQuestionIndex >= room.quiz.questions.length - 1
                      ? 'Zobrazit slavnostní pódium'
                      : 'Další otázka →'}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ======================== FÁZE 4: SLAVNOSTNÍ PÓDIUM ======================== */}
      {room.phase === 'finished' && (
        <div className="pointer-events-auto relative z-20 flex min-h-screen items-center justify-center p-4">
          <div className="comic-panel w-full max-w-4xl rounded-3xl bg-[#161c36]/95 p-6 text-center sm:p-8">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#0b0e17] bg-amber-400 text-[#0b0e17] shadow-[0_4px_0_#0b0e17]">
              <Trophy size={34} />
            </div>

            <h2 className="font-display text-4xl font-extrabold text-amber-300 comic-text-stroke sm:text-5xl">
              {room.outcome === 'victory'
                ? 'BOSS PORAŽEN! VÍTĚZSTVÍ TŘÍDY!'
                : room.outcome === 'shield-broken'
                  ? 'ŠTÍT TŘÍDY PADL — SKVĚLÝ POKUS!'
                  : 'BITVA DOKONČENA!'}
            </h2>
            <p className="mt-2 text-sm font-semibold text-slate-300 sm:text-base">
              {room.outcome === 'victory'
                ? `${bossMeta.name} byl společnou silou celé třídy zneškodněn!`
                : `Zbývající HP Bosse: ${room.bossHp} / ${room.bossMaxHp} HP · Štít třídy: ${room.shieldHp} / ${room.shieldMax}`}
            </p>

            {/* 3 motivační individuální ocenění bez zostuzení posledních míst */}
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* 1. Nejsilnější střelec */}
              <div className="comic-panel-sm flex flex-col items-center rounded-2xl bg-[#1e293b] p-5">
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#0b0e17] bg-amber-400 text-[#0b0e17]">
                  <Award size={26} />
                </div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Nejsilnější střelec
                </p>
                {awards.strongestShooter ? (
                  <>
                    <div className="mt-2 inline-flex items-center gap-2">
                      <span
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#0b0e17] text-white"
                        style={{ backgroundColor: awards.strongestShooter.player.color }}
                      >
                        <AvatarIcon icon={awards.strongestShooter.player.icon} size={15} />
                      </span>
                      <span className="font-display text-xl font-bold text-white">
                        {awards.strongestShooter.player.name}
                      </span>
                    </div>
                    <p className="font-mono-num mt-1 text-sm font-bold text-slate-300">
                      {awards.strongestShooter.valueText}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-slate-400">—</p>
                )}
              </div>

              {/* 2. Nejpřesnější hráč */}
              <div className="comic-panel-sm flex flex-col items-center rounded-2xl bg-[#1e293b] p-5">
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#0b0e17] bg-cyan-400 text-[#0b0e17]">
                  <Target size={26} />
                </div>
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Nejpřesnější hráč
                </p>
                {awards.mostAccurate ? (
                  <>
                    <div className="mt-2 inline-flex items-center gap-2">
                      <span
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#0b0e17] text-white"
                        style={{ backgroundColor: awards.mostAccurate.player.color }}
                      >
                        <AvatarIcon icon={awards.mostAccurate.player.icon} size={15} />
                      </span>
                      <span className="font-display text-xl font-bold text-white">
                        {awards.mostAccurate.player.name}
                      </span>
                    </div>
                    <p className="font-mono-num mt-1 text-sm font-bold text-slate-300">
                      {awards.mostAccurate.valueText}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-slate-400">—</p>
                )}
              </div>

              {/* 3. Nejdelší série */}
              <div className="comic-panel-sm flex flex-col items-center rounded-2xl bg-[#1e293b] p-5">
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#0b0e17] bg-emerald-400 text-[#0b0e17]">
                  <Flame size={26} />
                </div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Nejdelší série
                </p>
                {awards.longestStreak ? (
                  <>
                    <div className="mt-2 inline-flex items-center gap-2">
                      <span
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-2 border-[#0b0e17] text-white"
                        style={{ backgroundColor: awards.longestStreak.player.color }}
                      >
                        <AvatarIcon icon={awards.longestStreak.player.icon} size={15} />
                      </span>
                      <span className="font-display text-xl font-bold text-white">
                        {awards.longestStreak.player.name}
                      </span>
                    </div>
                    <p className="font-mono-num mt-1 text-sm font-bold text-slate-300">
                      {awards.longestStreak.valueText}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-slate-400">—</p>
                )}
              </div>
            </div>

            {/* Tlačítka Nová bitva / Ukončit místnost */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                data-start="true"
                onClick={handleNewBattle}
                className="comic-btn inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-7 py-3.5 font-display text-xl font-bold text-[#0b0e17] hover:bg-amber-300"
              >
                <RotateCcw size={20} />
                Nová bitva
              </button>
              <button
                type="button"
                onClick={handleEndRoom}
                className="comic-btn inline-flex items-center gap-2 rounded-2xl bg-[#334155] px-7 py-3.5 font-display text-xl font-bold text-white hover:bg-[#475569]"
              >
                <LogOut size={20} />
                Ukončit místnost
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
