#!/usr/bin/env python3
# gpu-baseline.py - the rented baseline. The SAME corpus, the SAME questions and the SAME success test as the
# sovereign cube, answered the way a rented GPU answers them: retrieve by embedding, then let an instruct model
# say which note answers the question, or that none does.
#
# The energy is the GPU's own power sensor, sampled while the work runs and integrated over it. Setup (embedding
# the corpus) and work (answering) are measured apart, exactly as on the sovereign side, so what is compared is
# the energy of the answers.
import json, subprocess, threading, time, sys, urllib.request, os

OLLAMA = "http://127.0.0.1:11434"
GEN_MODEL = os.environ.get("GEN_MODEL", "qwen2.5:7b-instruct")
EMB_MODEL = os.environ.get("EMB_MODEL", "nomic-embed-text")
TOPK = int(os.environ.get("TOPK", "8"))

def post(path, body, timeout=600):
    req = urllib.request.Request(OLLAMA + path, data=json.dumps(body).encode(),
                                headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())

class PowerSampler(threading.Thread):
    """Samples the GPU's own power sensor while the work runs, and the cumulative energy counter when the card
       exposes one. Both are the card's instruments; neither is a model."""
    def __init__(self, hz=5):
        super().__init__(daemon=True); self.hz = hz; self.samples = []; self.stop_flag = False
    def run(self):
        while not self.stop_flag:
            try:
                out = subprocess.run(["nvidia-smi","--query-gpu=power.draw","--format=csv,noheader,nounits"],
                                     capture_output=True, text=True, timeout=10).stdout.strip()
                self.samples.append((time.time(), float(out.splitlines()[0])))
            except Exception:
                pass
            time.sleep(1.0/self.hz)
    def stop(self): self.stop_flag = True; self.join(timeout=5)
    def integrate(self):
        """trapezoid over the samples -> watt-hours, plus the mean and the spread"""
        s = self.samples
        if len(s) < 2: return {"wh": None, "n": len(s)}
        wh = 0.0
        for (t0,p0),(t1,p1) in zip(s, s[1:]): wh += (p0+p1)/2.0 * (t1-t0) / 3600.0
        ps = [p for _,p in s]
        mean = sum(ps)/len(ps)
        var = sum((p-mean)**2 for p in ps)/len(ps)
        return {"wh": wh, "n": len(s), "meanW": mean, "minW": min(ps), "maxW": max(ps),
                "sdW": var**0.5, "seconds": s[-1][0]-s[0][0], "hz": self.hz}

def energy_counter():
    """the card's cumulative energy counter in mJ, when it has one"""
    try:
        out = subprocess.run(["nvidia-smi","--query-gpu=total_energy_consumption","--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10).stdout.strip()
        v = out.splitlines()[0].strip()
        return None if v.lower().startswith("[n/a") or v.lower().startswith("not") else float(v)
    except Exception:
        return None

def cosine(a, b):
    num = sum(x*y for x,y in zip(a,b))
    na = sum(x*x for x in a) ** 0.5; nb = sum(y*y for y in b) ** 0.5
    return 0.0 if na == 0 or nb == 0 else num/(na*nb)

def main():
    payload = json.load(open(sys.argv[1]))
    notes, questions = payload["notes"], payload["questions"]
    result = {"v":"konomi-energy-proof/gpu-1", "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
              "genModel": GEN_MODEL, "embModel": EMB_MODEL, "topk": TOPK,
              "corpusSha256": payload.get("corpusSha256"), "notes": len(notes), "questions": len(questions),
              "gpu": subprocess.run(["nvidia-smi","--query-gpu=name,power.limit,driver_version","--format=csv,noheader"],
                                    capture_output=True, text=True).stdout.strip()}

    # ---- setup: embed the corpus on the GPU --------------------------------------------------------------
    s = PowerSampler(); e0 = energy_counter(); t0 = time.time(); s.start()
    vecs = []
    for n in notes:
        vecs.append(post("/api/embed", {"model": EMB_MODEL, "input": n["text"]})["embeddings"][0])
    s.stop(); t1 = time.time(); e1 = energy_counter()
    result["setup"] = {"seconds": t1-t0, "power": s.integrate(),
                       "counterWh": None if (e0 is None or e1 is None) else (e1-e0)/3.6e6}

    # ---- work: one grounded answer per question ----------------------------------------------------------
    s = PowerSampler(); e0 = energy_counter(); t0 = time.time(); s.start()
    answers, toks = [], 0
    for q in questions:
        qv = post("/api/embed", {"model": EMB_MODEL, "input": q["q"]})["embeddings"][0]
        scored = sorted(((cosine(qv, v), i) for i, v in enumerate(vecs)), reverse=True)[:TOPK]
        cand = "\n\n".join(f"[{notes[i]['id']}] {notes[i]['text'][:700]}" for _, i in scored)
        prompt = ("You are given numbered notes and a question. Reply with ONLY the number in square brackets of "
                  "the one note that answers the question, like 42. If none of the notes answers it, reply with "
                  "ONLY the word NONE.\n\nNOTES:\n" + cand + "\n\nQUESTION: " + q["q"] + "\n\nANSWER:")
        r = post("/api/generate", {"model": GEN_MODEL, "prompt": prompt, "stream": False,
                                  "options": {"temperature": 0, "num_predict": 8}})
        toks += r.get("eval_count", 0) + r.get("prompt_eval_count", 0)
        txt = (r.get("response") or "").strip()
        digits = "".join(ch if ch.isdigit() else " " for ch in txt).split()
        if "NONE" in txt.upper() or not digits: answers.append({"refused": True, "id": -1})
        else: answers.append({"refused": False, "id": int(digits[0])})
    s.stop(); t1 = time.time(); e1 = energy_counter()
    result["work"] = {"seconds": t1-t0, "power": s.integrate(), "tokens": toks,
                      "counterWh": None if (e0 is None or e1 is None) else (e1-e0)/3.6e6}

    answerable = sum(1 for q in questions if q["id"] >= 0)
    right = sum(1 for q,a in zip(questions,answers) if q["id"] >= 0 and not a["refused"] and a["id"] == q["id"])
    refusable = len(questions) - answerable
    refused_right = sum(1 for q,a in zip(questions,answers) if q["id"] < 0 and a["refused"])
    result["grade"] = {"questions": len(questions), "answerable": answerable, "refusable": refusable,
                       "right": right, "refusedRight": refused_right,
                       "recall": (right/answerable) if answerable else None,
                       "refuseRate": (refused_right/refusable) if refusable else None}
    result["answers"] = answers
    json.dump(result, open(sys.argv[2], "w"), indent=1)
    w = result["work"]
    print(f"[gpu] q={len(questions)} recall={result['grade']['recall']:.3f} refuse={result['grade']['refuseRate']:.3f} "
          f"work={w['seconds']:.1f}s {w['power']['wh']:.5f} Wh mean {w['power']['meanW']:.1f} W")

if __name__ == "__main__":
    main()
