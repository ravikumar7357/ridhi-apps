// Firebase stubs for the real-page check: one admin test account, Firestore in memory (config/api → this server's /exec).
const USER = { email: 'tester@example.com', emailVerified: true, uid: 't1', getIdToken: async () => 'tok' };
const STORE = new Map([
  ['perms/tester@example.com', { admin: true }],
  ['config/api', { url: location.origin + '/exec', key: 'k', writeKey: '' }],
]);
window.__FB = { STORE, writes: [] };
const snapOf = (path, v) => ({ id: String(path).split('/').pop(), ref: { path }, exists: () => v !== undefined, data: () => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))), get: k => (v || {})[k] });
const qsnap = () => ({ docs: [], empty: true, size: 0, forEach() {}, docChanges: () => [] });
export const initializeApp = cfg => ({ cfg });
export const getAuth = () => ({ currentUser: USER });
export const signInWithEmailAndPassword = async () => ({ user: USER });
export const signOut = async () => {};
export const sendEmailVerification = async () => {};
export const onAuthStateChanged = (auth, cb) => { setTimeout(() => cb(USER), 30); return () => {}; };
export const getFirestore = () => ({});
export const doc = (db, ...parts) => ({ path: parts.join('/'), id: parts[parts.length - 1] });
export const collection = (db, ...parts) => ({ path: parts.join('/') });
export const getDoc = async ref => snapOf(ref.path, STORE.get(ref.path));
export const setDoc = async (ref, v, o) => { window.__FB.writes.push(ref.path); STORE.set(ref.path, o && o.merge ? Object.assign({}, STORE.get(ref.path), v) : v); };
export const deleteDoc = async ref => { STORE.delete(ref.path); };
export const addDoc = async (col, v) => { const p = col.path + '/x' + Math.random().toString(36).slice(2, 8); STORE.set(p, v); window.__FB.writes.push(p); return { id: p.split('/').pop(), path: p }; };
export const query = (c, ...a) => c;
export const orderBy = () => ({});
export const limit = () => ({});
export const where = () => ({});
export const getDocs = async () => qsnap();
export const getDocsFromServer = async () => qsnap();
export const serverTimestamp = () => new Date();
export const onSnapshot = (ref, cb) => { setTimeout(() => { try { cb(ref && ref.id !== undefined && !/\/$/.test(ref.path) && String(ref.path).split('/').length % 2 === 0 ? snapOf(ref.path, STORE.get(ref.path)) : qsnap()); } catch (e) { /* the page's own */ } }, 10); return () => {}; };
export const runTransaction = async (db, fn) => fn({ get: getDoc, set: (r, v) => setDoc(r, v), update: (r, v) => setDoc(r, v, { merge: true }), delete: r => deleteDoc(r) });
