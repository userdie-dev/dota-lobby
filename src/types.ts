export interface Match {
  match_id: string; start_time?: number; hero_id?: number; duration?: number; winner?: boolean;
}
export interface Player { account_id?: number; player_slot?: number; hero_id?: number; player_name?: string; kills?: number; deaths?: number; assists?: number; last_hits?: number; denies?: number; gold?: number; gold_per_min?: number; xp_per_min?: number; hero_damage?: number; tower_damage?: number; hero_healing?: number; level?: number }
export interface MatchDetails { match_id: string; good_guys_win?: boolean; duration?: number; start_time?: number; players: Player[] }
export interface Summary { practice_matches: number; wins: number; losses: number; unknown: number; winrate_percent: number | null }
