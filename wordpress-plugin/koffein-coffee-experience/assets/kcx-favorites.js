(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.KCXFavorites = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var STORAGE_KEY = "kcx:favorites:v1";
  var MAX_FAVORITES = 100;

  function validId(value) {
    return typeof value === "string" &&
      /^[a-z0-9][a-z0-9_-]{0,79}$/i.test(value.trim());
  }

  function cleanIds(values) {
    if (!Array.isArray(values)) return [];
    var seen = new Set();
    var result = [];
    values.forEach(function (value) {
      if (!validId(value)) return;
      var id = value.trim();
      if (seen.has(id)) return;
      seen.add(id);
      if (result.length < MAX_FAVORITES) result.push(id);
    });
    return result;
  }

  function create(storage) {
    var ids = [];
    var persistent = false;

    if (storage && typeof storage.getItem === "function") {
      try {
        var saved = storage.getItem(STORAGE_KEY);
        ids = cleanIds(saved ? JSON.parse(saved) : []);
        persistent = true;
      } catch (error) {
        ids = [];
        persistent = false;
      }
    }

    function persist() {
      if (!storage || typeof storage.setItem !== "function") {
        persistent = false;
        return false;
      }
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(ids));
        persistent = true;
        return true;
      } catch (error) {
        persistent = false;
        return false;
      }
    }

    return Object.freeze({
      getAll: function () { return ids.slice(); },
      count: function () { return ids.length; },
      has: function (id) {
        return validId(id) && ids.indexOf(id.trim()) >= 0;
      },
      isPersistent: function () { return persistent; },
      toggle: function (id) {
        if (!validId(id)) {
          return { saved: false, valid: false, persistent: persistent, ids: ids.slice() };
        }
        var normalised = id.trim();
        var index = ids.indexOf(normalised);
        var saved = index < 0;
        if (saved && ids.length >= MAX_FAVORITES) {
          return {
            saved: false,
            valid: true,
            limitReached: true,
            persistent: persistent,
            ids: ids.slice()
          };
        }
        if (saved) {
          ids.push(normalised);
        } else {
          ids.splice(index, 1);
        }
        var stored = persist();
        return {
          saved: saved,
          valid: true,
          limitReached: false,
          persistent: stored,
          ids: ids.slice()
        };
      },
      clear: function () {
        ids = [];
        var stored = persist();
        return { persistent: stored, ids: [] };
      }
    });
  }

  return Object.freeze({
    STORAGE_KEY: STORAGE_KEY,
    MAX_FAVORITES: MAX_FAVORITES,
    create: create,
    cleanIds: cleanIds
  });
});
