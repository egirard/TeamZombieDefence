import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { readFile } from 'node:fs/promises';

let environment: RulesTestEnvironment;
const event = (uid: string, more: Record<string, unknown> = {}) => ({ type: 'seat/taken', payload: { seat: 'top-1' }, actorUid: 'table-1', uid, clientSeq: 1, createdAt: serverTimestamp(), schemaVersion: 1, reducerVersion: 1, ...more });

describe('the record of a game a Gameroom launched', () => {
  beforeAll(async () => {
    environment = await initializeTestEnvironment({ projectId: 'teamzd-e2e', firestore: { rules: await readFile('firestore.rules', 'utf8') } });
  });
  beforeEach(async () => {
    await environment.clearFirestore();
  });
  afterAll(async () => {
    await environment.cleanup();
  });

  it('takes an event from anybody signed in, under their own uid and with the server\'s time, and lets anybody signed in read it', async () => {
    const alex = environment.authenticatedContext('alex').firestore();
    const robin = environment.authenticatedContext('robin').firestore();
    await assertSucceeds(setDoc(doc(alex, 'games/GR-0A10B203/events/table-1-00000001'), event('alex')));
    await assertSucceeds(getDoc(doc(robin, 'games/GR-0A10B203/events/table-1-00000001')));
    await assertSucceeds(getDocs(collection(robin, 'games/GR-0A10B203/events')));
  });

  it('refuses whoever is not signed in', async () => {
    const nobody = environment.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(nobody, 'games/GR-0A10B203/events')));
    await assertFails(setDoc(doc(nobody, 'games/GR-0A10B203/events/table-1-00000001'), event('alex')));
  });

  it('refuses an event under somebody else\'s uid, with a time of its own, or with anything more in it', async () => {
    const alex = environment.authenticatedContext('alex').firestore();
    const at = doc(alex, 'games/GR-0A10B203/events/table-1-00000001');
    await assertFails(setDoc(at, event('robin')));
    await assertFails(setDoc(at, event('alex', { createdAt: new Date(0) })));
    await assertFails(setDoc(at, event('alex', { extra: true })));
    await assertFails(setDoc(at, event('alex', { type: 7 })));
    await assertFails(setDoc(at, event('alex', { payload: 'x' })));
  });

  it('never changes or removes an event', async () => {
    const alex = environment.authenticatedContext('alex').firestore();
    const at = doc(alex, 'games/GR-0A10B203/events/table-1-00000001');
    await assertSucceeds(setDoc(at, event('alex')));
    await assertFails(setDoc(at, event('alex', { type: 'game/started' })));
    await assertFails(updateDoc(at, { type: 'game/started' }));
    await assertFails(deleteDoc(at));
  });

  it('keeps nothing but the games of a Gameroom\'s tables', async () => {
    const alex = environment.authenticatedContext('alex').firestore();
    await assertFails(setDoc(doc(alex, 'games/ABCDE/events/table-1-00000001'), event('alex')));
    await assertFails(getDocs(collection(alex, 'games/ABCDE/events')));
    await assertFails(setDoc(doc(alex, 'notes/one'), { a: 1 }));
    await assertFails(setDoc(doc(alex, 'games/GR-0A10B203'), { a: 1 }));
  });
});
