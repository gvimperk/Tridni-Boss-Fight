// Datové typy pro kooperativní třídní kvízovou 3D hru „Třídní Boss Fight (3D Cartoon)“

export type BossId = 'malware-drak' | 'brute-force-titan' | 'ransom-kraken';

export type QuestionType = 'mcq' | 'truefalse' | 'slider';

export type RoomPhase = 'lobby' | 'question' | 'review' | 'finished';

export type AvatarIconId =
  | 'shield'
  | 'zap'
  | 'rocket'
  | 'flame'
  | 'star'
  | 'cpu'
  | 'crown'
  | 'sword';

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  explanation: string;
  // Pro typ 'mcq' (4 možnosti A/B/C/D)
  options?: [string, string, string, string];
  correctIndex?: number; // 0..3
  // Pro typ 'truefalse' (Pravda / Mýtus)
  correctBool?: boolean;
  // Pro typ 'slider' (číselný odhad na posuvníku)
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  correctNumber?: number;
  tolerance?: number; // plný zásah v toleranci, částečný do 2.5x tolerance
}

export interface QuizPack {
  id: string;
  title: string;
  subject: string;
  description: string;
  author?: string;
  isBuiltIn?: boolean;
  createdAt: number;
  questions: Question[];
}

export interface Player {
  id: string;
  name: string;
  color: string;
  icon: AvatarIconId;
  isBot?: boolean;
  joinedAt: number;
  totalDamage: number;
  correctCount: number;
  answeredCount: number;
  accuracySum: number; // součet přesnosti (0..1) za každou zodpovězenou otázku
  currentStreak: number;
  maxStreak: number;
}

export interface PlayerAnswer {
  playerId: string;
  questionIndex: number;
  // Hodnota podle typu otázky: number (0..3 pro mcq nebo hodnota posuvníku), boolean (truefalse)
  value: number | boolean;
  submittedAt: number;
  elapsedMs: number;
}

export interface AttackShot {
  playerId: string;
  playerName: string;
  color: string;
  damage: number;
  accuracy: number; // 0..1
  elapsedMs: number;
  isSuper: boolean;
}

export interface RoundEvaluation {
  questionIndex: number;
  totalPlayers: number;
  answeredCount: number;
  correctCount: number;
  successRate: number; // 0..1
  isSuperAttack: boolean;
  totalBossDamage: number;
  shieldDamage: number;
  wrongCount: number;
  shots: AttackShot[];
  fastestShooters: AttackShot[];
  distribution: { label: string; count: number; isCorrect: boolean; color: string }[];
  correctAnswerText: string;
  explanation: string;
}

export interface BattleAwards {
  strongestShooter: { player: Player; valueText: string } | null;
  mostAccurate: { player: Player; valueText: string } | null;
  longestStreak: { player: Player; valueText: string } | null;
}

export interface RoomState {
  roomCode: string;
  createdAt: number;
  phase: RoomPhase;
  bossId: BossId;
  bossMaxHp: number;
  bossHp: number;
  shieldMax: number;
  shieldHp: number;
  roundDurationSec: 15 | 20 | 30;
  currentQuestionIndex: number;
  questionStartedAt: number;
  quiz: QuizPack;
  demoBots: boolean;
  players: Record<string, Player>;
  answers: Record<string, Record<string, PlayerAnswer>>; // answers[qIndex][playerId]
  lastEvaluation: RoundEvaluation | null;
  outcome: 'victory' | 'survived' | 'shield-broken' | null;
}

export interface BossDefinition {
  id: BossId;
  name: string;
  subtitle: string;
  description: string;
  primaryColor: string;
  accentColor: string;
  badgeText: string;
}

export interface BossVisualCommand {
  id: number;
  type: 'shots' | 'super-attack' | 'counter-attack' | 'victory' | 'idle';
  shots?: AttackShot[];
  totalDamage?: number;
  wrongCount?: number;
}
