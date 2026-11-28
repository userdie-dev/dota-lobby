export function loadSteamProfile(client, onProfile) {
  const steamId = client.steamID.getSteamID64();
  const accountId = client.steamID.accountid;
  const profile = {accountId, steamId, name: client.accountInfo?.name ?? null, avatarUrl: null};
  onProfile({...profile});
  try {
    client.getPersonas([steamId], (error, personas) => {
      if (error || !personas?.[steamId]) return;
      const persona = personas[steamId];
      profile.name = persona.player_name || profile.name;
      profile.avatarUrl = persona.avatar_url_medium || persona.avatar_url_icon || null;
      onProfile({...profile});
    });
  } catch {
    // Profile details are optional and must not interrupt a logged-in session.
  }
}
