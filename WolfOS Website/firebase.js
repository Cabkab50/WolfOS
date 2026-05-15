/* ============================================
   WolfOS — firebase.js
   Firebase init + accounts (Auth) + profiles +
   the WolfOS license / access-code system.

   ES module. Loaded everywhere via DYNAMIC import() so a
   network failure can never take a page down.

   NOTE: the Firebase web config below is meant to be public —
   it identifies the project, it is not a secret. Your data is
   protected by Firestore security rules (see the setup notes).
============================================ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js";
import {
  getAnalytics, isSupported, logEvent,
} from "https://www.gstatic.com/firebasejs/12.13.0/firebase-analytics.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile,
  GoogleAuthProvider, signInWithPopup,
} from "https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyB1Yn3yDc8B-oXnQxzw0ccv_7imAGoFrqg",
  authDomain: "wolfos-license.firebaseapp.com",
  projectId: "wolfos-license",
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

/* ---------- Analytics ---------- */
let analytics = null;
isSupported()
  .then((ok) => {
    if (ok) {
      try { analytics = getAnalytics(app); } catch (e) { /* ignore */ }
    }
  })
  .catch(() => { /* analytics unavailable (e.g. file://) — fine */ });

export function trackEvent(name, params = {}) {
  try {
    if (analytics) logEvent(analytics, name, params);
  } catch (e) { /* never let analytics break a page */ }
}

/* ============================================
   ACCOUNTS  (Firebase Authentication)
   Accounts created here are real Firebase accounts. WolfOS
   itself uses the same "wolfos-license" project, so the same
   email + password signs you in on the OS, with the same
   profile (stored in the "users" collection).
============================================ */

/** Create an account, set the display name, and create the profile doc. */
export async function signUp(email, password, displayName) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const user = cred.user;
  if (displayName) {
    await updateProfile(user, { displayName: displayName });
  }
  await setDoc(
    doc(db, "users", user.uid),
    {
      uid: user.uid,
      displayName: displayName || "",
      email: email,
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );
  return user;
}

/** Sign in to an existing account. */
export async function signIn(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

/**
 * Sign in (or sign up) with a Google account. Google handles both:
 * a first-time user gets an account, a returning user is signed in.
 * The profile doc is created on first use only.
 */
export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  const user = cred.user;

  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      displayName: user.displayName || "",
      email: user.email || "",
      provider: "google",
      createdAt: serverTimestamp(),
    });
  }
  return user;
}

/** Sign the current user out. */
export async function logOut() {
  await signOut(auth);
}

/** Subscribe to auth state. Fires immediately with the current user (or null). */
export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

/** The currently signed-in user, or null. */
export function currentUser() {
  return auth.currentUser;
}

/** Read a user's profile document from Firestore. */
export async function getProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

/** Update the signed-in user's display name (on the account + the profile doc). */
export async function setDisplayName(displayName) {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in");
  await updateProfile(user, { displayName: displayName });
  await setDoc(doc(db, "users", user.uid), { displayName: displayName }, { merge: true });
}

/* ---------- Child profiles (parental controls) ----------
   Stored as an array on the parent's user document, so they are
   covered by the same security rule as the rest of the profile.
   WolfOS reads users/{uid}.children to create a restricted,
   safe-usage account for each child. */

const CHILD_LEVELS = {
  young: {
    label: "Young child (under 8)",
    limits: "Kid-safe apps only · Strict content filter · Web off · No installs",
  },
  child: {
    label: "Child (8–12)",
    limits: "Curated apps · Content filter on · Supervised browsing · No installs",
  },
  teen: {
    label: "Teen (13–17)",
    limits: "Most apps · Content filter on · Daily time limits",
  },
};

/** The available child access levels (label + what each one limits). */
export function childLevels() {
  return CHILD_LEVELS;
}

/** Add a child profile to the signed-in parent's account. */
export async function addChildProfile(uid, child) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  const data = snap.exists() ? snap.data() : {};
  const children = Array.isArray(data.children) ? data.children.slice() : [];

  const level = CHILD_LEVELS[child.ageGroup] ? child.ageGroup : "child";
  const entry = {
    id: "child_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: (child.name || "").toString().trim().slice(0, 40),
    ageGroup: level,
    createdAt: new Date().toISOString(), // serverTimestamp() can't go inside arrays
  };
  children.push(entry);

  await setDoc(ref, { children: children }, { merge: true });
  return entry;
}

