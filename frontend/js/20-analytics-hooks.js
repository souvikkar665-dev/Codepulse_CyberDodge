/* 20-analytics-hooks.js — Reserved local measurement hooks (no external network calls) */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  const eventLog = [];

  app.modules.analyticsHooks = {
    track(eventName, payload) {
      const entry = {
        event: eventName,
        payload: payload || {},
        timestamp: new Date().toISOString()
      };
      eventLog.push(entry);
      if (eventLog.length > 60) eventLog.shift();
      win.dispatchEvent(new CustomEvent("synthopsis:track", { detail: entry }));
    },
    getLog() {
      return eventLog.slice();
    },
    init() {
      this.track("app_ready", { path: win.location.pathname });
    }
  };
})(window);
