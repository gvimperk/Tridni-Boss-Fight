import type {
  AttackShot,
  BattleAwards,
  Player,
  PlayerAnswer,
  Question,
  QuizPack,
  RoundEvaluation,
} from '../types/game';

/** Učitelský PIN chránící ukládání do společné školní knihovny sad. */
export const TEACHER_LIBRARY_PIN = '2026';

/** Sanitizace přezdívky žáka (oříznutí mezer, odstranění řídicích znaků, max. 20 znaků). */
export const sanitizeNickname = (raw: string): string => {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 20);
};

/** Validace přezdívky: musí mít alespoň 2 znaky a nejvýše 20 znaků. */
export const validateNickname = (raw: string): string | null => {
  const clean = sanitizeNickname(raw);
  if (clean.length < 2) {
    return 'Zadej přezdívku dlouhou alespoň 2 znaky.';
  }
  return null;
};

/** Sanitizace a formátování 4místného číselného kódu místnosti (odpovídá Firebase pravidlu /^[0-9]{4}$/). */
export const normalizeRoomCode = (raw: string): string => {
  return raw.replace(/[^0-9]/g, '').slice(0, 4);
};

/** Generátor 4místného číselného kódu místnosti (1000–9999) kompatibilního s Firebase pravidly. */
export const generateRoomCode = (randomFn: () => number = Math.random): string => {
  const num = 1000 + Math.floor(randomFn() * 9000);
  return String(Math.min(9999, Math.max(1000, num)));
};

/**
 * Výpočet maximálního HP Bosse podle počtu žáků a počtu otázek tak,
 * aby třída porazila Bosse při přibližně 70–75 % celkové úspěšnosti.
 */
export const calculateBossMaxHp = (playerCount: number, questionCount: number): number => {
  const safePlayers = Math.max(1, playerCount);
  const safeQuestions = Math.max(1, questionCount);
  const baseDamagePerCorrect = 100;
  // Průměrný zásah se započteným rychlostním bonusem činí ~115 HP.
  // Cíl: ~72 % úspěšnost třídy + občasný superútok pohodlně srazí Bosse na 0 HP.
  const avgExpectedPerPlayerQuestion = baseDamagePerCorrect * 1.15;
  const rawHp = safePlayers * safeQuestions * avgExpectedPerPlayerQuestion * 0.72;
  return Math.max(300, Math.round(rawHp / 50) * 50);
};

/**
 * Výpočet maximálního Štítu třídy (škálovaný podle počtu otázek).
 */
export const calculateClassShieldMax = (questionCount: number): number => {
  return Math.max(100, questionCount * 25);
};

/**
 * Vyhodnocení přesnosti jedné odpovědi v rozsahu 0..1.
 * Pro A/B/C/D a Pravda/Mýtus je to 1 nebo 0; pro posuvník lineární přesnost podle tolerance.
 */
export const scoreAnswerAccuracy = (
  question: Question,
  value: number | boolean
): number => {
  if (question.type === 'mcq') {
    return typeof value === 'number' && value === question.correctIndex ? 1 : 0;
  }

  if (question.type === 'truefalse') {
    return typeof value === 'boolean' && value === question.correctBool ? 1 : 0;
  }

  // Typ 'slider' — body podle přesnosti vůči cílové hodnotě
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 0;
  }

  const target = question.correctNumber ?? 0;
  const min = question.min ?? 0;
  const max = question.max ?? 100;
  const range = Math.max(1, max - min);
  const tol = Math.max(0, question.tolerance ?? Math.round(range * 0.08));
  const diff = Math.abs(value - target);

  if (diff <= tol) {
    return 1;
  }

  // Částečná přesnost až do 28 % rozsahu (nebo 3× tolerance)
  const falloffMax = Math.max(tol * 3, range * 0.28);
  if (diff >= falloffMax) {
    return 0;
  }

  const ratio = 1 - (diff - tol) / (falloffMax - tol);
  return Math.max(0, Math.min(1, Number(ratio.toFixed(2))));
};

