import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBossMaxHp,
  computeBattleAwards,
  evaluateRound,
  generateRoomCode,
  parseAndValidateQuizJson,
  sanitizeNickname,
  scoreAnswerAccuracy,
  validateNickname,
} from './rules';
import type { Player, Question, RoomState } from '../types/game';
import { DEFAULT_QUIZZES } from '../data/defaultQuizzes';
import { normalizeRoomState } from '../services/roomService';

test('default built-in quizzes have 3 packs with 8 valid mixed questions each', () => {
  assert.equal(DEFAULT_QUIZZES.length, 3);
  for (const pack of DEFAULT_QUIZZES) {
    assert.equal(pack.questions.length, 8);
    const types = new Set(pack.questions.map((q) => q.type));
    assert.ok(types.has('mcq'));
    assert.ok(types.has('truefalse'));
    assert.ok(types.has('slider'));
    // Každá vestavěná sada projde vlastním JSON validátorem
    const parsed = parseAndValidateQuizJson(JSON.stringify(pack));
    assert.equal(parsed.ok, true);
  }
});

test('nickname sanitization and validation enforce max 20 chars and non-empty', () => {
  assert.equal(sanitizeNickname('   Eliška  <script>   '), 'Eliška script');
  assert.equal(sanitizeNickname('VelmiDlouhaPrezdivka1234567890').length, 20);
  assert.notEqual(validateNickname(' '), null);
  assert.notEqual(validateNickname('A'), null);
  assert.equal(validateNickname('Karel'), null);
});

test('room code generator produces 4 numeric digits matching Firebase rules', () => {
  const code = generateRoomCode(() => 0.25);
  assert.equal(code.length, 4);
  assert.match(code, /^[0-9]{4}$/);
});

test('boss HP scales so ~72% class accuracy can defeat the boss', () => {
  const hp8 = calculateBossMaxHp(8, 8);
  const hp24 = calculateBossMaxHp(24, 8);
  assert.ok(hp8 >= 4000 && hp8 <= 6500);
  assert.ok(hp24 > hp8 * 2.5);
});

test('slider accuracy awards 1.0 inside tolerance, partial nearby, 0 far away', () => {
  const q: Question = {
    id: 's1',
    type: 'slider',
    prompt: 'Test?',
    min: 0,
    max: 100,
    step: 1,
    correctNumber: 50,
    tolerance: 5,
    explanation: '50',
  };
  assert.equal(scoreAnswerAccuracy(q, 50), 1);
  assert.equal(scoreAnswerAccuracy(q, 55), 1);
  const partial = scoreAnswerAccuracy(q, 62);
  assert.ok(partial > 0.3 && partial < 0.9);
  assert.equal(scoreAnswerAccuracy(q, 95), 0);
});

test('evaluateRound triggers SUPERÚTOK TŘÍDY (1.5x damage) at >= 80% accuracy and shield damage on misses', () => {
  const q: Question = {
    id: 'm1',
    type: 'mcq',
    prompt: 'CPU?',
    options: ['Procesor', 'Disk', 'Myš', 'Kabel'],
    correctIndex: 0,
    explanation: 'CPU je procesor.',
  };

  const players: Player[] = Array.from({ length: 5 }, (_, i) => ({
    id: `p${i}`,
    name: `Žák ${i + 1}`,
    color: '#3b82f6',
    icon: 'zap',
    joinedAt: 1000,
    totalDamage: 0,
    correctCount: 0,
    answeredCount: 0,
    accuracySum: 0,
    currentStreak: 0,
    maxStreak: 0,
  }));

  // 4 z 5 správně = 80 % -> SUPERÚTOK TŘÍDY!
  const answersMap = {
    p0: { playerId: 'p0', questionIndex: 0, value: 0, submittedAt: 1500, elapsedMs: 1000 },
    p1: { playerId: 'p1', questionIndex: 0, value: 0, submittedAt: 2000, elapsedMs: 2000 },
    p2: { playerId: 'p2', questionIndex: 0, value: 0, submittedAt: 2500, elapsedMs: 3000 },
    p3: { playerId: 'p3', questionIndex: 0, value: 0, submittedAt: 3000, elapsedMs: 4000 },
    p4: { playerId: 'p4', questionIndex: 0, value: 2, submittedAt: 3500, elapsedMs: 5000 },
  };

  const { evaluation, updatedPlayers } = evaluateRound({
    question: q,
    questionIndex: 0,
    players,
    answersMap,
    roundDurationSec: 20,
  });

  assert.equal(evaluation.isSuperAttack, true);
  assert.equal(evaluation.correctCount, 4);
  assert.equal(evaluation.wrongCount, 1);
  assert.ok(evaluation.shieldDamage > 0);
  assert.equal(evaluation.shots.length, 4);
  assert.ok(evaluation.shots.every((s) => s.isSuper && s.damage >= 150));
  assert.equal(evaluation.fastestShooters[0].playerId, 'p0');
  assert.equal(updatedPlayers.p0.currentStreak, 1);
  assert.equal(updatedPlayers.p4.currentStreak, 0);
});

