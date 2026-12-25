import {
  ArrowLeft,
  Check,
  CloudUpload,
  Copy,
  Download,
  FileJson,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  AI_QUIZ_GENERATOR_PROMPT,
  parseAndValidateQuizJson,
} from '../game/rules';
import {
  saveQuizLocally,
  saveQuizToSharedLibrary,
} from '../services/roomService';
import { soundEngine } from '../services/soundEngine';
import type { Question, QuestionType, QuizPack } from '../types/game';

interface QuizEditorProps {
  quizzes: QuizPack[];
  onQuizzesUpdated: (nextQuizzes: QuizPack[]) => void;
  onClose: () => void;
}

const createEmptyQuestion = (type: QuestionType = 'mcq'): Question => {
  const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'truefalse') {
    return {
      id,
      type: 'truefalse',
      prompt: 'Nové tvrzení pro rozhodnutí Pravda / Mýtus.',
      correctBool: true,
      explanation: 'Krátké vysvětlení správné odpovědi.',
    };
  }
  if (type === 'slider') {
    return {
      id,
      type: 'slider',
      prompt: 'Nový číselný odhad na posuvníku?',
      min: 0,
      max: 100,
      step: 1,
      unit: '',
      correctNumber: 50,
      tolerance: 5,
      explanation: 'Vysvětlení správné hodnoty.',
    };
  }
  return {
    id,
    type: 'mcq',
    prompt: 'Nová otázka se 4 možnostmi?',
    options: ['Možnost A', 'Možnost B', 'Možnost C', 'Možnost D'],
    correctIndex: 0,
    explanation: 'Krátké vysvětlení správné odpovědi.',
  };
};

/**
 * Editor kvízových sad a společná školní knihovna.
 * Podporuje úpravu všech 3 typů otázek, Import/Export .json, AI prompt jedním klikem
 * a sdílení do školní knihovny chráněné učitelským PINem (2026).
 */
