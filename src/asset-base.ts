/** Where Tilawa's v2 files come from: the models, their reference and the ONNX runtime, in Tilawa's own layout
 * (`models/<id>/<version>/model.onnx`, `reference/ref-v3.json`, `runtime/ort/<version>/`).
 *
 * Tilawati's own copy, in the Cloudflare R2 bucket `tilawati-models`: on 2026-12-04 tilawa.dev began cutting model
 * downloads short, so no phone without a saved copy could recite. The files are Tilawa's, unchanged (the models from
 * its GitHub release `models-v2`, CC BY 4.0; the runtime is onnxruntime-web, MIT), and the engine checks each one's
 * size and sha256 before using it. A build can point elsewhere with VITE_TILAWA_ASSET_BASE. */
export const DEFAULT_ASSET_BASE = "https://pub-e39c6f4b72b441ce96fed85c7bce4293.r2.dev/v2/";
