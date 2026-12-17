const { pipeline, env, RawImage } = await import("/root/.claude/skill-packs/gstack/node_modules/@huggingface/transformers/dist/transformers.node.mjs");
env.localModelPath = "/mnt/HC_Volume_107474272/openclaw/jobs-scratch/intro-walk-in-2026-11-11/models/"; env.allowRemoteModels = false;
const est = await pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { dtype: "fp32" });
est.processor.image_processor.size = { height: 518, width: 910 };
const R = "/home/openclaw/jobs-scratch/restaurant-/";
for (const f of process.argv.slice(2)) {
  const t = Date.now(); const out = await est(await RawImage.read(R + f));
  await out.depth.save("depth/" + f.split("/").pop().replace(".webp", ".png"));
  console.log(f, out.depth.width, out.depth.height, (Date.now() - t) + "ms");
}
