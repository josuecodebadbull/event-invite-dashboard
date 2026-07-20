// Importar las funciones que necesitamos de los SDKs
import { initializeApp } from "firebase/app";
import { initializeFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions";

const firebaseConfig = {
  apiKey: "AIzaSyCkcbxIPOBqgcV41iTlMbz2iSkmoTzkA5w",
  authDomain: "event-invite-ai.firebaseapp.com",
  projectId: "event-invite-ai",
  storageBucket: "event-invite-ai.firebasestorage.app",
  messagingSenderId: "401767520063",
  appId: "1:401767520063:web:0400b7100c62cf8c5f258a",
  measurementId: "G-LEN8XPH50S"
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);

// Exportar las instancias para usarlas en toda la app
// ignoreUndefinedProperties evita que addDoc/setDoc fallen cuando un campo
// opcional (ej. email) llega como `undefined` en vez de omitirse del objeto.
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
export const auth = getAuth(app);
export const storage = getStorage(app);
export const functions = getFunctions(app, "us-central1");
