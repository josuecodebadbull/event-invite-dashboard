// Importar las funciones que necesitamos de los SDKs
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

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
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