/** Lidsky čitelný text správné odpovědi pro obrazovku vyhodnocení. */
export const formatCorrectAnswer = (question: Question): string => {
  if (question.type === 'mcq' && question.options) {
    const idx = question.correctIndex ?? 0;
    const letter = ['A', 'B', 'C', 'D'][idx] ?? 'A';
    return `${letter}: ${question.options[idx] ?? ''}`;
  }
  if (question.type === 'truefalse') {
    return question.correctBool ? 'Pravda' : 'Mýtus';
  }
  const unit = question.unit ? ` ${question.unit}` : '';
  const tol = question.tolerance && question.tolerance > 0 ? ` (± ${question.tolerance})` : '';
  return `${question.correctNumber ?? 0}${unit}${tol}`;
};

/**
 * Vyhodnocení celého kola na tabuli:
 * - Spočítá přesnost a poškození za každého žáka (včetně rychlostního bonusu)
 * - Při úspěšnosti >= 80 % třídy aktivuje „SUPERÚTOK TŘÍDY!“ (1,5× poškození)
 * - Za chybné odpovědi spočítá protiútok Bosse proti Štítu třídy
 */
export const evaluateRound = (params: {
  question: Question;
  questionIndex: number;
  players: Player[];
  answersMap: Record<string, PlayerAnswer>;
  roundDurationSec: number;
}): {
  evaluation: RoundEvaluation;
  updatedPlayers: Record<string, Player>;
} => {
  const { question, questionIndex, players, answersMap, roundDurationSec } = params;
  const maxDurationMs = Math.max(1000, roundDurationSec * 1000);
  const totalPlayers = players.length;

  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;

  interface TempShot {
    player: Player;
    accuracy: number;
    baseDamage: number;
    elapsedMs: number;
  }

  const tempShots: TempShot[] = [];
  const updatedPlayers: Record<string, Player> = {};

  // Příprava rozložení odpovědí pro přehledový graf na tabuli
  const distribution: { label: string; count: number; isCorrect: boolean; color: string }[] = [];
  if (question.type === 'mcq' && question.options) {
    const colors = ['#ef4444', '#3b82f6', '#eab308', '#22c55e'];
    const letters = ['A', 'B', 'C', 'D'];
    question.options.forEach((opt, i) => {
      distribution.push({
        label: `${letters[i]} · ${opt}`,
        count: 0,
        isCorrect: i === question.correctIndex,
        color: colors[i],
      });
    });
  } else if (question.type === 'truefalse') {
    distribution.push(
      { label: 'Pravda', count: 0, isCorrect: question.correctBool === true, color: '#22c55e' },
      { label: 'Mýtus', count: 0, isCorrect: question.correctBool === false, color: '#ef4444' }
    );
  } else {
    distribution.push(
      { label: 'Přesný zásah', count: 0, isCorrect: true, color: '#22c55e' },
      { label: 'Blízko cíle', count: 0, isCorrect: true, color: '#eab308' },
      { label: 'Mimo cíl', count: 0, isCorrect: false, color: '#ef4444' }
    );
  }

  players.forEach((player) => {
    const ans = answersMap[player.id];
    if (!ans) {
      wrongCount += 1;
      updatedPlayers[player.id] = {
        ...player,
        currentStreak: 0,
      };
      return;
    }

    answeredCount += 1;
    const accuracy = scoreAnswerAccuracy(question, ans.value);

    // Zapíše odpověď do distribuce
    if (question.type === 'mcq' && typeof ans.value === 'number' && distribution[ans.value]) {
      distribution[ans.value].count += 1;
    } else if (question.type === 'truefalse' && typeof ans.value === 'boolean') {
      distribution[ans.value ? 0 : 1].count += 1;
    } else if (question.type === 'slider') {
      if (accuracy >= 0.85) distribution[0].count += 1;
      else if (accuracy >= 0.35) distribution[1].count += 1;
      else distribution[2].count += 1;
    }

    const isConsideredCorrect = accuracy >= 0.5;
    if (isConsideredCorrect) {
      correctCount += 1;
      const clampedElapsed = Math.max(0, Math.min(maxDurationMs, ans.elapsedMs));
      const speedFactor = 1 - clampedElapsed / maxDurationMs; // 0..1
      const speedBonus = Math.round(speedFactor * 30); // až +30 bonus za rychlost
      const baseDamage = Math.max(35, Math.round(100 * accuracy) + speedBonus);

      tempShots.push({
        player,
        accuracy,
        baseDamage,
        elapsedMs: clampedElapsed,
      });
    } else {
      wrongCount += 1;
      updatedPlayers[player.id] = {
        ...player,
        answeredCount: player.answeredCount + 1,
        accuracySum: player.accuracySum + accuracy,
        currentStreak: 0,
      };
    }
  });

  const successRate = totalPlayers > 0 ? correctCount / totalPlayers : 0;
  // SUPERÚTOK TŘÍDY při alespoň 80 % úspěšnosti (a alespoň 1 správné odpovědi)
  const isSuperAttack = correctCount > 0 && successRate >= 0.8;
  const multiplier = isSuperAttack ? 1.5 : 1;

  const shots: AttackShot[] = tempShots.map((item) => {
    const finalDamage = Math.round(item.baseDamage * multiplier);
    const nextStreak = item.player.currentStreak + 1;

    updatedPlayers[item.player.id] = {
      ...item.player,
      totalDamage: item.player.totalDamage + finalDamage,
      correctCount: item.player.correctCount + 1,
      answeredCount: item.player.answeredCount + 1,
      accuracySum: item.player.accuracySum + item.accuracy,
      currentStreak: nextStreak,
      maxStreak: Math.max(item.player.maxStreak, nextStreak),
    };

    return {
      playerId: item.player.id,
      playerName: item.player.name,
      color: item.player.color,
      damage: finalDamage,
      accuracy: item.accuracy,
      elapsedMs: item.elapsedMs,
      isSuper: isSuperAttack,
    };
  });

  const totalBossDamage = shots.reduce((sum, s) => sum + s.damage, 0);

  // Nejrychlejší střelci kola (top 3 podle času odeslání)
  const fastestShooters = [...shots]
    .sort((a, b) => a.elapsedMs - b.elapsedMs)
    .slice(0, 3);

  // Protiútok Bosse na Štít třídy (pokud někdo odpověděl špatně a nebyl stoprocentní úspěch)
  const wrongRatio = totalPlayers > 0 ? wrongCount / totalPlayers : 0;
  const shieldDamage =
    wrongCount > 0 ? Math.max(8, Math.round(wrongRatio * 34)) : 0;

  return {
    evaluation: {
      questionIndex,
      totalPlayers,
      answeredCount,
      correctCount,
      successRate,
      isSuperAttack,
      totalBossDamage,
      shieldDamage,
      wrongCount,
      shots,
      fastestShooters,
      distribution,
      correctAnswerText: formatCorrectAnswer(question),
      explanation: question.explanation,
    },
    updatedPlayers,
  };
};