export function QuizEditor({
  quizzes,
  onQuizzesUpdated,
  onClose,
}: QuizEditorProps) {
  const [selectedId, setSelectedId] = useState<string>(quizzes[0]?.id ?? '');
  const [draft, setDraft] = useState<QuizPack>(() => {
    const first = quizzes[0];
    return first
      ? JSON.parse(JSON.stringify(first))
      : {
          id: `quiz-${Date.now()}`,
          title: 'Nová sada otázek',
          subject: 'Obecný přehled',
          description: '',
          createdAt: Date.now(),
          questions: [createEmptyQuestion('mcq')],
        };
  });

  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);
  const [showImportBox, setShowImportBox] = useState(false);
  const [importText, setImportText] = useState('');
  const [showPinDialog, setShowPinDialog] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [savingCloud, setSavingCloud] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
  };

  const selectPack = (pack: QuizPack) => {
    soundEngine.playClick();
    setSelectedId(pack.id);
    setDraft(JSON.parse(JSON.stringify(pack)));
    setStatusMsg(null);
  };

  const handleCreateNewPack = () => {
    soundEngine.playClick();
    const fresh: QuizPack = {
      id: `quiz-${Date.now()}`,
      title: 'Moje nová sada',
      subject: 'Vlastní předmět',
      description: 'Krátký popis sady pro třídu.',
      author: 'Učitel',
      isBuiltIn: false,
      createdAt: Date.now(),
      questions: [
        createEmptyQuestion('mcq'),
        createEmptyQuestion('truefalse'),
        createEmptyQuestion('slider'),
      ],
    };
    setSelectedId(fresh.id);
    setDraft(fresh);
    showToast('ok', 'Vytvořena nová rozpracovaná sada. Upravte otázky a uložte ji.');
  };

  const updateQuestion = (index: number, patch: Partial<Question>) => {
    setDraft((prev) => {
      const nextQuestions = [...prev.questions];
      nextQuestions[index] = { ...nextQuestions[index], ...patch };
      return { ...prev, questions: nextQuestions };
    });
  };

  const changeQuestionType = (index: number, nextType: QuestionType) => {
    setDraft((prev) => {
      const old = prev.questions[index];
      const base = createEmptyQuestion(nextType);
      base.id = old.id;
      base.prompt = old.prompt;
      base.explanation = old.explanation;
      const nextQuestions = [...prev.questions];
      nextQuestions[index] = base;
      return { ...prev, questions: nextQuestions };
    });
  };

  const handleAddQuestion = (type: QuestionType) => {
    soundEngine.playClick();
    setDraft((prev) => ({
      ...prev,
      questions: [...prev.questions, createEmptyQuestion(type)],
    }));
  };

  const handleDeleteQuestion = (index: number) => {
    if (draft.questions.length <= 1) {
      showToast('err', 'Sada musí obsahovat alespoň jednu otázku.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== index),
    }));
  };

  const validateCurrentDraft = (): QuizPack | null => {
    const check = parseAndValidateQuizJson(JSON.stringify(draft));
    if (!check.ok) {
      showToast('err', check.error);
      return null;
    }
    return {
      ...check.quiz,
      id: draft.isBuiltIn ? `custom-${Date.now()}` : draft.id,
      isBuiltIn: false,
    };
  };

  // Uložení sady lokálně v tomto prohlížeči
  const handleSaveLocal = () => {
    soundEngine.playClick();
    const valid = validateCurrentDraft();
    if (!valid) return;
    saveQuizLocally(valid);
    const updatedList = [
      ...quizzes.filter((q) => q.id !== valid.id),
      valid,
    ];
    onQuizzesUpdated(updatedList);
    setSelectedId(valid.id);
    setDraft(valid);
    showToast('ok', `Sada „${valid.title}“ byla uložena do tohoto prohlížeče.`);
  };

  // Uložení do společné školní knihovny (chráněno PINem 2026)
  const handleConfirmLibrarySave = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = validateCurrentDraft();
    if (!valid) return;

    setSavingCloud(true);
    const res = await saveQuizToSharedLibrary(valid, pinInput);
    setSavingCloud(false);

    if (!res.ok) {
      showToast('err', res.error);
      return;
    }

    const updatedList = [
      ...quizzes.filter((q) => q.id !== valid.id),
      valid,
    ];
    onQuizzesUpdated(updatedList);
    setSelectedId(valid.id);
    setDraft(valid);
    setShowPinDialog(false);
    setPinInput('');
    showToast(
      'ok',
      res.savedToCloud
        ? `Sada „${valid.title}“ byla uložena do společné školní knihovny — kolegové ji hned uvidí!`
        : `PIN ověřen! Sada „${valid.title}“ byla uložena lokálně (cloud Firebase momentálně nedostupný).`
    );
  };

  // Export jako .json soubor
  const handleExportJson = () => {
    soundEngine.playClick();
    const valid = validateCurrentDraft();
    if (!valid) return;
    const blob = new Blob([JSON.stringify(valid, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${valid.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('ok', 'Soubor .json byl stažen.');
  };

  // Import vloženého JSON textu
  const handleImportJsonText = () => {
    const parsed = parseAndValidateQuizJson(importText);
    if (!parsed.ok) {
      showToast('err', parsed.error);
      return;
    }
    const imported: QuizPack = {
      ...parsed.quiz,
      id: `imported-${Date.now()}`,
      isBuiltIn: false,
    };
    saveQuizLocally(imported);
    onQuizzesUpdated([...quizzes, imported]);
    setSelectedId(imported.id);
    setDraft(imported);
    setImportText('');
    setShowImportBox(false);
    showToast('ok', `Sada „${imported.title}“ (${imported.questions.length} otázek) byla úspěšně importována!`);
  };

  // Import ze souboru .json
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const parsed = parseAndValidateQuizJson(content);
      if (!parsed.ok) {
        showToast('err', parsed.error);
        return;
      }
      const imported: QuizPack = {
        ...parsed.quiz,
        id: `imported-${Date.now()}`,
        isBuiltIn: false,
      };
      saveQuizLocally(imported);
      onQuizzesUpdated([...quizzes, imported]);
      setSelectedId(imported.id);
      setDraft(imported);
      showToast('ok', `Soubor „${file.name}“ byl úspěšně importován!`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Kopírování AI promptu pro tvorbu nové sady libovolného předmětu
  const handleCopyAiPrompt = async () => {
    soundEngine.playClick();
    try {
      await navigator.clipboard.writeText(AI_QUIZ_GENERATOR_PROMPT);
      setPromptCopied(true);
      showToast(
        'ok',
        'AI prompt byl zkopírován! Vložte ho do libovolného AI chatu, doplňte téma a vygenerovaný JSON vložte přes „Importovat JSON“.'
      );
      window.setTimeout(() => setPromptCopied(false), 3000);
    } catch {
      setShowImportBox(true);
      setImportText(AI_QUIZ_GENERATOR_PROMPT);
      showToast('ok', 'Prompt byl vložen do textového pole níže — můžete jej zkopírovat ručně.');
    }
  };

  return (
    <main className="min-h-screen bg-[#12172b] px-4 py-6 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Hlavička editoru */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              className="comic-btn inline-flex items-center gap-1.5 rounded-xl bg-[#1e293b] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#27354c]"
            >
              <ArrowLeft size={17} />
              Zpět
            </button>
            <div>
              <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
                Editor a školní knihovna sad
              </h1>
              <p className="text-xs font-medium text-slate-300">
                Upravujte otázky, importujte JSON nebo sdílejte sady s kolegy ve škole.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyAiPrompt}
              className="comic-btn inline-flex items-center gap-2 rounded-xl bg-[#7c3aed] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#6d28d9]"
            >
              {promptCopied ? <Check size={17} /> : <Sparkles size={17} />}
              {promptCopied
                ? 'AI prompt zkopírován!'
                : 'Zkopírovat AI prompt pro vytvoření nové sady otázek'}
            </button>
          </div>
        </header>

        {/* Stavová zpráva */}
        {statusMsg && (
          <div
            role="status"
            className={`mb-5 rounded-2xl border-2 border-[#0b0e17] px-4 py-3 text-sm font-bold ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-500 text-[#0b0e17]'
                : 'bg-rose-500 text-white'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* Dvou-sloupcové rozvržení: Seznam sad vlevo, Editor vpravo */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
          {/* LEVÝ SLOUPEC: Knihovna sad + Import/Export */}
          <aside className="flex flex-col gap-4">
            <div className="comic-panel rounded-3xl bg-[#1a223f] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-white">
                  Knihovna sad ({quizzes.length})
                </h2>
                <button
                  type="button"
                  onClick={handleCreateNewPack}
                  className="comic-btn inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-[#0b0e17]"
                >
                  <Plus size={14} />
                  Nová sada
                </button>
              </div>

              <div className="space-y-2">
                {quizzes.map((pack) => {
                  const active = pack.id === selectedId;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => selectPack(pack)}
                      className={`w-full rounded-xl border-2 border-[#0b0e17] p-3 text-left transition-colors ${
                        active
                          ? 'bg-[#312e81] text-white ring-2 ring-amber-400'
                          : 'bg-[#0f172a] text-slate-200 hover:bg-[#1e293b]'
                      }`}
                    >
                      <div className="font-display text-sm font-bold">{pack.title}</div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {pack.subject} · {pack.questions.length} otázek ·{' '}
                        {pack.isBuiltIn ? 'Vestavěná' : 'Školní / Vlastní'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Import / Export JSON */}
            <div className="comic-panel rounded-3xl bg-[#1a223f] p-4">
              <h3 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
                <FileJson size={18} className="text-cyan-400" />
                Import a Export (.json)
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="comic-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1e293b] px-3 py-2 text-xs font-bold text-white hover:bg-[#27354c]"
                >
                  <Download size={15} />
                  Export .json
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="comic-btn inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1e293b] px-3 py-2 text-xs font-bold text-white hover:bg-[#27354c]"
                >
                  <Upload size={15} />
                  Nahrát .json
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowImportBox((v) => !v)}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#0b0e17] bg-[#0f172a] py-2 text-xs font-bold text-cyan-300 hover:bg-[#1e293b]"
              >
                <Copy size={14} />
                {showImportBox ? 'Skrýt vložení JSON textu' : 'Vložit JSON text z AI'}
              </button>

              {showImportBox && (
                <div className="mt-3 space-y-2">
                  <textarea
                    rows={6}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder='Sem vložte vygenerovaný JSON sady...'
                    className="w-full rounded-xl border-2 border-[#0b0e17] bg-[#0b1120] p-2.5 font-mono text-xs text-slate-100 focus:outline-2 focus:outline-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={handleImportJsonText}
                    className="comic-btn w-full rounded-xl bg-cyan-400 py-2 text-xs font-extrabold text-[#0b0e17]"
                  >
                    Importovat vložený JSON
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* PRAVÝ SLOUPEC: Formulář aktuální sady a jejích otázek */}
          <section className="comic-panel flex flex-col gap-5 rounded-3xl bg-[#1a223f] p-5 sm:p-6">
            {/* Akční lišta pro uložení */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-700/80 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  Úprava sady
                </h2>
                {draft.isBuiltIn && (
                  <p className="text-xs text-amber-300">
                    Vestavěná sada zůstane zachována — uložením vytvoříte vlastní upravenou kopii.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveLocal}
                  className="comic-btn inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-extrabold text-[#0b0e17] hover:bg-cyan-300"
                >
                  <Save size={16} />
                  Uložit lokálně
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setShowPinDialog((v) => !v);
                    setStatusMsg(null);
                  }}
                  className="comic-btn inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-[#0b0e17] hover:bg-amber-300"
                >
                  <CloudUpload size={16} />
                  Uložit do společné školní knihovny
                </button>
              </div>
            </div>

            {/* Inline ověření učitelského PINu (2026) pro společnou školní knihovnu */}
            {showPinDialog && (
              <form
                onSubmit={handleConfirmLibrarySave}
                className="flex flex-wrap items-end gap-3 rounded-2xl border-2 border-amber-400 bg-[#0f172a] p-4"
              >
                <div className="min-w-[200px] flex-1">
                  <label
                    htmlFor="teacher-library-pin"
                    className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-300"
                  >
                    <Lock size={14} />
                    Učitelský PIN pro společnou školní knihovnu
                  </label>
                  <input
                    id="teacher-library-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Zadejte učitelský PIN"
                    className="font-mono-num w-full rounded-xl border-2 border-[#0b0e17] bg-[#1e293b] px-3 py-2 text-sm font-bold text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingCloud}
                  className="comic-btn rounded-xl bg-emerald-400 px-4 py-2 text-sm font-extrabold text-[#0b0e17]"
                >
                  {savingCloud ? 'Ukládám…' : 'Ověřit PIN a publikovat'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPinDialog(false)}
                  className="rounded-xl border-2 border-[#0b0e17] bg-[#334155] px-3.5 py-2 text-sm font-bold text-white"
                >
                  Zrušit
                </button>
              </form>
            )}

            {/* Metadata sady */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pack-title"
                  className="mb-1 block text-xs font-bold uppercase text-slate-300"
                >
                  Název sady
                </label>
                <input
                  id="pack-title"
                  type="text"
                  maxLength={80}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value.slice(0, 80) })}
                  className="w-full rounded-xl border-2 border-[#0b0e17] bg-[#0f172a] px-3.5 py-2.5 text-sm font-bold text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="pack-subject"
                  className="mb-1 block text-xs font-bold uppercase text-slate-300"
                >
                  Předmět
                </label>
                <input
                  id="pack-subject"
                  type="text"
                  value={draft.subject}
                  onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                  className="w-full rounded-xl border-2 border-[#0b0e17] bg-[#0f172a] px-3.5 py-2.5 text-sm font-bold text-white"
                />
              </div>
            </div>

            {/* Seznam otázek v sadě */}
            <div className="space-y-4">
              {draft.questions.map((q, qIndex) => (
                <article
                  key={q.id}
                  className="rounded-2xl border-2 border-[#0b0e17] bg-[#0f172a] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-amber-300">
                      Otázka č. {qIndex + 1}
                    </span>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Typ otázky č. ${qIndex + 1}`}
                        value={q.type}
                        onChange={(e) =>
                          changeQuestionType(qIndex, e.target.value as QuestionType)
                        }
                        className="rounded-lg border-2 border-[#0b0e17] bg-[#1e293b] px-2.5 py-1 text-xs font-bold text-white"
                      >
                        <option value="mcq">Výběr A/B/C/D</option>
                        <option value="truefalse">Pravda / Mýtus</option>
                        <option value="slider">Číselný odhad (posuvník)</option>
                      </select>

                      <button
                        type="button"
                        aria-label={`Smazat otázku č. ${qIndex + 1}`}
                        onClick={() => handleDeleteQuestion(qIndex)}
                        className="rounded-lg border-2 border-[#0b0e17] bg-rose-600 p-1.5 text-white hover:bg-rose-500"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Text otázky */}
                  <input
                    type="text"
                    aria-label={`Text otázky č. ${qIndex + 1}`}
                    value={q.prompt}
                    onChange={(e) => updateQuestion(qIndex, { prompt: e.target.value })}
                    placeholder="Znění otázky…"
                    className="mb-3 w-full rounded-xl border-2 border-[#0b0e17] bg-[#1e293b] px-3 py-2 text-sm font-bold text-white"
                  />

                  {/* Specifická pole podle typu otázky */}
                  {q.type === 'mcq' && q.options && (
                    <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            aria-label={`Správná možnost ${['A', 'B', 'C', 'D'][oIdx]}`}
                            checked={q.correctIndex === oIdx}
                            onChange={() => updateQuestion(qIndex, { correctIndex: oIdx })}
                            className="h-4 w-4 accent-emerald-400"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const nextOpts = [...q.options!] as [string, string, string, string];
                              nextOpts[oIdx] = e.target.value;
                              updateQuestion(qIndex, { options: nextOpts });
                            }}
                            className="w-full rounded-lg border-2 border-[#0b0e17] bg-[#1e293b] px-2.5 py-1.5 text-xs font-semibold text-white"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {q.type === 'truefalse' && (
                    <div className="mb-3 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => updateQuestion(qIndex, { correctBool: true })}
                        className={`rounded-xl border-2 border-[#0b0e17] px-4 py-1.5 text-xs font-extrabold ${
                          q.correctBool
                            ? 'bg-emerald-500 text-[#0b0e17]'
                            : 'bg-[#1e293b] text-slate-300'
                        }`}
                      >
                        Správně: PRAVDA
                      </button>
                      <button
                        type="button"
                        onClick={() => updateQuestion(qIndex, { correctBool: false })}
                        className={`rounded-xl border-2 border-[#0b0e17] px-4 py-1.5 text-xs font-extrabold ${
                          !q.correctBool
                            ? 'bg-rose-500 text-white'
                            : 'bg-[#1e293b] text-slate-300'
                        }`}
                      >
                        Správně: MÝTUS
                      </button>
                    </div>
                  )}

                  {q.type === 'slider' && (
                    <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                      <label className="text-[11px] font-bold text-slate-400">
                        Min
                        <input
                          type="number"
                          value={q.min ?? 0}
                          onChange={(e) => updateQuestion(qIndex, { min: Number(e.target.value) })}
                          className="font-mono-num mt-0.5 w-full rounded-lg border-2 border-[#0b0e17] bg-[#1e293b] px-2 py-1 text-xs text-white"
                        />
                      </label>
                      <label className="text-[11px] font-bold text-slate-400">
                        Max
                        <input
                          type="number"
                          value={q.max ?? 100}
                          onChange={(e) => updateQuestion(qIndex, { max: Number(e.target.value) })}
                          className="font-mono-num mt-0.5 w-full rounded-lg border-2 border-[#0b0e17] bg-[#1e293b] px-2 py-1 text-xs text-white"
                        />
                      </label>
                      <label className="text-[11px] font-bold text-emerald-300">
                        Správné číslo
                        <input
                          type="number"
                          value={q.correctNumber ?? 50}
                          onChange={(e) =>
                            updateQuestion(qIndex, { correctNumber: Number(e.target.value) })
                          }
                          className="font-mono-num mt-0.5 w-full rounded-lg border-2 border-[#0b0e17] bg-[#1e293b] px-2 py-1 text-xs text-white"
                        />
                      </label>
                      <label className="text-[11px] font-bold text-slate-400">
                        Tolerance (±)
                        <input
                          type="number"
                          min={0}
                          value={q.tolerance ?? 5}
                          onChange={(e) =>
                            updateQuestion(qIndex, { tolerance: Math.max(0, Number(e.target.value)) })
                          }
                          className="font-mono-num mt-0.5 w-full rounded-lg border-2 border-[#0b0e17] bg-[#1e293b] px-2 py-1 text-xs text-white"
                        />
                      </label>
                      <label className="text-[11px] font-bold text-slate-400">
                        Jednotka
                        <input
                          type="text"
                          value={q.unit ?? ''}
                          onChange={(e) => updateQuestion(qIndex, { unit: e.target.value })}
                          placeholder="např. °C"
                          className="mt-0.5 w-full rounded-lg border-2 border-[#0b0e17] bg-[#1e293b] px-2 py-1 text-xs text-white"
                        />
                      </label>
                    </div>
                  )}

                  {/* České vysvětlení */}
                  <input
                    type="text"
                    aria-label={`Vysvětlení k otázce č. ${qIndex + 1}`}
                    value={q.explanation}
                    onChange={(e) => updateQuestion(qIndex, { explanation: e.target.value })}
                    placeholder="Stručné české vysvětlení zobrazené po kole…"
                    className="w-full rounded-xl border-2 border-[#0b0e17] bg-[#161c36] px-3 py-1.5 text-xs text-slate-200"
                  />
                </article>
              ))}
            </div>

            {/* Přidání nové otázky podle typu */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="text-xs font-bold text-slate-300">Přidat otázku:</span>
              <button
                type="button"
                onClick={() => handleAddQuestion('mcq')}
                className="comic-btn inline-flex items-center gap-1 rounded-xl bg-[#2563eb] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus size={14} /> A/B/C/D
              </button>
              <button
                type="button"
                onClick={() => handleAddQuestion('truefalse')}
                className="comic-btn inline-flex items-center gap-1 rounded-xl bg-[#16a34a] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus size={14} /> Pravda / Mýtus
              </button>
              <button
                type="button"
                onClick={() => handleAddQuestion('slider')}
                className="comic-btn inline-flex items-center gap-1 rounded-xl bg-[#d97706] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus size={14} /> Posuvník
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