test('computeBattleAwards distributes 3 positive motivational awards', () => {
  const players: Player[] = [
    {
      id: 'a',
      name: 'Eliška',
      color: '#ec4899',
      icon: 'star',
      joinedAt: 1,
      totalDamage: 1200,
      correctCount: 7,
      answeredCount: 8,
      accuracySum: 7.0,
      currentStreak: 3,
      maxStreak: 5,
    },
    {
      id: 'b',
      name: 'Matyáš',
      color: '#3b82f6',
      icon: 'rocket',
      joinedAt: 2,
      totalDamage: 980,
      correctCount: 8,
      answeredCount: 8,
      accuracySum: 7.8,
      currentStreak: 4,
      maxStreak: 4,
    },
    {
      id: 'c',
      name: 'Jakub',
      color: '#f97316',
      icon: 'zap',
      joinedAt: 3,
      totalDamage: 900,
      correctCount: 6,
      answeredCount: 8,
      accuracySum: 6.0,
      currentStreak: 6,
      maxStreak: 6,
    },
  ];

  const awards = computeBattleAwards(players);
  assert.equal(awards.strongestShooter?.player.id, 'a');
  assert.equal(awards.mostAccurate?.player.id, 'b');
  assert.equal(awards.longestStreak?.player.id, 'c');
});

test('parseAndValidateQuizJson rejects invalid JSON and malformed questions', () => {
  assert.equal(parseAndValidateQuizJson('{invalid').ok, false);
  assert.equal(parseAndValidateQuizJson(JSON.stringify({ title: '', questions: [] })).ok, false);
  assert.equal(
    parseAndValidateQuizJson(
      JSON.stringify({
        title: 'Test',
        questions: [{ type: 'slider', prompt: 'X', min: 10, max: 5, correctNumber: 7 }],
      })
    ).ok,
    false
  );
});

test('normalizeRoomState restores empty arrays stripped by Firebase RTDB after wrong answers', () => {
  // Simuluje objekt z Firebase RTDB, kde prázdná pole shots/fastestShooters zmizí (undefined)
  // a answers s numerickým klíčem "0" se vrátí jako JS pole
  const rawFromFirebase = {
    roomCode: '4821',
    createdAt: Date.now(),
    phase: 'review',
    bossId: 'malware-drak',
    bossMaxHp: 650,
    bossHp: 650,
    shieldMax: 200,
    shieldHp: 166,
    roundDurationSec: 20,
    currentQuestionIndex: 0,
    questionStartedAt: Date.now(),
    quiz: DEFAULT_QUIZZES[0],
    demoBots: false,
    players: {},
    answers: [
      {
        stu1: { playerId: 'stu1', questionIndex: 0, value: 2, submittedAt: 100, elapsedMs: 500 },
      },
    ],
    lastEvaluation: {
      questionIndex: 0,
      totalPlayers: 1,
      answeredCount: 1,
      correctCount: 0,
      successRate: 0,
      isSuperAttack: false,
      totalBossDamage: 0,
      shieldDamage: 34,
      wrongCount: 1,
      // shots a fastestShooters byly Firebase odstraněny, protože byly []
      correctAnswerText: 'A: Procesor (CPU)',
      explanation: 'CPU je mozek počítače.',
    },
    outcome: null,
  } as unknown as RoomState;

  const normalized = normalizeRoomState(rawFromFirebase);
  assert.ok(Array.isArray(normalized.lastEvaluation?.shots));
  assert.equal(normalized.lastEvaluation?.shots.length, 0);
  assert.ok(Array.isArray(normalized.lastEvaluation?.fastestShooters));
  assert.ok(Array.isArray(normalized.lastEvaluation?.distribution));
  assert.equal(normalized.answers['0']?.stu1?.value, 2);
});