/**
 * Výpočet 3 motivačních individuálních ocenění na konci bitvy bez zostuzení posledních míst:
 * 1. Nejsilnější střelec (největší celkové poškození)
 * 2. Nejpřesnější hráč (nejvyšší průměrná přesnost)
 * 3. Nejdelší série (nejdelší řada správných zásahů v řadě)
 */
export const computeBattleAwards = (players: Player[]): BattleAwards => {
  if (players.length === 0) {
    return {
      strongestShooter: null,
      mostAccurate: null,
      longestStreak: null,
    };
  }

  const byDamage = [...players].sort((a, b) => b.totalDamage - a.totalDamage);
  const strongest = byDamage[0];

  const accuracyOf = (p: Player): number =>
    p.answeredCount > 0 ? p.accuracySum / p.answeredCount : 0;

  const byAccuracy = [...players].sort((a, b) => {
    const diff = accuracyOf(b) - accuracyOf(a);
    if (Math.abs(diff) > 0.001) return diff;
    return b.correctCount - a.correctCount;
  });

  // Snažíme se rozdat ocenění různým žákům, pokud mají srovnatelný skvělý výkon
  const mostAccurate =
    byAccuracy.find((p) => p.id !== strongest.id && accuracyOf(p) > 0) ?? byAccuracy[0];

  const byStreak = [...players].sort((a, b) => {
    if (b.maxStreak !== a.maxStreak) return b.maxStreak - a.maxStreak;
    return b.totalDamage - a.totalDamage;
  });

  const longestStreak =
    byStreak.find(
      (p) => p.id !== strongest.id && p.id !== mostAccurate.id && p.maxStreak > 0
    ) ?? byStreak[0];

  return {
    strongestShooter: {
      player: strongest,
      valueText: `${strongest.totalDamage} HP poškození`,
    },
    mostAccurate: {
      player: mostAccurate,
      valueText: `${Math.round(accuracyOf(mostAccurate) * 100)} % přesnost`,
    },
    longestStreak: {
      player: longestStreak,
      valueText: `${longestStreak.maxStreak}× v řadě`,
    },
  };
};

