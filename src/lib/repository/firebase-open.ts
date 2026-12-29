// Opens a game kept in Firestore: loads the Firebase SDK (never for a game of this browser's own), signs this browser in anonymously,
// and hands back the repository of the game. Anonymous sign-in needs no page of its own, so it works inside a Gameroom's frame.
import type { GameRepository } from './game-repository';
import { readFirebaseConfig } from './firebase-config';
import { createFirebaseRepository } from './firebase-repository';
import { tableUid } from './lobby-repository';

export async function openFirebase(gameId: string): Promise<{ repository: GameRepository; actorUid: string }> {
  const config = readFirebaseConfig(import.meta.env);
  if (!config) throw new Error('no Firebase project is configured');
  const [{ initializeApp, getApps }, { connectAuthEmulator, getAuth, signInAnonymously }, firestore] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const fresh = getApps().length === 0;
  const app = fresh ? initializeApp(config) : getApps()[0];
  const auth = getAuth(app);
  const db = firestore.getFirestore(app);
  if (fresh && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
    connectAuthEmulator(auth, `http://127.0.0.1:${import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_PORT ?? '9254'}`, { disableWarnings: true });
    firestore.connectFirestoreEmulator(db, '127.0.0.1', Number(import.meta.env.VITE_FIRESTORE_EMULATOR_PORT ?? '8254'));
  }
  const { user } = await signInAnonymously(auth);
  // This screen's name in the record is one for each tab, as for tables that share a battle: two tabs of one browser are two screens.
  const actorUid = tableUid();
  const repository = await createFirebaseRepository(firestore, firestore.collection(db, 'games', gameId, 'events'), user.uid, actorUid);
  return { repository, actorUid };
}
