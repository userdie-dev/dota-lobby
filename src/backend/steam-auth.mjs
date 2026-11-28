import steamSession from 'steam-session';
import QRCode from 'qrcode';

export async function clientToken(showQR, createSession = () => new steamSession.LoginSession(
  steamSession.EAuthTokenPlatformType.SteamClient, {machineFriendlyName: 'Dota Lobby History'})) {
  const session = createSession();
  let timer;
  try {
    const result = new Promise((resolve, reject) => {
      session.once('authenticated', () => session.refreshToken ?
        resolve(session.refreshToken) : reject(new Error('Missing refresh token')));
      session.once('error', reject);
      session.once('timeout', () => reject(new Error('Expired')));
      timer = setTimeout(() => reject(new Error('Expired')), 180000);
    });
    const start = async () => {
      const {qrChallengeUrl} = await session.startWithQR();
      showQR(await QRCode.toDataURL(qrChallengeUrl, {width: 252}));
      return result;
    };
    return await Promise.race([result, start()]);
  } finally {
    clearTimeout(timer);
    session.cancelLoginAttempt();
  }
}