/** Bezpečné parsování a validace importované JSON kvízové sady. */
export const parseAndValidateQuizJson = (
  rawJson: string
): { ok: true; quiz: QuizPack } | { ok: false; error: string } => {
  try {
    const parsed = JSON.parse(rawJson) as Partial<QuizPack>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Soubor neobsahuje platný JSON objekt.' };
    }
    const title = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 80) : '';
    if (!title) {
      return { ok: false, error: 'Chybí název sady (pole "title").' };
    }
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      return { ok: false, error: 'Sada musí obsahovat alespoň jednu otázku (pole "questions").' };
    }

    const validatedQuestions: Question[] = [];
    for (let i = 0; i < parsed.questions.length; i++) {
      const q = parsed.questions[i] as Partial<Question>;
      const prompt = typeof q?.prompt === 'string' ? q.prompt.trim() : '';
      if (!prompt) {
        return { ok: false, error: `Otázka č. ${i + 1} nemá zadaný text (pole "prompt").` };
      }
      const explanation =
        typeof q.explanation === 'string' && q.explanation.trim()
          ? q.explanation.trim()
          : 'Správná odpověď byla vyhodnocena.';

      if (q.type === 'mcq') {
        if (!Array.isArray(q.options) || q.options.length !== 4) {
          return {
            ok: false,
            error: `Otázka č. ${i + 1} (A/B/C/D) musí mít přesně 4 možnosti v poli "options".`,
          };
        }
        const opts = q.options.map((o) => String(o ?? '').trim());
        if (opts.some((o) => !o)) {
          return {
            ok: false,
            error: `Otázka č. ${i + 1} (A/B/C/D) obsahuje prázdnou možnost.`,
          };
        }
        const correctIndex = Number(q.correctIndex);
        if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
          return {
            ok: false,
            error: `Otázka č. ${i + 1} musí mít "correctIndex" mezi 0 a 3.`,
          };
        }
        validatedQuestions.push({
          id: q.id || `q-${Date.now()}-${i}`,
          type: 'mcq',
          prompt,
          options: [opts[0], opts[1], opts[2], opts[3]],
          correctIndex,
          explanation,
        });
      } else if (q.type === 'truefalse') {
        if (typeof q.correctBool !== 'boolean') {
          return {
            ok: false,
            error: `Otázka č. ${i + 1} (Pravda/Mýtus) musí mít "correctBool" typu true nebo false.`,
          };
        }
        validatedQuestions.push({
          id: q.id || `q-${Date.now()}-${i}`,
          type: 'truefalse',
          prompt,
          correctBool: q.correctBool,
          explanation,
        });
      } else if (q.type === 'slider') {
        const min = Number(q.min);
        const max = Number(q.max);
        const correctNumber = Number(q.correctNumber);
        const step = Number(q.step ?? 1);
        const tolerance = Number(q.tolerance ?? 0);

        if (
          Number.isNaN(min) ||
          Number.isNaN(max) ||
          Number.isNaN(correctNumber) ||
          min >= max
        ) {
          return {
            ok: false,
            error: `Otázka č. ${i + 1} (Posuvník) má neplatný rozsah min/max nebo cílovou hodnotu.`,
          };
        }
        if (correctNumber < min || correctNumber > max) {
          return {
            ok: false,
            error: `Otázka č. ${i + 1} (Posuvník): "correctNumber" musí ležet mezi min a max.`,
          };
        }

        validatedQuestions.push({
          id: q.id || `q-${Date.now()}-${i}`,
          type: 'slider',
          prompt,
          min,
          max,
          step: step > 0 ? step : 1,
          unit: typeof q.unit === 'string' ? q.unit.trim() : '',
          correctNumber,
          tolerance: tolerance >= 0 ? tolerance : 0,
          explanation,
        });
      } else {
        return {
          ok: false,
          error: `Otázka č. ${i + 1} má neznámý typ "${String(q?.type)}". Povolené jsou mcq, truefalse, slider.`,
        };
      }
    }

    return {
      ok: true,
      quiz: {
        id:
          typeof parsed.id === 'string' && parsed.id.trim()
            ? parsed.id.trim().replace(/[^a-zA-Z0-9_-]/g, '')
            : `quiz-${Date.now()}`,
        title,
        subject:
          typeof parsed.subject === 'string' && parsed.subject.trim()
            ? parsed.subject.trim()
            : 'Vlastní předmět',
        description:
          typeof parsed.description === 'string' ? parsed.description.trim() : '',
        author:
          typeof parsed.author === 'string' && parsed.author.trim()
            ? parsed.author.trim()
            : 'Učitel',
        isBuiltIn: false,
        createdAt: Date.now(),
        questions: validatedQuestions,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Neplatný JSON formát. Zkontroluj uvozovky a čárky.',
    };
  }
};

