import { BookOpen, Monitor, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { useEffect } from 'react';
import { soundEngine } from '../services/soundEngine';

interface RoleSelectorProps {
  muted: boolean;
  onToggleMute: () => void;
  onSelectTeacher: () => void;
  onSelectStudent: () => void;
  onOpenEditor: () => void;
}

/**
 * Úvodní výběr role: dvě výrazné komiksové karty pro učitele (tabule/projektor)
 * a žáka (mobil/PC), plus vstup do Editoru a školní knihovny sad.
 */
export function RoleSelector({
  muted,
  onToggleMute,
  onSelectTeacher,
  onSelectStudent,
  onOpenEditor,
}: RoleSelectorProps) {
  // Klávesy Enter/Space na úvodní obrazovce spustí učitelskou arénu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        soundEngine.playClick();
        onSelectTeacher();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelectTeacher]);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-between overflow-hidden bg-[#12172b] px-4 py-6 sm:px-8 sm:py-10">
      {/* Komiksové pozadí arény (čisté SVG/CSS, nulová WebGL zátěž pro školní mobily) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, #312e81 0%, transparent 45%), radial-gradient(circle at 80% 18%, #0e7490 0%, transparent 42%), radial-gradient(circle at 50% 90%, #581c87 0%, transparent 48%)',
        }}
      />

      {/* Horní ovládání zvuku a editoru */}
      <div className="relative z-10 flex w-full max-w-5xl items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenEditor();
          }}
          className="comic-btn inline-flex items-center gap-2 rounded-xl bg-[#1e293b] px-4 py-2.5 text-sm font-bold text-slate-100 hover:bg-[#27354c] whitespace-nowrap"
        >
          <BookOpen size={18} className="text-amber-400" />
          Editor a knihovna sad
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Zapnout zvuk' : 'Ztlumit zvuk'}
          className="comic-btn inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#1e293b] text-slate-100 hover:bg-[#27354c]"
        >
          {muted ? <VolumeX size={20} className="text-rose-400" /> : <Volume2 size={20} className="text-cyan-400" />}
        </button>
      </div>

      {/* Hlavní středový obsah — komiksový emblém + 2 role karty */}
      <div className="relative z-10 my-auto flex w-full max-w-5xl flex-col items-center py-6">
        {/* Vlastní SVG komiksový emblém hry */}
        <div className="mb-4 flex flex-col items-center text-center">
          <svg
            viewBox="0 0 120 84"
            className="mb-3 h-20 w-28 drop-shadow-[0_6px_0_#0b0e17]"
            aria-hidden="true"
          >
            {/* Koruna/hlava komiksového Bosse */}
            <path
              d="M16 36 L30 12 L48 28 L60 8 L72 28 L90 12 L104 36 L94 74 H26 Z"
              fill="#f59e0b"
              stroke="#0b0e17"
              strokeWidth="5"
              strokeLinejoin="round"
            />
            {/* Štít obličeje */}
            <rect
              x="32"
              y="34"
              width="56"
              height="30"
              rx="10"
              fill="#1e1b4b"
              stroke="#0b0e17"
              strokeWidth="4"
            />
            {/* Svítící oči */}
            <rect x="42" y="42" width="14" height="12" rx="4" fill="#22d3ee" />
            <rect x="64" y="42" width="14" height="12" rx="4" fill="#22d3ee" />
            {/* Zářící klenot */}
            <polygon
              points="60,15 66,24 60,31 54,24"
              fill="#ec4899"
              stroke="#0b0e17"
              strokeWidth="2.5"
            />
          </svg>

          <h1 className="font-display text-4xl font-bold tracking-tight text-white comic-text-stroke sm:text-6xl">
            Třídní Boss Fight
          </h1>
          <p className="mt-3 max-w-xl text-base font-medium text-slate-300 sm:text-lg">
            Kooperativní 3D kvízová bitva pro celou třídu. Spojte síly, odpovídejte správně a porazte 3D Bosse na tabuli!
          </p>
        </div>

        {/* Dvě výrazné karty pro výběr role */}
        <div className="mt-6 grid w-full grid-cols-1 gap-6 md:grid-cols-2">
          {/* Karta Učitel */}
          <button
            type="button"
            data-start="true"
            onClick={() => {
              soundEngine.playClick();
              onSelectTeacher();
            }}
            className="comic-btn group flex flex-col items-start rounded-3xl bg-[#312e81] p-7 text-left hover:bg-[#3730a3] focus-visible:outline-4 focus-visible:outline-amber-400"
          >
            <div className="flex w-full items-center justify-between">
              <div className="comic-panel-sm flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400 text-[#0b0e17]">
                <Monitor size={34} strokeWidth={2.5} />
              </div>
              <span className="font-display text-sm font-bold text-amber-300">
                Plná 3D Cartoon aréna
              </span>
            </div>

            <h2 className="mt-5 font-display text-2xl font-bold text-white sm:text-3xl">
              Jsem učitel (Tabule / Projektor)
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-indigo-100 sm:text-base">
              Založíte místnost s QR kódem, vyberete 3D Bosse a kvízovou sadu. Okamžitě lze vyzkoušet i v režimu „Demo s boty“.
            </p>

            <div className="mt-6 inline-flex items-center gap-2 rounded-xl border-2 border-[#0b0e17] bg-amber-400 px-5 py-2.5 font-display text-base font-bold text-[#0b0e17] shadow-[0_3px_0_#0b0e17] transition-transform group-hover:translate-x-1">
              Otevřít tabuli učitele
            </div>
          </button>

          {/* Karta Žák */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onSelectStudent();
            }}
            className="comic-btn group flex flex-col items-start rounded-3xl bg-[#0f4c5c] p-7 text-left hover:bg-[#135d70] focus-visible:outline-4 focus-visible:outline-cyan-300"
          >
            <div className="flex w-full items-center justify-between">
              <div className="comic-panel-sm flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-400 text-[#0b0e17]">
                <Smartphone size={34} strokeWidth={2.5} />
              </div>
              <span className="font-display text-sm font-bold text-cyan-200">
                Rychlé 2D ovládání
              </span>
            </div>

            <h2 className="mt-5 font-display text-2xl font-bold text-white sm:text-3xl">
              Jsem žák (Mobil / PC)
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-cyan-50 sm:text-base">
              Připojíte se naskenováním QR kódu nebo zadáním 4místného kódu z tabule. Velká a rychlá tlačítka pro každý telefon.
            </p>

            <div className="mt-6 inline-flex items-center gap-2 rounded-xl border-2 border-[#0b0e17] bg-cyan-400 px-5 py-2.5 font-display text-base font-bold text-[#0b0e17] shadow-[0_3px_0_#0b0e17] transition-transform group-hover:translate-x-1">
              Připojit se do boje
            </div>
          </button>
        </div>
      </div>

      {/* Spodní diskrétní nápověda */}
      <footer className="relative z-10 text-center text-xs font-medium text-slate-400">
        3 detailní 3D Bossové · 3 vestavěné kvízové sady · Připojení přes QR kód nebo Demo s 8 boty
      </footer>
    </main>
  );
}
