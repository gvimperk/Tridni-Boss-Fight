import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AVATAR_COLORS, AVATAR_ICONS, getBossById } from '../data/bosses';
import { DEFAULT_QUIZZES } from '../data/defaultQuizzes';
import {
  normalizeRoomCode,
  sanitizeNickname,
  scoreAnswerAccuracy,
  validateNickname,
} from '../game/rules';
import {
  joinRoomAsStudent,
  submitStudentAnswer,
  subscribeToRoom,
} from '../services/roomService';
import { soundEngine } from '../services/soundEngine';
import type { AvatarIconId, Player, Question, RoomState } from '../types/game';
import { AvatarIcon } from './AvatarIcon';

interface StudentScreenProps {
  initialRoomCode?: string;
  onExit: () => void;
  onPhaseChange?: (phase: string) => void;
}

const MCQ_STYLES = [
  { letter: 'A', bg: 'bg-[#dc2626] hover:bg-[#ef4444]' },
  { letter: 'B', bg: 'bg-[#2563eb] hover:bg-[#3b82f6]' },
  { letter: 'C', bg: 'bg-[#d97706] hover:bg-[#f59e0b]' },
  { letter: 'D', bg: 'bg-[#16a34a] hover:bg-[#22c55e]' },
];

/**
 * Odlehčená 2D Cartoon obrazovka pro žáky (mobily i starší školní telefony).
 * Nepoužívá Three.js ani WebGL — zaručuje bleskovou odezvu a obří dotyková tlačítka.
 */
