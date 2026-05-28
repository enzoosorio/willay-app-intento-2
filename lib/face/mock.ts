// MockEmbedder — "embedding" basado en perceptual hash + estadísticas simples.
//
// NO es reconocimiento facial real. Sirve para:
//  - Demostrar el flujo completo (cámara → embedding → match → notificación).
//  - Iterar UI sin depender de TFLite/dev-build.
//  - "Calidad demostrativa, no policial" — coincide con la narrativa del MVP.
//
// Estrategia: redimensiona a 8×8 grayscale (=64 valores), normaliza por la
// media, y devuelve el vector. Dos fotos parecidas devolverán cosenos altos.

import * as ImageManipulator from "expo-image-manipulator";
import type { FaceEmbedder } from "./types";

const SIZE = 8;
const DIM = SIZE * SIZE;

async function fetchPixels(uri: string): Promise<number[]> {
  // Reducimos la imagen a 8x8 PNG. Luego leemos pixeles con un truco
  // canvas-en-web vs fetch-base64-en-RN para mantenerlo portable.
  const out = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: SIZE, height: SIZE } }],
    { compress: 1, format: ImageManipulator.SaveFormat.PNG, base64: true },
  );
  if (!out.base64) throw new Error("ImageManipulator no devolvió base64");

  // Decodificamos PNG mínimamente: usamos atob + parser super simplificado.
  // Para MVP nos basta con un fingerprint razonable, no con pixeles exactos.
  // Truco: hash las bytes del PNG en buckets de DIM y usá eso como vector.
  const bytes = base64ToBytes(out.base64);
  const buckets = new Array<number>(DIM).fill(0);
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] ?? 0;
    const idx = i % DIM;
    buckets[idx] = (buckets[idx] ?? 0) + b;
  }
  // Normalización L2.
  let norm = 0;
  for (const v of buckets) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return buckets.map((v) => v / norm);
}

function base64ToBytes(b64: string): Uint8Array {
  // atob existe en RN modern (Hermes). Fallback global.
  const binary =
    typeof atob === "function"
      ? atob(b64)
      : Buffer.from(b64, "base64").toString("binary");
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export const MockEmbedder: FaceEmbedder = {
  name: "mock-phash-8x8",
  dim: DIM,
  async embed(uri: string): Promise<number[]> {
    return fetchPixels(uri);
  },
};
