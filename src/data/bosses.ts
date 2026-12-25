import type { AvatarIconId, BossDefinition } from '../types/game';

/** Definice tří detailních 3D kreslených Bossů pro výběr učitelem před startem bitvy. */
export const BOSS_DEFINITIONS: BossDefinition[] = [
  {
    id: 'malware-drak',
    name: 'Malware Drak',
    subtitle: 'Kybernetický vládce škodlivého kódu',
    description:
      'Fialovo-tyrkysový kyberdrak s rohy, mávajícími vícedílnými křídly, šupinatým ocasem a pulzujícím energetickým jádrem na hrudi.',
    primaryColor: '#8b5cf6',
    accentColor: '#06b6d4',
    badgeText: 'Létající kyberdrak',
  },
  {
    id: 'brute-force-titan',
    name: 'Brute-Force Titan',
    subtitle: 'Obrněný robotický lamač hesel',
    description:
      'Oranžovo-ocelový golem s masivními rameny, LED hledím měnícím výraz očí, rotujícím reaktorem na hrudi a vznášejícími se pěstmi.',
    primaryColor: '#f97316',
    accentColor: '#38bdf8',
    badgeText: 'Robotický golem',
  },
  {
    id: 'ransom-kraken',
    name: 'Ransom-Kraken',
    subtitle: 'Zmutovaný šifrovací megavirus',
    description:
      'Limetkovo-purpurový megavirus s pulzujícími ostny, rotujícími prstenci zámků, třemi komiksovými očima a vlnícími se 3D chapadly.',
    primaryColor: '#84cc16',
    accentColor: '#d946ef',
    badgeText: 'Šifrovací megavirus',
  },
];

export const AVATAR_COLORS: { hex: string; name: string }[] = [
  { hex: '#ef4444', name: 'Rubínová' },
  { hex: '#f97316', name: 'Oranžová' },
  { hex: '#eab308', name: 'Zlatá' },
  { hex: '#22c55e', name: 'Smaragdová' },
  { hex: '#06b6d4', name: 'Tyrkysová' },
  { hex: '#3b82f6', name: 'Kobaltová' },
  { hex: '#8b5cf6', name: 'Fialová' },
  { hex: '#ec4899', name: 'Purpurová' },
];

export const AVATAR_ICONS: { id: AvatarIconId; label: string }[] = [
  { id: 'shield', label: 'Štít' },
  { id: 'zap', label: 'Blesk' },
  { id: 'rocket', label: 'Raketa' },
  { id: 'flame', label: 'Plamen' },
  { id: 'star', label: 'Hvězda' },
  { id: 'cpu', label: 'Čip' },
  { id: 'crown', label: 'Koruna' },
  { id: 'sword', label: 'Meč' },
];

export const BOT_ROSTER: { name: string; color: string; icon: AvatarIconId; skill: number }[] = [
  { name: 'Eliška', color: '#ec4899', icon: 'star', skill: 0.9 },
  { name: 'Matyáš', color: '#3b82f6', icon: 'rocket', skill: 0.85 },
  { name: 'Tereza', color: '#22c55e', icon: 'shield', skill: 0.82 },
  { name: 'Jakub', color: '#f97316', icon: 'zap', skill: 0.78 },
  { name: 'Sofie', color: '#8b5cf6', icon: 'crown', skill: 0.88 },
  { name: 'Ondřej', color: '#06b6d4', icon: 'cpu', skill: 0.74 },
  { name: 'Adéla', color: '#eab308', icon: 'flame', skill: 0.72 },
  { name: 'Filip', color: '#ef4444', icon: 'sword', skill: 0.68 },
];

export const getBossById = (id: BossDefinition['id']): BossDefinition => {
  return BOSS_DEFINITIONS.find((b) => b.id === id) ?? BOSS_DEFINITIONS[0];
};
