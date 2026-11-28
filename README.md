# VaaniCAD

Voice-first 3D Architecture & Structural Engineering CAD studio supporting English, 22 Scheduled Indian Languages, regional dialects (Hinglish, Benglish, Tanglish, Bhojpuri), real-time structural & solar engineering audits, and `.GLB` / `.OBJ` CAD export.

## Running Locally (Zero-Key GitHub Clone Ready)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. VaaniCAD uses a 3-tier AI cascade so cloned setups always work immediately:

1. **Primary — Gemini Multimodal (`GEMINI_API_KEY`)**: Set `GEMINI_API_KEY` in `.env` for native multimodal audio understanding (regional dialects + noisy rooms), generative CAD delta edits, and regional Gemini TTS voices.
2. **Local LLM Backup — Ollama (`http://127.0.0.1:11434`)**: If `GEMINI_API_KEY` is omitted, `src/lib/localLlmService.ts` automatically detects a running local Ollama instance (e.g., `ollama pull qwen2.5:7b` or `llama3.2`) and executes targeted 3D delta operations locally. Override host/model optionally via `OLLAMA_BASE_URL` and `OLLAMA_MODEL`.
3. **Zero-Dependency Backup — Built-in Local Spatial CAD Engine**: If neither Gemini nor Ollama is available, VaaniCAD automatically uses `src/lib/localCadEngine.ts` (English + Hinglish/vernacular architectural & structural parser + browser speech synthesis) with zero API keys or external downloads required.
