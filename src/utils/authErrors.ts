/**
 * Traduce los códigos de error de Firebase Auth a mensajes en español,
 * sin filtrar detalles internos al usuario final.
 */
export function getAuthErrorMessage(error: unknown): string {
  const code = extractErrorCode(error);

  switch (code) {
    case 'auth/invalid-email':
      return 'El correo electrónico no es válido.';
    case 'auth/user-disabled':
      return 'Esta cuenta ha sido deshabilitada. Contacta a soporte.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      // No especificamos cuál de los dos falló (correo o contraseña)
      // para no darle pistas a un atacante sobre qué correos existen.
      return 'Correo o contraseña incorrectos.';
    case 'auth/email-already-in-use':
      return 'Ya existe una cuenta registrada con este correo.';
    case 'auth/weak-password':
      return 'La contraseña es demasiado débil. Usa al menos 8 caracteres.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.';
    case 'auth/network-request-failed':
      return 'Error de red. Verifica tu conexión e inténtalo de nuevo.';
    case 'auth/popup-closed-by-user':
      return 'Cerraste la ventana antes de completar el inicio de sesión.';
    case 'auth/requires-recent-login':
      return 'Esta acción requiere que inicies sesión nuevamente por seguridad.';
    default:
      return 'Ocurrió un error inesperado. Intenta nuevamente.';
  }
}

function extractErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return undefined;
}

/**
 * Valida la fortaleza mínima de una contraseña en el cliente.
 * Firebase igual aplica sus propias reglas en el servidor.
 */
export function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return 'La contraseña debe tener al menos 8 caracteres.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'La contraseña debe incluir letras y números.';
  }
  return null;
}
