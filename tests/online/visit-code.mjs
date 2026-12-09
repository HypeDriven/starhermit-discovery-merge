// Resolve the synthetic host's join code without storing or logging its token.
const origin = `http://127.0.0.1:${process.env.STARHERMIT_LOCAL_PLATFORM_PORT}`;
let token;
let observed = 'platform starting';
for (let attempt = 0; attempt < 350; attempt++) {
  try {
    if (!token) {
      const auth = await fetch(origin + '/local/v1/sign-in', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ player: 'alpha' }),
      });
      if (auth.ok) token = (await auth.json()).token;
      else observed = `sign-in returned ${auth.status}`;
    }
    if (token) {
      const result = await fetch(origin + '/api/v1/realtime/rooms/mine', { headers: { authorization: `Bearer ${token}` } });
      if (result.ok) {
        const room = await result.json();
        const metadata = room?.config?.metadata ?? room?.metadata;
        observed = `room status ${room?.status}, code present ${!!room?.joinCode}, visit metadata ${metadata?.discoveryVisit === true}`;
        if (metadata?.discoveryVisit === true && /^[A-Za-z0-9-]{3,24}$/.test(room.joinCode)) {
          process.stdout.write(room.joinCode);
          process.exit(0);
        }
      } else observed = `room lookup returned ${result.status}`;
    }
  } catch {
    // The hosted runtime may still be starting.
  }
  await new Promise((resolve) => setTimeout(resolve, 100));
}
throw new Error(`The private cabinet visit did not open in time: ${observed}.`);