/** Remove a child profile (by id) from the parent's account. */
export async function removeChildProfile(uid, childId) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  const data = snap.exists() ? snap.data() : {};
  const children = (Array.isArray(data.children) ? data.children : []).filter(
    (c) => c && c.id !== childId
  );
  await setDoc(ref, { children: children }, { merge: true });
  return children;
}

/* ============================================
   ACCESS CODES  (the WolfOS license system)

   Firestore layout:
     users/{uid}    → { uid, displayName, email, createdAt, accessCode?,
                        edition?, children? }
     codes/{code}   → { code, used, edition, source, createdAt, uid?, email? }

   A code is "registered" the moment its codes/{code} document exists
   with used:false — that's what WolfOS checks on first boot, so a code
   created here works automatically when typed in. WolfOS flips used to
   true once the code has been redeemed.
============================================ */

// No ambiguous characters (no 0/O, 1/I) so codes are easy to type.
const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const RAW_LENGTH = 12; // 12 random characters, shown as XXXX-XXXX-XXXX

/** Format 12 raw characters as XXXX-XXXX-XXXX. */
function formatCode(raw) {
  return raw.slice(0, 4) + "-" + raw.slice(4, 8) + "-" + raw.slice(8, 12);
}

/**
 * Normalise any user input to the canonical XXXX-XXXX-XXXX form.
 * Accepts the code with or without dashes, spaces, or lower case.
 * A leading "WOLF" (from older codes) is stripped if present.
 * Returns null if it isn't 12 valid characters.
 */
export function normalizeCode(raw) {
  let cleaned = (raw || "").toString().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length === 16 && cleaned.startsWith("WOLF")) {
    cleaned = cleaned.slice(4);
  }
  if (cleaned.length !== RAW_LENGTH) return null;
  return formatCode(cleaned);
}

/** Generate a random access code formatted as XXXX-XXXX-XXXX. */
export function generateCode() {
  let raw = "";
  const max = CHARSET.length;
  if (window.crypto && window.crypto.getRandomValues) {
    const buf = new Uint32Array(RAW_LENGTH);
    window.crypto.getRandomValues(buf);
    for (let i = 0; i < RAW_LENGTH; i++) raw += CHARSET[buf[i] % max];
  } else {
    for (let i = 0; i < RAW_LENGTH; i++) {
      raw += CHARSET[Math.floor(Math.random() * max)];
    }
  }
  return formatCode(raw);
}

/**
 * Create a brand-new WolfOS access code and register it in Firestore.
 * The document id IS the code, so it is guaranteed unique.
 * If meta.uid is given, the code is linked to that account (and written
 * onto the user's profile as users/{uid}.accessCode).
 * Returns the code string.
 */
export async function createAccessCode(meta = {}) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateCode();
    const ref = doc(db, "licenses", code);
    const existing = await getDoc(ref);
    if (existing.exists()) continue; // astronomically rare — retry

    const data = {
      code: code,
      status: "active",
      edition: meta.edition || "Core",
      version: meta.version || "1.2",
      activated: false,
      source: "website",
      createdAt: serverTimestamp(),
    };
    if (meta.uid) {
      data.uid = meta.uid;
      data.email = meta.email || "";
    }
    await setDoc(ref, data);

    // Link the code onto the user's profile so it follows the account.
    if (meta.uid) {
      await setDoc(
        doc(db, "users", meta.uid),
        { accessCode: code, edition: data.edition },
        { merge: true }
      );
    }
    return code;
  }
  throw new Error("Could not generate a unique access code");
}

/**
 * Verify an access code. This is what WolfOS calls on first boot,
 * and what the "check a code" box on the site uses.
 * Returns { valid: boolean, reason?: string, data?: object }.
 */
export async function verifyAccessCode(rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) return { valid: false, reason: "format" };

  const snap = await getDoc(doc(db, "licenses", code));
  if (!snap.exists()) return { valid: false, reason: "not_found" };

  const data = snap.data();
  if (data.status !== "active") return { valid: false, reason: "inactive" };
  return { valid: true, data };
}

/**
 * Mark a code as activated (WolfOS calls this once, on first successful
 * boot). Included so the access-code lifecycle is complete.
 */
export async function activateAccessCode(rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) throw new Error("Invalid access code format");
  await updateDoc(doc(db, "licenses", code), {
    activated: true,
    activatedAt: serverTimestamp(),
  });
}