/** Hotový AI prompt, který si učitel jedním klikem zkopíruje a vloží do libovolného chatbota. */
export const AI_QUIZ_GENERATOR_PROMPT = `Vytvoř kvízovou sadu pro českou školní hru „Třídní Boss Fight“ na téma: [DOPLŇTE TÉMA A ROČNÍK, např. Dějepis 8. třída – Průmyslová revoluce].

Vrať POUZE čistý validní JSON (bez dalšího textu okolo) v přesně této struktuře s celkem 8 otázkami (namíchej typy "mcq", "truefalse" a "slider"):

{
  "title": "Název sady",
  "subject": "Předmět",
  "description": "Krátký popis pro žáky",
  "questions": [
    {
      "id": "q-1",
      "type": "mcq",
      "prompt": "Text otázky se 4 možnostmi?",
      "options": ["Možnost A", "Možnost B", "Možnost C", "Možnost D"],
      "correctIndex": 0,
      "explanation": "Krátké a jasné české vysvětlení správné odpovědi."
    },
    {
      "id": "q-2",
      "type": "truefalse",
      "prompt": "Tvrzení, u kterého žáci rozhodují, zda jde o Pravdu nebo Mýtus.",
      "correctBool": true,
      "explanation": "Vysvětlení, proč je tvrzení pravdivé nebo nepravdivé."
    },
    {
      "id": "q-3",
      "type": "slider",
      "prompt": "Číselná odhadovací otázka (např. letopočet nebo hodnota)?",
      "min": 1700,
      "max": 1950,
      "step": 5,
      "unit": "",
      "correctNumber": 1781,
      "tolerance": 10,
      "explanation": "Vysvětlení správného čísla."
    }
  ]
}`;
