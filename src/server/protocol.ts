import protobuf from 'protobufjs';

const {root} = protobuf.parse(`
syntax = "proto2";
message Request {
  optional uint32 account_id = 1;
  optional uint64 start_at_match_id = 2;
  optional uint32 matches_requested = 3;
  optional int32 hero_id = 4;
  optional uint32 request_id = 5;
  optional bool include_practice_matches = 7;
}
message MatchDetailsRequest { optional uint64 match_id = 1; }
message MatchDetailsResponse {
  message Details {
    message Player {
      optional uint32 account_id = 1;
      optional uint32 player_slot = 2;
      optional int32 hero_id = 3;
      optional uint32 kills = 14;
      optional uint32 deaths = 15;
      optional uint32 assists = 16;
      optional uint32 gold = 18;
      optional uint32 last_hits = 19;
      optional uint32 denies = 20;
      optional uint32 gold_per_min = 21;
      optional uint32 xp_per_min = 22;
      optional uint32 hero_damage = 24;
      optional uint32 tower_damage = 25;
      optional uint32 hero_healing = 26;
      optional uint32 level = 27;
      optional string player_name = 29;
    }
    optional bool good_guys_win = 2;
    optional uint32 duration = 3;
    optional fixed32 start_time = 4;
    repeated Player players = 5;
    optional uint64 match_id = 6;
  }
  optional uint32 result = 1;
  optional Details match = 2;
}
message Response {
  message Match {
    optional uint64 match_id = 1;
    optional uint32 start_time = 2;
    optional int32 hero_id = 3;
    optional bool winner = 4;
    optional uint32 lobby_type = 8;
    optional uint32 duration = 11;
  }
  repeated Match matches = 1;
  optional uint32 request_id = 2;
}`, {keepCase: true});
export const Request = root.lookupType('Request');
export const Response = root.lookupType('Response');
export const MatchDetailsRequest = root.lookupType('MatchDetailsRequest');
export const MatchDetailsResponse = root.lookupType('MatchDetailsResponse');
export interface Match {
  match_id: string;
  start_time?: number;
  hero_id?: number;
  winner?: boolean;
  lobby_type?: number;
  duration?: number;
}
export function decodeHistory(bytes: Uint8Array) {
  return Response.toObject(Response.decode(bytes), { longs: String, arrays: true }) as {
    matches: Match[]; request_id?: number;
  };
}

export function decodeMatchDetails(bytes: Uint8Array) {
  return MatchDetailsResponse.toObject(MatchDetailsResponse.decode(bytes), { longs: String, arrays: true }) as {
    result?: number; match?: { match_id?: string; good_guys_win?: boolean; duration?: number; start_time?: number; players: { account_id?: number; player_slot?: number; hero_id?: number; kills?: number; deaths?: number; assists?: number; gold?: number; last_hits?: number; denies?: number; gold_per_min?: number; xp_per_min?: number; hero_damage?: number; tower_damage?: number; hero_healing?: number; level?: number; player_name?: string }[] };
  };
}
