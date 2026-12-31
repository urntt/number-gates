export type WeaponId = 'rifle' | 'spread' | 'mg' | 'pierce' | 'blast';

export type GateOp = 'add' | 'mul' | 'sub' | 'div' | 'atk' | 'rate' | 'weapon';

export type TierId = 'basic' | 'heavy' | 'mech' | 'giant';

export interface ShootableSpec {
  stages: number[];
  hitsPerStage: number;
}

export interface GateDef {
  op: GateOp;
  value: number;
  weapon?: WeaponId;
  golden?: boolean;
  shootable?: ShootableSpec;
}

export interface ArmyStats {
  count: number;
  damage: number;
  fireRate: number;
  weapon: WeaponId;
}

export interface TierBreakdown {
  giant: number;
  mech: number;
  heavy: number;
  basic: number;
  power: number;
}

export interface VisualUnit {
  tier: TierId;
  power: number;
}

export type Reward =
  | { type: 'soldiers'; value: number }
  | { type: 'weapon'; weapon: WeaponId }
  | { type: 'atk'; value: number }
  | { type: 'rate'; value: number }
  | { type: 'coins'; value: number }
  | { type: 'character'; id: string };

export interface GateSpawn {
  x: number;
  width: number;
  gate: GateDef;
}

export interface ForkLane {
  x: number;
  width: number;
  events: WorldEvent[];
}

export type WorldEvent =
  | { kind: 'gateRow'; z: number; gates: GateSpawn[] }
  | { kind: 'crowd'; z: number; x: number; count: number }
  | { kind: 'ranged'; z: number; x: number; count: number; damage: number }
  | { kind: 'crate'; z: number; x: number; hp: number; reward: Reward }
  | { kind: 'obstacle'; z: number; x: number; width: number; damage: number }
  | { kind: 'rescue'; z: number; x: number; characterId: string; hp: number }
  | { kind: 'boss'; z: number; hp: number; name: string }
  | { kind: 'fork'; z: number; length: number; lanes: ForkLane[] }
  | { kind: 'finish'; z: number };

export interface LevelDef {
  id: number;
  name: string;
  nameEn: string;
  startCount: number;
  events: WorldEvent[];
}

export interface EndlessSegment {
  index: number;
  zStart: number;
  length: number;
  difficulty: number;
  kind: string;
  events: WorldEvent[];
}

export type QualityId = 'low' | 'medium' | 'high';

export type LangId = 'zh' | 'en';

export interface GameSettings {
  sfx: boolean;
  music: boolean;
  vibration: boolean;
  quality: QualityId;
  lang: LangId;
  reducedMotion: boolean;
  colorblind: boolean;
}

export interface SaveData {
  coins: number;
  unlockedLevel: number;
  stars: Record<string, number>;
  upgrades: {
    startCount: number;
    damage: number;
    fireRate: number;
  };
  characters: string[];
  selectedCharacter: string;
  endlessBest: number;
  dailyBest: number;
  dailyDate: string;
  peakArmy: number;
  bestWeapon: WeaponId;
  achievements: string[];
  muted: boolean;
  settings: GameSettings;
  tutorialDone: boolean;
}
