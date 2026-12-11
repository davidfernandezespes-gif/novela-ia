// tests/model-scoring.test.mjs — V500
// Comprueba scoreForWriting (vive en index.html, no en src/) extrayendo
// la función tal cual del index.html generado y evaluándola: con la
// configuración de David, google/gemma-4-12b-qat debe quedar primera,
// por encima del Nemotron 253B Q3 (último recurso) y del Llama 3.1 8B.
// Uso: node --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html = readFileSync(path.join(root, "index.html"), "utf-8");
const m = html.match(/function scoreForWriting\(m\) \{([\s\S]*?)\n\}/);
assert.ok(m, "scoreForWriting no encontrada en index.html");
// eslint-disable-next-line no-new-func
const scoreForWriting = new Function("m", m[1]);

// Modelos de David (LM Studio, http://localhost:1234/v1, CORS activado).
const gemma = { id: "google/gemma-4-12b-qat", quant: "Q4_0", state: "loaded" };
const nemotron = { id: "llama-3-1-nemotron-ultra-253b-v1", quant: "Q3_K_L", state: "loaded" };
const llama8 = { id: "meta-llama/Meta-Llama-3.1-8B-Instruct", quant: "Q4_K_M", state: "loaded" };
const qwen7 = { id: "qwen/qwen2.5-7b-instruct", quant: "Q4_K_M", state: "loaded" };

test("Gemma 4 12B QAT es la primera (cargada)", () => {
  const s = {
    gemma: scoreForWriting(gemma),
    nemotron: scoreForWriting(nemotron),
    llama8: scoreForWriting(llama8),
    qwen7: scoreForWriting(qwen7),
  };
  assert.ok(s.gemma > s.llama8, `Gemma (${s.gemma}) debe superar a Llama 8B (${s.llama8})`);
  assert.ok(s.gemma > s.nemotron, `Gemma (${s.gemma}) debe superar a Nemotron (${s.nemotron})`);
  assert.ok(s.llama8 > s.nemotron, `Llama 8B (${s.llama8}) debe superar a Nemotron (${s.nemotron})`);
  assert.ok(s.nemotron < 10, `Nemotron cargado debe quedar como último recurso (<10), fue ${s.nemotron}`);
});

test("Gemma 4 12B QAT es la primera también sin cargar", () => {
  const sinCargar = (x) => ({ ...x, state: "unloaded" });
  assert.ok(scoreForWriting(sinCargar(gemma)) > scoreForWriting(sinCargar(nemotron)));
  assert.ok(scoreForWriting(sinCargar(gemma)) > scoreForWriting(sinCargar(llama8)));
});

test("el tamaño solo suma hasta 12B: un 70B no gana a un 12B", () => {
  const grande = { id: "meta-llama/Meta-Llama-3.1-70B-Instruct", quant: "Q4_K_M", state: "loaded" };
  assert.ok(scoreForWriting(grande) < scoreForWriting(gemma),
    `70B (${scoreForWriting(grande)}) no debe superar a Gemma 12B (${scoreForWriting(gemma)})`);
});

test("embeddings y código siguen descartados", () => {
  assert.ok(scoreForWriting({ id: "nomic-embed-text", quant: "", state: "loaded" }) < -500);
  assert.ok(scoreForWriting({ id: "qwen2.5-coder-7b", quant: "Q4_K_M", state: "loaded" }) < 0);
});