export function StudentScreen({
  initialRoomCode = '',
  onExit,
  onPhaseChange,
}: StudentScreenProps) {
  const [roomCodeInput, setRoomCodeInput] = useState<string>(
    normalizeRoomCode(initialRoomCode)
  );
  const [nickname, setNickname] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>(AVATAR_COLORS[4].hex);
  const [selectedIcon, setSelectedIcon] = useState<AvatarIconId>('zap');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [joining, setJoining] = useState<boolean>(false);

  const [player, setPlayer] = useState<Player | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [isCloud, setIsCloud] = useState<boolean>(false);
  const [soloDemoMode, setSoloDemoMode] = useState<boolean>(false);
  const [submittedByQuestion, setSubmittedByQuestion] = useState<
    Record<number, number | boolean>
  >({});
  const [sliderValue, setSliderValue] = useState<number>(50);

  // Informování dataset.state dokumentu pro přehledný stav
  useEffect(() => {
    if (!player || !room) {
      onPhaseChange?.('student-join');
      return;
    }
    const map: Record<RoomState['phase'], string> = {
      lobby: 'student-waiting',
      question: 'student-playing',
      review: 'student-review',
      finished: 'student-victory',
    };
    onPhaseChange?.(map[room.phase]);
  }, [player, room?.phase, onPhaseChange]);

  // Odběr živého stavu místnosti po připojení
  useEffect(() => {
    if (!room?.roomCode || soloDemoMode) return;
    const unsub = subscribeToRoom(room.roomCode, isCloud, (updated) => {
      if (!updated) {
        setErrorMsg('Učitel ukončil místnost.');
        setRoom(null);
        setPlayer(null);
        return;
      }
      setRoom(updated);
      if (updated.phase === 'lobby') {
        setSubmittedByQuestion({});
      }
      if (player && updated.players[player.id]) {
        setPlayer(updated.players[player.id]);
      }
    });
    return () => unsub();
  }, [room?.roomCode, isCloud, soloDemoMode, player?.id]);

  // Výchozí střední hodnota posuvníku při přechodu na novou otázku
  const currentQuestion: Question | undefined = room
    ? room.quiz.questions[room.currentQuestionIndex]
    : undefined;

  useEffect(() => {
    if (currentQuestion?.type === 'slider') {
      const min = currentQuestion.min ?? 0;
      const max = currentQuestion.max ?? 100;
      const step = currentQuestion.step ?? 1;
      const mid = Math.round(((min + max) / 2 - min) / step) * step + min;
      setSliderValue(mid);
    }
  }, [room?.currentQuestionIndex, currentQuestion?.id]);

  // Připojení do živé místnosti z tabule
  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const nickErr = validateNickname(nickname);
    if (nickErr) {
      setErrorMsg(nickErr);
      return;
    }

    const code = normalizeRoomCode(roomCodeInput);
    if (code.length !== 4) {
      setErrorMsg('Zadej 4místný kód místnosti z tabule.');
      return;
    }

    setJoining(true);
    const res = await joinRoomAsStudent({
      roomCode: code,
      name: sanitizeNickname(nickname),
      color: selectedColor,
      icon: selectedIcon,
    });
    setJoining(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    soundEngine.playJoin();
    setPlayer(res.player);
    setRoom(res.room);
    setIsCloud(res.isCloud);
    setSoloDemoMode(false);
    setSubmittedByQuestion({});
  };

  // Rychlý cvičný solo režim pro žáka (pokud si chce vyzkoušet ovládání bez tabule)
  const handleStartPracticeDemo = () => {
    const cleanName = sanitizeNickname(nickname) || 'Hráč';
    const demoPlayer: Player = {
      id: 'solo-student',
      name: cleanName,
      color: selectedColor,
      icon: selectedIcon,
      joinedAt: Date.now(),
      totalDamage: 0,
      correctCount: 0,
      answeredCount: 0,
      accuracySum: 0,
      currentStreak: 0,
      maxStreak: 0,
    };
    const quiz = DEFAULT_QUIZZES[0];
    setSoloDemoMode(true);
    setPlayer(demoPlayer);
    setSubmittedByQuestion({});
    setRoom({
      roomCode: 'DEMO',
      createdAt: Date.now(),
      phase: 'question',
      bossId: 'malware-drak',
      bossMaxHp: 800,
      bossHp: 800,
      shieldMax: 100,
      shieldHp: 100,
      roundDurationSec: 20,
      currentQuestionIndex: 0,
      questionStartedAt: Date.now(),
      quiz,
      demoBots: false,
      players: { [demoPlayer.id]: demoPlayer },
      answers: {},
      lastEvaluation: null,
      outcome: null,
    });
    soundEngine.playClick();
  };

  // Odeslání odpovědi žákem
  const handleSubmitAnswer = async (value: number | boolean) => {
    if (!room || !player || !currentQuestion) return;
    const qIdx = room.currentQuestionIndex;
    if (submittedByQuestion[qIdx] !== undefined) return;

    soundEngine.playLaserShot();
    setSubmittedByQuestion((prev) => ({ ...prev, [qIdx]: value }));

    if (soloDemoMode) {
      const acc = scoreAnswerAccuracy(currentQuestion, value);
      const hit = acc >= 0.5 ? Math.round(120 * acc) : 0;
      const nextBossHp = Math.max(0, room.bossHp - hit);
      const nextPlayer: Player = {
        ...player,
        totalDamage: player.totalDamage + hit,
        correctCount: player.correctCount + (hit > 0 ? 1 : 0),
        answeredCount: player.answeredCount + 1,
        accuracySum: player.accuracySum + acc,
        currentStreak: hit > 0 ? player.currentStreak + 1 : 0,
        maxStreak: Math.max(player.maxStreak, hit > 0 ? player.currentStreak + 1 : 0),
      };
      setPlayer(nextPlayer);
      setRoom({
        ...room,
        phase: 'review',
        bossHp: nextBossHp,
        players: { [nextPlayer.id]: nextPlayer },
        lastEvaluation: {
          questionIndex: qIdx,
          totalPlayers: 1,
          answeredCount: 1,
          correctCount: hit > 0 ? 1 : 0,
          successRate: hit > 0 ? 1 : 0,
          isSuperAttack: hit > 0,
          totalBossDamage: hit,
          shieldDamage: hit > 0 ? 0 : 15,
          wrongCount: hit > 0 ? 0 : 1,
          shots:
            hit > 0
              ? [
                  {
                    playerId: nextPlayer.id,
                    playerName: nextPlayer.name,
                    color: nextPlayer.color,
                    damage: hit,
                    accuracy: acc,
                    elapsedMs: 1200,
                    isSuper: false,
                  },
                ]
              : [],
          fastestShooters: [],
          distribution: [],
          correctAnswerText:
            currentQuestion.type === 'mcq' && currentQuestion.options
              ? currentQuestion.options[currentQuestion.correctIndex ?? 0]
              : currentQuestion.type === 'truefalse'
                ? currentQuestion.correctBool
                  ? 'Pravda'
                  : 'Mýtus'
                : `${currentQuestion.correctNumber} ${currentQuestion.unit ?? ''}`,
          explanation: currentQuestion.explanation,
        },
      });
      return;
    }

    await submitStudentAnswer({
      roomCode: room.roomCode,
      questionIndex: qIdx,
      isCloud,
      answer: {
        playerId: player.id,
        questionIndex: qIdx,
        value,
        submittedAt: Date.now(),
        elapsedMs: Math.max(0, Date.now() - room.questionStartedAt),
      },
    });
  };

  // Další otázka v cvičném solo režimu
  const handleSoloNext = () => {
    if (!room) return;
    if (room.bossHp <= 0 || room.currentQuestionIndex >= room.quiz.questions.length - 1) {
      setRoom({
        ...room,
        phase: 'finished',
        outcome: room.bossHp <= 0 ? 'victory' : 'survived',
      });
      return;
    }
    setRoom({
      ...room,
      phase: 'question',
      currentQuestionIndex: room.currentQuestionIndex + 1,
      questionStartedAt: Date.now(),
      lastEvaluation: null,
    });
  };

  const myShotThisRound = useMemo(() => {
    if (!room?.lastEvaluation || !player) return null;
    const shots = Array.isArray(room.lastEvaluation.shots) ? room.lastEvaluation.shots : [];
    return shots.find((s) => s.playerId === player.id) ?? null;
  }, [room?.lastEvaluation, player]);

  // ======================== 1. PŘIHLÁŠENÍ ŽÁKA ========================
  if (!player || !room) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#12172b] px-4 py-6">
        <div className="w-full max-w-md">
          <button
            type="button"
            onClick={onExit}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-300 hover:text-white"
          >
            <ArrowLeft size={17} />
            Zpět na výběr role
          </button>

          <form
            onSubmit={handleJoinSubmit}
            className="comic-panel flex flex-col gap-5 rounded-3xl bg-[#1a223f] p-6"
          >
            <div className="flex items-center gap-3">
              <div
                className="comic-panel-sm flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white"
                style={{ backgroundColor: selectedColor }}
              >
                <AvatarIcon icon={selectedIcon} size={28} />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-white">
                  Připojení žáka
                </h1>
                <p className="text-xs font-medium text-slate-300">
                  Zadej kód z tabule, přezdívku a vyber avatara.
                </p>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border-2 border-[#0b0e17] bg-rose-500 px-3.5 py-2.5 text-sm font-bold text-white"
              >
                {errorMsg}
              </div>
            )}

            {/* Kód místnosti */}
            <div>
              <label
                htmlFor="student-room-code"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-cyan-300"
              >
                Kód místnosti (4 číslice)
              </label>
              <input
                id="student-room-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                maxLength={4}
                placeholder="4821"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(normalizeRoomCode(e.target.value))}
                className="font-mono-num w-full rounded-2xl border-[3px] border-[#0b0e17] bg-[#0f172a] px-4 py-3 text-center text-3xl font-extrabold tracking-[0.28em] text-amber-300 placeholder:text-slate-600 focus:outline-2 focus:outline-cyan-400"
              />
            </div>

            {/* Přezdívka (max. 20 znaků) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="student-nickname"
                  className="text-xs font-bold uppercase tracking-wider text-cyan-300"
                >
                  Tvoje přezdívka
                </label>
                <span className="font-mono-num text-xs text-slate-400">
                  {nickname.length}/20
                </span>
              </div>
              <input
                id="student-nickname"
                type="text"
                maxLength={20}
                placeholder="Např. Lukáš"
                value={nickname}
                onChange={(e) => setNickname(e.target.value.slice(0, 20))}
                className="w-full rounded-2xl border-[3px] border-[#0b0e17] bg-[#0f172a] px-4 py-3 text-lg font-bold text-white placeholder:text-slate-500 focus:outline-2 focus:outline-cyan-400"
              />
            </div>

            {/* Výběr barvy avatara */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                Barva avatara
              </p>
              <div className="grid grid-cols-8 gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Barva ${c.name}`}
                    onClick={() => setSelectedColor(c.hex)}
                    className={`h-9 w-full rounded-xl border-2 border-[#0b0e17] transition-transform ${
                      selectedColor === c.hex ? 'scale-110 ring-2 ring-white' : 'opacity-80'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Výběr ikonky avatara */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                Znak bojovníka
              </p>
              <div className="grid grid-cols-4 gap-2">
                {AVATAR_ICONS.map((ic) => (
                  <button
                    key={ic.id}
                    type="button"
                    aria-label={ic.label}
                    onClick={() => setSelectedIcon(ic.id)}
                    className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl border-2 border-[#0b0e17] px-1 py-2 text-[11px] font-bold ${
                      selectedIcon === ic.id
                        ? 'bg-cyan-400 text-[#0b0e17]'
                        : 'bg-[#0f172a] text-slate-200'
                    }`}
                  >
                    <AvatarIcon icon={ic.id} size={17} />
                    <span className="leading-none">{ic.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={joining}
              className="comic-btn mt-1 w-full rounded-2xl bg-amber-400 py-4 font-display text-xl font-extrabold text-[#0b0e17] hover:bg-amber-300"
            >
              {joining ? 'Připojuji se…' : 'Vstoupit do boje'}
            </button>

            <button
              type="button"
              onClick={handleStartPracticeDemo}
              className="text-center text-xs font-bold text-cyan-300 underline decoration-cyan-400/50 underline-offset-4 hover:text-cyan-200"
            >
              Chci si vyzkoušet cvičný test na mobilu bez tabule
            </button>
          </form>
        </div>
      </main>
    );
  }

  const bossMeta = getBossById(room.bossId);
  const myAnswerThisQ = submittedByQuestion[room.currentQuestionIndex];
  const alreadySubmitted = myAnswerThisQ !== undefined;

  return (
    <main className="flex min-h-screen flex-col bg-[#12172b] px-4 py-4">
      {/* Kompaktní hlavička žáka (do 12 % výšky mobilu) */}
      <header className="mx-auto flex w-full max-w-lg items-center justify-between gap-3 rounded-2xl border-2 border-[#0b0e17] bg-[#1a223f] px-3.5 py-2.5 shadow-[0_4px_0_#0b0e17]">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#0b0e17] text-white"
            style={{ backgroundColor: player.color }}
          >
            <AvatarIcon icon={player.icon} size={20} />
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-base font-bold text-white">
              {player.name}
            </p>
            <p className="font-mono-num text-xs font-bold text-amber-300">
              {player.totalDamage} HP · Série {player.currentStreak}×
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setRoom(null);
            setPlayer(null);
            setSoloDemoMode(false);
          }}
          className="rounded-xl border-2 border-[#0b0e17] bg-[#334155] px-3 py-1.5 text-xs font-bold text-white"
        >
          Odejít
        </button>
      </header>

      {/* ======================== 2. ČEKÁNÍ V LOBBY ======================== */}
      {room.phase === 'lobby' && (
        <section className="mx-auto my-auto flex w-full max-w-lg flex-col items-center py-8 text-center">
          <div className="comic-panel flex h-24 w-24 items-center justify-center rounded-3xl bg-[#312e81] text-amber-300">
            <Swords size={46} />
          </div>
          <h2 className="mt-5 font-display text-3xl font-bold text-white">
            Jsi připraven v aréně!
          </h2>
          <p className="mt-2 text-base font-medium text-slate-300">
            Sleduj tabuli — čekáme, až učitel spustí bitvu proti{' '}
            <strong className="text-amber-300">{bossMeta.name}</strong>.
          </p>
          <div className="mt-6 rounded-2xl border-2 border-[#0b0e17] bg-[#1a223f] px-5 py-3 text-sm font-bold text-cyan-300">
            Místnost {room.roomCode} · Sada: {room.quiz.title}
          </div>
        </section>
      )}

      {/* ======================== 3. AKTIVNÍ OTÁZKA (OBŘÍ TLAČÍTKA) ======================== */}
      {room.phase === 'question' && currentQuestion && (
        <section className="mx-auto mt-4 flex w-full max-w-lg flex-1 flex-col justify-between gap-4 pb-4">
          <div className="comic-panel-sm rounded-2xl bg-[#1a223f] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              Otázka {room.currentQuestionIndex + 1} / {room.quiz.questions.length}
            </p>
            <h2 className="mt-1 font-display text-lg font-bold leading-snug text-white sm:text-xl">
              {currentQuestion.prompt}
            </h2>
          </div>

          {alreadySubmitted ? (
            <div className="comic-panel my-auto flex flex-col items-center rounded-3xl bg-[#1a223f] p-8 text-center">
              <CheckCircle2 size={54} className="text-emerald-400" />
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                Odpověď uzamčena!
              </h3>
              <p className="mt-1 text-sm font-medium text-slate-300">
                Sleduj 3D tabuli — střela se chystá k výstřelu na Bosse!
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-center">
              {/* Typ A/B/C/D */}
              {currentQuestion.type === 'mcq' && currentQuestion.options && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {currentQuestion.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSubmitAnswer(idx)}
                      className={`comic-btn flex min-h-[82px] items-center gap-3.5 rounded-2xl p-4 text-left text-white ${MCQ_STYLES[idx].bg}`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#0b0e17] bg-[#0b0e17]/30 font-display text-2xl font-extrabold">
                        {MCQ_STYLES[idx].letter}
                      </span>
                      <span className="text-base font-extrabold leading-snug">{opt}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Typ Pravda / Mýtus */}
              {currentQuestion.type === 'truefalse' && (
                <div className="grid grid-cols-1 gap-4">
                  <button
                    type="button"
                    onClick={() => handleSubmitAnswer(true)}
                    className="comic-btn flex min-h-[112px] items-center justify-center gap-3 rounded-3xl bg-[#16a34a] font-display text-3xl font-extrabold text-white hover:bg-[#22c55e]"
                  >
                    <CheckCircle2 size={36} />
                    PRAVDA
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubmitAnswer(false)}
                    className="comic-btn flex min-h-[112px] items-center justify-center gap-3 rounded-3xl bg-[#dc2626] font-display text-3xl font-extrabold text-white hover:bg-[#ef4444]"
                  >
                    <XCircle size={36} />
                    MÝTUS
                  </button>
                </div>
              )}

              {/* Typ Posuvník (číselný odhad) */}
              {currentQuestion.type === 'slider' && (
                <div className="comic-panel flex flex-col items-center gap-6 rounded-3xl bg-[#1a223f] p-6">
                  <div className="text-center">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Tvůj odhad
                    </p>
                    <p className="font-mono-num mt-1 text-5xl font-extrabold text-amber-300 comic-text-stroke-sm">
                      {sliderValue}
                      {currentQuestion.unit ? ` ${currentQuestion.unit}` : ''}
                    </p>
                  </div>

                  <div className="w-full">
                    <input
                      type="range"
                      aria-label="Číselný odhad"
                      min={currentQuestion.min ?? 0}
                      max={currentQuestion.max ?? 100}
                      step={currentQuestion.step ?? 1}
                      value={sliderValue}
                      onChange={(e) => setSliderValue(Number(e.target.value))}
                      className="comic-slider w-full"
                    />
                    <div className="font-mono-num mt-2 flex justify-between text-xs font-bold text-slate-400">
                      <span>
                        {currentQuestion.min} {currentQuestion.unit}
                      </span>
                      <span>
                        {currentQuestion.max} {currentQuestion.unit}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSubmitAnswer(sliderValue)}
                    className="comic-btn flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-4 font-display text-xl font-extrabold text-[#0b0e17] hover:bg-amber-300"
                  >
                    <Send size={20} />
                    Odeslat odhad
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ======================== 4. VYHODNOCENÍ KOLA ======================== */}
      {room.phase === 'review' && room.lastEvaluation && (
        <section className="mx-auto my-auto flex w-full max-w-lg flex-col items-center py-6 text-center">
          <div
            className={`comic-panel w-full rounded-3xl p-6 ${
              myShotThisRound ? 'bg-[#14532d]' : 'bg-[#1e293b]'
            }`}
          >
            {myShotThisRound ? (
              <>
                <Sparkles size={46} className="mx-auto text-amber-300" />
                <h2 className="mt-2 font-display text-3xl font-extrabold text-white">
                  Zásah -{myShotThisRound.damage} HP!
                </h2>
                {room.lastEvaluation.isSuperAttack && (
                  <p className="mt-1 font-display text-base font-bold text-amber-300">
                    SUPERÚTOK TŘÍDY! 1,5× BONUS!
                  </p>
                )}
              </>
            ) : (
              <>
                <Shield size={46} className="mx-auto text-cyan-300" />
                <h2 className="mt-2 font-display text-2xl font-bold text-white">
                  Příště ho dostaneš!
                </h2>
              </>
            )}

            <div className="mt-4 rounded-2xl border-2 border-[#0b0e17] bg-[#0f172a] p-4 text-left">
              <p className="text-xs font-bold uppercase text-emerald-400">Správná odpověď</p>
              <p className="mt-0.5 font-display text-lg font-bold text-white">
                {room.lastEvaluation.correctAnswerText}
              </p>
              <p className="mt-1.5 text-sm text-slate-300">{room.lastEvaluation.explanation}</p>
            </div>

            {soloDemoMode && (
              <button
                type="button"
                onClick={handleSoloNext}
                className="comic-btn mt-5 w-full rounded-2xl bg-amber-400 py-3.5 font-display text-lg font-extrabold text-[#0b0e17]"
              >
                Pokračovat →
              </button>
            )}
          </div>
        </section>
      )}

      {/* ======================== 5. KONEC BITVY ======================== */}
      {room.phase === 'finished' && (
        <section className="mx-auto my-auto flex w-full max-w-lg flex-col items-center py-6 text-center">
          <div className="comic-panel w-full rounded-3xl bg-[#1a223f] p-7">
            <Trophy size={54} className="mx-auto text-amber-400" />
            <h2 className="mt-3 font-display text-3xl font-extrabold text-amber-300">
              {room.outcome === 'victory' ? 'Boss poražen!' : 'Skvělá práce v bitvě!'}
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-300">
              Podívej se na tabuli na slavnostní pódium ocenění.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border-2 border-[#0b0e17] bg-[#0f172a] p-3">
                <p className="text-[11px] font-bold text-slate-400">Poškození</p>
                <p className="font-mono-num mt-1 text-xl font-extrabold text-amber-300">
                  {player.totalDamage}
                </p>
              </div>
              <div className="rounded-2xl border-2 border-[#0b0e17] bg-[#0f172a] p-3">
                <p className="text-[11px] font-bold text-slate-400">Přesnost</p>
                <p className="font-mono-num mt-1 text-xl font-extrabold text-cyan-300">
                  {player.answeredCount > 0
                    ? Math.round((player.accuracySum / player.answeredCount) * 100)
                    : 0}{' '}
                  %
                </p>
              </div>
              <div className="rounded-2xl border-2 border-[#0b0e17] bg-[#0f172a] p-3">
                <p className="text-[11px] font-bold text-slate-400">Nej série</p>
                <p className="font-mono-num mt-1 flex items-center justify-center gap-1 text-xl font-extrabold text-emerald-300">
                  <Flame size={16} />
                  {player.maxStreak}
                </p>
              </div>
            </div>

            {soloDemoMode && (
              <button
                type="button"
                onClick={handleStartPracticeDemo}
                className="comic-btn mt-5 w-full rounded-2xl bg-amber-400 py-3.5 font-display text-lg font-extrabold text-[#0b0e17]"
              >
                Hrát znovu
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
