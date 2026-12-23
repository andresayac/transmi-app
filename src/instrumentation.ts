// Runs once when the server starts: resume the trips and buses it was watching (see lib/server/watchStore)
export async function register() {
    if (process.env.NEXT_RUNTIME !== 'nodejs') return;
    const [{ startTripAlerts }, { startBusAlerts }] = await Promise.all([
        import('./lib/server/tripAlerts/store'),
        import('./lib/server/busAlerts/store'),
    ]);
    startTripAlerts();
    startBusAlerts();
}
