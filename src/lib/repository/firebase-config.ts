// Which Firebase project keeps the games a Gameroom launches. These values are public: they name the project and are sent to every
// browser. What may be read and written is decided by firestore.rules, not by keeping them secret.
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

/** The project of the deployed game. `null` until there is one: a Gameroom launch then opens an ordinary table of this browser's own. */
export const PROJECT: FirebaseWebConfig | null = null;

/** The configuration a build was given (`VITE_FIREBASE_*`, as the scenarios' build is), or else the deployed project's. */
export function readFirebaseConfig(env: Record<string, unknown>): FirebaseWebConfig | null {
  const given = (key: string) => (typeof env[key] === 'string' && env[key] ? (env[key] as string) : undefined);
  const apiKey = given('VITE_FIREBASE_API_KEY');
  const projectId = given('VITE_FIREBASE_PROJECT_ID');
  const appId = given('VITE_FIREBASE_APP_ID');
  if (!apiKey || !projectId || !appId) return PROJECT;
  return { apiKey, projectId, appId, authDomain: given('VITE_FIREBASE_AUTH_DOMAIN'), storageBucket: given('VITE_FIREBASE_STORAGE_BUCKET'), messagingSenderId: given('VITE_FIREBASE_MESSAGING_SENDER_ID') };
}
