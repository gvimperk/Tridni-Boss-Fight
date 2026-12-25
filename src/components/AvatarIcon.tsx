import {
  Cpu,
  Crown,
  Flame,
  Rocket,
  Shield,
  Star,
  Sword,
  Zap,
} from 'lucide-react';
import type { AvatarIconId } from '../types/game';

interface AvatarIconProps {
  icon: AvatarIconId;
  size?: number;
  className?: string;
}

/** Vykreslí zvolenou ikonku avatara žáka. */
export function AvatarIcon({ icon, size = 18, className = '' }: AvatarIconProps) {
  switch (icon) {
    case 'shield':
      return <Shield size={size} className={className} />;
    case 'zap':
      return <Zap size={size} className={className} />;
    case 'rocket':
      return <Rocket size={size} className={className} />;
    case 'flame':
      return <Flame size={size} className={className} />;
    case 'star':
      return <Star size={size} className={className} />;
    case 'cpu':
      return <Cpu size={size} className={className} />;
    case 'crown':
      return <Crown size={size} className={className} />;
    case 'sword':
      return <Sword size={size} className={className} />;
    default:
      return <Shield size={size} className={className} />;
  }
}
