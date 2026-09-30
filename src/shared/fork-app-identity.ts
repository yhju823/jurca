// Why: this fork's packaged userData dir (package.json "name"); out-of-Electron fallbacks must
// resolve here, not to upstream Orca's `orca`, so Jurca never drives an installed Orca's state.
export const APP_USER_DATA_DIR_NAME = 'jurca'
