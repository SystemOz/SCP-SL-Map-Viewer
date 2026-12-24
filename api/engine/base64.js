// Lee base64 tanto en Node como en el navegador.
export const decodeBase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
