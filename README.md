# VaaniCAD

Voice-first 3D Architecture & Structural Engineering CAD studio supporting English, 22 Scheduled Indian Languages, regional dialects (Hinglish, Benglish, Tanglish, Bhojpuri), real-time structural & solar engineering audits (for prototypes, though the final scope is expansive), and `.GLB` / `.OBJ` CAD export.

Open `http://localhost:3000`. VaaniCAD uses a 3-tier AI cascade so cloned setups always work immediately:

1. **Primary — Gemini Multimodal (`GEMINI_API_KEY`)**: Set `GEMINI_API_KEY` in `.env` for native multimodal audio understanding (regional dialects + noisy rooms), generative CAD delta edits, and regional Gemini TTS voices.
2. **Local LLM Backup — Ollama (`http://127.0.0.1:11434`)**: If `GEMINI_API_KEY` is omitted, `src/lib/localLlmService.ts` automatically detects a running local Ollama instance (e.g., `ollama pull qwen2.5:7b` or `llama3.2`) and executes targeted 3D delta operations locally. Override host/model optionally via `OLLAMA_BASE_URL` and `OLLAMA_MODEL`.
3. **Zero-Dependency Backup — Built-in Local Spatial CAD Engine**: If neither Gemini nor Ollama is available, VaaniCAD automatically uses `src/lib/localCadEngine.ts` (English + Hinglish/vernacular architectural & structural parser + browser speech synthesis) with zero API keys or external downloads required.

This platform has been made to reduce cognitive load and frustration experienced by the learners of CAD who belong to ITIs, gov vocational courses, are neurodiverse, are from tier-2 or tier-3 colleges or are general learners that face the problem of learning due ot text-heavy, typing-heavy, non-intuitive, slow CAD tools. Our prototype here does not claim to replace these tools overnight but rather to attract the learning market that in itself is vast and, by upgrading with the right funding and time, make it a real competitive CAD tool. Currently, this platform is also fit for working professionals who often lose their ideas due to the slow working of traditional CAD. 
