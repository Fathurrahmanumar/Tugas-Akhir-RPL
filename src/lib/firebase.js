import { initializeApp, getApps, getApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: "AIzaSyB0CzBGg8r5c5wpTwepQGJn5WPQAW6x72E",
  authDomain: "q---order-db.firebaseapp.com",
  databaseURL: "https://q---order-db-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "q---order-db",
  storageBucket: "q---order-db.firebasestorage.app",
  messagingSenderId: "799627732822",
  appId: "1:799627732822:web:11ad270e28e91cc32ed8f7",
  measurementId: "G-59BEW5Y8WE"
};

// Prevent duplicate initialization during hot reloads
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const db = getDatabase(app);

export { app, db };
