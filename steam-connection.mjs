// SteamUser reconnects automatically after a non-fatal disconnect.
export function watchSteamConnection(client, {onDisconnect, onReconnect, onFatal}) {
  let connected = true;
  client.on('disconnected', () => {
    if (!connected) return;
    connected = false;
    onDisconnect();
  });
  client.on('loggedOn', () => {
    if (connected) return;
    connected = true;
    onReconnect();
  });
  client.on('error', error => {
    connected = false;
    onFatal(error);
  });
}
