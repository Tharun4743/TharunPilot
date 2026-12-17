---
name: aiml
description: Machine Learning, Deep Learning, RAG, and LLM engineering workflow (PyTorch, scikit-learn, HuggingFace, evaluation, data pipelines).
---

# AI / ML Engineering Skill

When working on Machine Learning, Deep Learning, or LLM/RAG projects:
1. **Data & Leakage Check:** Verify train/val/test splits, schema, missing values, class balance, and ensure zero data leakage before training.
2. **Reproducibility:** Set explicit random seeds, log hyperparameters, and separate config from model/training code.
3. **Baseline First:** Start with a simple, fast baseline and measure a clear metric (F1, RMSE, accuracy, latency, or eval pass rate) before scaling complexity.
4. **Vectorization & GPU:** Prefer vectorized NumPy/PyTorch ops, proper `torch.no_grad()` / `eval()` during inference, and batched data loading.
5. **Verification:** Run a quick smoke test on 1 batch and report exact metrics after every change.
