import { useEffect, useRef, useState } from 'react';
import { getBossById } from '../data/bosses';
import { soundEngine } from '../services/soundEngine';
import {
  createArenaScene,
  type ArenaController,
  type FloatingDamageEvent,
} from '../three/arenaScene';
import type { BossId, BossVisualCommand } from '../types/game';

interface TeacherArenaCanvasProps {
  bossId: BossId;
  defeated: boolean;
  visualCommand: BossVisualCommand | null;
}

/**
 * Izolovaný WebGL kontejner pro 3D Cartoon arénu (pouze na obrazovce učitele).
 * Scéna se inicializuje jednou a aktualizuje přes refy, aby HUD změny nikdy nerestartovaly 3D plátno.
 */
export function TeacherArenaCanvas({
  bossId,
  defeated,
  visualCommand,
}: TeacherArenaCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ArenaController | null>(null);
  const lastCmdIdRef = useRef<number>(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const [floatingEvents, setFloatingEvents] = useState<FloatingDamageEvent[]>([]);

  // Připojení 3D scény jednou při mountu
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = createArenaScene({
      container,
      initialBossId: bossId,
      onBossHitAudio: (heavy) => {
        soundEngine.playBossHit(heavy);
      },
      onFloatingDamage: (ev) => {
        setFloatingEvents((prev) => [...prev.slice(-10), ev]);
        window.setTimeout(() => {
          setFloatingEvents((prev) => prev.filter((item) => item.id !== ev.id));
        }, 1500);
      },
      onWebGLFailed: () => {
        setWebglFailed(true);
      },
    });

    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Přepínání 3D modelu Bosse bez restartu rendereru
  useEffect(() => {
    controllerRef.current?.setBoss(bossId);
  }, [bossId]);

  // Stav porážky Bosse
  useEffect(() => {
    controllerRef.current?.setDefeated(defeated);
  }, [defeated]);

  // Spouštění bojových vizuálních příkazů (střely, superútok, protiútok, konfety)
  useEffect(() => {
    if (!visualCommand || visualCommand.id === lastCmdIdRef.current) return;
    lastCmdIdRef.current = visualCommand.id;
    controllerRef.current?.triggerCommand(visualCommand);
  }, [visualCommand]);

  const bossMeta = getBossById(bossId);

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden bg-[#131730]"
      data-testid="teacher-3d-arena"
    >
      {/* Dedikovaný prázdný uzel pro Three.js WebGL canvas */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Záložní komiksová ilustrace, pokud zařízení nepodporuje WebGL */}
      {webglFailed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#181c3a] p-8 text-center">
          <div
            className="comic-panel flex h-44 w-44 items-center justify-center rounded-3xl"
            style={{ backgroundColor: bossMeta.primaryColor }}
          >
            <span className="font-display text-5xl font-bold text-white comic-text-stroke">
              BOSS
            </span>
          </div>
          <p className="mt-4 font-display text-2xl font-bold text-white">{bossMeta.name}</p>
          <p className="mt-1 text-sm text-slate-300">
            WebGL není v tomto prohlížeči dostupné — hra pokračuje v odlehčeném režimu.
          </p>
        </div>
      )}

      {/* Vyskakující komiksová čísla poškození a jména střelců */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {floatingEvents.map((ev) => (
          <div
            key={ev.id}
            className="animate-float-pop absolute flex flex-col items-center"
            style={{
              left: `${ev.xPercent}%`,
              top: `${ev.yPercent}%`,
            }}
          >
            <span
              className={`font-display font-bold leading-none comic-text-stroke ${
                ev.isSuper ? 'text-4xl text-amber-300' : 'text-3xl text-white'
              }`}
              style={{ color: ev.isSuper ? '#fde047' : ev.color }}
            >
              {ev.text}
            </span>
            {ev.subtext && (
              <span className="mt-0.5 rounded-md border-2 border-[#0b0e17] bg-[#0f172a] px-2 py-0.5 text-xs font-bold text-white shadow">
                {ev.subtext}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
