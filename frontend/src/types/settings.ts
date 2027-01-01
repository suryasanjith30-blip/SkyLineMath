import { Difficulty, GameType } from './multiplayer';

export type ThemeMode = 'light' | 'dark';

export interface GameSettings {
  theme: ThemeMode;
  defaultGameType: GameType;
  defaultGridSize: number;
  defaultDifficulty: Difficulty;
  player1Name: string;
  player2Name: string;
  highlightPeers: boolean;
  showKeyboardHints: boolean;
  soundEnabled: boolean;
  show3DMap: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  theme: 'light',
  defaultGameType: 'COMBINED',
  defaultGridSize: 4,
  defaultDifficulty: 'MEDIUM',
  player1Name: 'Player 1',
  player2Name: 'Player 2',
  highlightPeers: true,
  showKeyboardHints: true,
  soundEnabled: true,
  show3DMap: true,
};
