import { describe, expect, it } from 'vitest';
import { gameroomAsked, gameroomGame } from './gameroom';
import { selectBackend } from './select';
import { readFirebaseConfig } from './firebase-config';

describe('a launch by a Gameroom', () => {
  it('is read from the address: the table code, who makes the game, and the member\'s name', () => {
    expect(gameroomAsked('?launch=create&table=0A10B203&name=Alex')).toEqual({ table: '0A10B203', launch: 'create', name: 'Alex' });
    expect(gameroomAsked('?table=0a10b203&launch=join')).toEqual({ table: '0A10B203', launch: 'join', name: null });
  });

  it('is none without a table code and one of the two launches', () => {
    expect(gameroomAsked('?launch=create')).toBeNull();
    expect(gameroomAsked('?table=0A10B203')).toBeNull();
    expect(gameroomAsked('?table=0A10B203&launch=watch')).toBeNull();
    expect(gameroomAsked('?table=a b&launch=join')).toBeNull();
    expect(gameroomAsked('?table=ABC&launch=join')).toBeNull();
    expect(gameroomAsked('?lobby=new')).toBeNull();
  });

  it('is one game for one table code', () => {
    expect(gameroomGame('0A10B203')).toBe('GR-0A10B203');
  });

  it('is kept in Firestore when there is a project to keep it in, and is this browser\'s own table when there is none', () => {
    expect(selectBackend('?launch=join&table=0A10B203&name=Robin', true)).toBe('firebase');
    expect(selectBackend('?launch=join&table=0A10B203&name=Robin', false)).toBe('local');
    expect(selectBackend('?launch=join', true)).toBe('local');
  });

  it('leaves a Lobby room asked for by its code to Lobby', () => {
    expect(selectBackend('?lobby=ABC123&launch=join&table=0A10B203', true)).toBe('lobby');
  });
});

describe('the Firebase project', () => {
  it('is the one a build was given, when it was given the three values that name one', () => {
    expect(readFirebaseConfig({ VITE_FIREBASE_API_KEY: 'k', VITE_FIREBASE_PROJECT_ID: 'p', VITE_FIREBASE_APP_ID: 'a', VITE_FIREBASE_AUTH_DOMAIN: 'p.firebaseapp.com' })).toEqual({ apiKey: 'k', projectId: 'p', appId: 'a', authDomain: 'p.firebaseapp.com', storageBucket: undefined, messagingSenderId: undefined });
  });

  it('is otherwise the deployed one, whatever part of another was given', () => {
    const deployed = readFirebaseConfig({});
    expect(deployed?.projectId).toBe('team-zombie-defence');
    expect(selectBackend('?launch=join&table=0A10B203&name=Robin')).toBe('firebase');
    expect(readFirebaseConfig({ VITE_FIREBASE_API_KEY: 'k' })).toEqual(deployed);
    expect(readFirebaseConfig({ VITE_FIREBASE_API_KEY: 'k', VITE_FIREBASE_PROJECT_ID: '', VITE_FIREBASE_APP_ID: 'a' })).toEqual(deployed);
  });
});
