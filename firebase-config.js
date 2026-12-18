// Firebase web app settings (public client identifiers; no service-account keys).
export const firebaseConfig = {
  apiKey: "AIzaSyCmECfUrxgHmY-uJgAgY8QksfzDAAE7VVg",
  authDomain: "petfoster-4be7b.firebaseapp.com",
  projectId: "petfoster-4be7b",
  storageBucket: "petfoster-4be7b.firebasestorage.app",
  messagingSenderId: "195127056665",
  appId: "1:195127056665:web:e518e0950f8efb7e6ccd88",
  measurementId: "G-EP8EW1VW6X"
};

export const firebaseEnabled = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.storageBucket && firebaseConfig.appId);
