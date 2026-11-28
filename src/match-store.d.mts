import type {Match, MatchDetails} from './types';
export interface StoredMatch {accountId: string; match_id: string; match: Match; verified?: boolean; details?: MatchDetails}
export interface MatchStore {
  read(accountId: string | number): Promise<StoredMatch[]>;
  clear(accountId: string | number): Promise<void>;
  merge(accountId: string | number, matches: Match[], statuses?: Record<string, boolean>): Promise<void>;
  saveDetails(accountId: string | number, matchId: string, details: MatchDetails): Promise<void>;
  close(): void;
}
export function openMatchStore(name?: string): Promise<MatchStore>;
