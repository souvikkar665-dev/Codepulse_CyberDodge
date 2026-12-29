/* 10-signal-readout.js — Updates live readout metrics and waveform profiles for Signals */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  const SIGNAL_PROFILES = {
    "sig-01": {
      label: "LEXICAL PARSING",
      freq: "42.6 HZ",
      latency: "14 MS",
      coherence: "96.4%",
      paths: {
        baseline: "M0,44 L36,44 L48,20 L60,68 L72,30 L84,54 L96,44 L156,44 L168,16 L180,72 L192,38 L208,44 L280,44 L292,28 L304,60 L320,44 L400,44",
        dense: "M0,44 L18,18 L34,68 L50,24 L66,64 L82,14 L98,74 L114,26 L130,60 L146,20 L162,70 L178,18 L194,66 L210,24 L226,64 L242,14 L258,72 L274,28 L290,62 L306,20 L322,68 L338,16 L354,66 L370,30 L386,58 L400,44",
        sparse: "M0,44 L80,44 L96,26 L112,44 L220,44 L236,64 L252,44 L340,44 L356,34 L372,44 L400,44"
      }
    },
    "sig-02": {
      label: "ATTENTION MAPPING",
      freq: "28.4 HZ",
      latency: "09 MS",
      coherence: "91.8%",
      paths: {
        baseline: "M0,62 Q40,10 80,62 T160,62 T240,62 T320,62 T400,62",
        dense: "M0,58 Q20,12 40,58 T80,58 T120,58 T160,58 T200,58 T240,58 T280,58 T320,58 T360,58 T400,58",
        sparse: "M0,60 Q100,8 200,60 T400,60"
      }
    },
    "sig-03": {
      label: "SEMANTIC RECOMBINATION",
      freq: "61.2 HZ",
      latency: "21 MS",
      coherence: "94.1%",
      paths: {
        baseline: "M0,64 L40,64 L40,22 L100,22 L100,64 L148,64 L148,38 L210,38 L210,16 L260,16 L260,64 L320,64 L320,30 L400,30",
        dense: "M0,64 L20,64 L20,18 L48,18 L48,54 L76,54 L76,14 L108,14 L108,68 L140,68 L140,26 L176,26 L176,56 L212,56 L212,12 L248,12 L248,64 L288,64 L288,22 L332,22 L332,58 L372,58 L372,20 L400,20",
        sparse: "M0,60 L120,60 L120,24 L260,24 L260,60 L400,60"
      }
    },
    "sig-04": {
      label: "MEMORY ARCHIVING",
      freq: "12.0 HZ",
      latency: "06 MS",
      coherence: "99.2%",
      paths: {
        baseline: "M0,52 L60,50 L120,42 L180,46 L240,28 L300,32 L360,20 L400,22",
        dense: "M0,68 L32,62 L64,54 L96,58 L128,44 L160,48 L192,34 L224,38 L256,26 L288,30 L320,18 L352,22 L384,12 L400,14",
        sparse: "M0,56 L160,56 L240,26 L400,26"
      }
    }
  };

  function sync(signalId) {
    const profile = SIGNAL_PROFILES[signalId];
    if (!profile) return;

    const labelEl = document.querySelector("[data-readout-active]");
    const freqEl = document.querySelector("[data-readout-freq]");
    const latencyEl = document.querySelector("[data-readout-latency]");
    const coherenceEl = document.querySelector("[data-readout-coherence]");

    if (labelEl) labelEl.textContent = profile.label;
    if (freqEl) freqEl.textContent = profile.freq;
    if (latencyEl) latencyEl.textContent = profile.latency;
    if (coherenceEl) coherenceEl.textContent = profile.coherence;
  }

  function setMode(signalId, mode) {
    const profile = SIGNAL_PROFILES[signalId];
    if (!profile) return;
    const mod = document.querySelector(`[data-signal-module="${signalId}"]`);
    if (!mod) return;
    const pathEl = mod.querySelector("[data-signal-path]");
    if (pathEl && profile.paths[mode]) {
      pathEl.setAttribute("d", profile.paths[mode]);
    }
  }

  app.modules.signalReadout = {
    sync,
    setMode,
    init() {
      const active = app.state.activeSignalId || "sig-01";
      sync(active);
    }
  };
})(window);
