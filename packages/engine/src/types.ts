// Modèle de partie. Les identifiants de tuiles vont de « t-000 » à « t-107 ».
export type TileId = string;
export interface Tile { id: TileId; color: number; shape: number }
export interface Placement { tileId: TileId; x: number; y: number }
interface ActionBase { actorId: string; expectedTurn: number; actionId: string }
export type PlaceAction = ActionBase & { type: 'PLACE'; placements: Placement[] };
export type ExchangeAction = ActionBase & { type: 'EXCHANGE'; tileIds: TileId[] };
export type PassAction = ActionBase & { type: 'PASS' };
export type GameAction = PlaceAction | ExchangeAction | PassAction;
export type AiLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';
export const GAME_VERSION = 2;
export interface PlayerState { id: string; name: string; type: 'human' | 'ai'; aiLevel?: AiLevel; score: number; hand: TileId[] }
/**
 * Fin par blocage (E219) : « noMovePossible » arrête la partie dès qu'aucune tuile encore en jeu
 * (mains et réserve) ne peut plus être posée, la pioche ne pouvant plus rien débloquer ; « fullPassRound » attend un
 * tour complet de passes (règle des parties lancées avant cet arbitrage, gardée pour leur rejeu). Dans les deux cas,
 * un tour complet de passes termine aussi la partie.
 */
export type BlockedEndPolicy = 'noMovePossible' | 'fullPassRound';
export const BLOCKED_END_POLICIES: readonly BlockedEndPolicy[] = ['noMovePossible', 'fullPassRound'];
export interface RulesConfig { blockedEndPolicy: BlockedEndPolicy; coordinateLimit: number }
export type RngState = [number, number, number, number];
export interface GameState {
    version: typeof GAME_VERSION;
    seed: string;
    rngState: RngState;
    phase: 'opening' | 'playing' | 'finished';
    turnNumber: number;
    currentPlayerIndex: number;
    tilesById: Record<TileId, Tile>;
    /** Clé « x:y ». */
    board: Record<string, TileId>;
    players: PlayerState[];
    bag: TileId[];
    consecutivePasses: number;
    config: RulesConfig;
    endReason: null | 'out' | 'blocked';
}
export interface GameConfig { players: Array<Pick<PlayerState, 'id' | 'name' | 'type' | 'aiLevel'>>; rules?: Partial<RulesConfig> }
