import { useCallback, useEffect, useState } from 'react';
import { QuizEditor } from './components/QuizEditor';
import { RoleSelector } from './components/RoleSelector';
import { StudentScreen } from './components/StudentScreen';
import { TeacherScreen } from './components/TeacherScreen';
import { DEFAULT_QUIZZES } from './data/defaultQuizzes';
import { normalizeRoomCode } from './game/rules';
import { loadAllQuizzes } from './services/roomService';
import { soundEngine } from './services/soundEngine';
import type { QuizPack } from './types/game';

type AppView = 'role-select' | 'teacher' | 'student' | 'editor';

/**
 * Hlavní kořenová komponenta aplikace „Třídní Boss Fight (3D Cartoon)“.
 * Automaticky rozpozná parametr ?join=XXXX z QR kódu (otevře přihlášení žáka)
 * a ?autostart=1 pro přímý vstup na tabuli učitele v Demo režimu.
 */
export default function App() {
  const [view, setView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('join')) return 'student';
    if (params.get('autostart') === '1') return 'teacher';
    return 'role-select';
  });

  const [returnView, setReturnView] = useState<AppView>('role-select');

  const [initialJoinCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return normalizeRoomCode(params.get('join') ?? '');
  });

  const [autostartDemo] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  });

  const [quizzes, setQuizzes] = useState<QuizPack[]>(DEFAULT_QUIZZES);
  const [muted, setMuted] = useState<boolean>(false);

  // Načtení vestavěných, lokálních i sdílených školních sad z Firebase
  useEffect(() => {
    let active = true;
    loadAllQuizzes().then((loaded) => {
      if (active && loaded.length > 0) {
        setQuizzes(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Synchronizace data-state na <body> pro čisté stavové sledování
  const handlePhaseChange = useCallback((phase: string) => {
    document.body.dataset.state = phase;
  }, []);

  useEffect(() => {
    if (view === 'role-select') document.body.dataset.state = 'role-select';
    else if (view === 'editor') document.body.dataset.state = 'editor';
  }, [view]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  }, []);

  if (view === 'teacher') {
    return (
      <TeacherScreen
        quizzes={quizzes}
        initialDemoBots={autostartDemo}
        muted={muted}
        onToggleMute={handleToggleMute}
        onOpenEditor={() => {
          setReturnView('teacher');
          setView('editor');
        }}
        onExit={() => setView('role-select')}
        onPhaseChange={handlePhaseChange}
      />
    );
  }

  if (view === 'student') {
    return (
      <StudentScreen
        initialRoomCode={initialJoinCode}
        onExit={() => setView('role-select')}
        onPhaseChange={handlePhaseChange}
      />
    );
  }

  if (view === 'editor') {
    return (
      <QuizEditor
        quizzes={quizzes}
        onQuizzesUpdated={setQuizzes}
        onClose={() => setView(returnView)}
      />
    );
  }

  return (
    <RoleSelector
      muted={muted}
      onToggleMute={handleToggleMute}
      onSelectTeacher={() => setView('teacher')}
      onSelectStudent={() => setView('student')}
      onOpenEditor={() => {
        setReturnView('role-select');
        setView('editor');
      }}
    />
  );
}
