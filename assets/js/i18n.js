(() => {
  "use strict";

  const STORAGE_KEY = "teeteeporhouse-language";
  const LEGACY_KEYS = [
    "teeteepor-language"
  ];

  const ROOT = document.documentElement.dataset.siteRoot || "/";
  const LOCALE_DIRECTORY = "data/locales/";

  let registry = null;
  let dictionaries = {};
  let currentLanguage = "th";
  let fallbackLanguage = "th";
  let initialized = false;

  const makeURL = (path) => {
    return new URL(
      path,
      new URL(ROOT, window.location.origin)
    ).toString();
  };

  const getNestedValue = (object, path) => {
    if (!object || !path) return undefined;

    return path.split(".").reduce((value, key) => {
      return value && Object.prototype.hasOwnProperty.call(value, key)
        ? value[key]
        : undefined;
    }, object);
  };

  const getLanguageConfig = (code) => {
    return registry?.languages?.find(
      (language) => language.code === code
    );
  };

  const loadJSON = async (url) => {
    const response = await fetch(url, {
      cache: "no-cache"
    });

    if (!response.ok) {
      throw new Error(`Unable to load ${url}`);
    }

    return response.json();
  };

  const loadDictionary = async (code) => {
    if (dictionaries[code]) {
      return dictionaries[code];
    }

    const config = getLanguageConfig(code);

    if (!config) {
      throw new Error(`Unsupported language: ${code}`);
    }

    const dictionary = await loadJSON(
      makeURL(LOCALE_DIRECTORY + config.file)
    );

    dictionaries[code] = dictionary;

    return dictionary;
  };

  const translate = (key, fallback = "") => {
    const selected = getNestedValue(
      dictionaries[currentLanguage],
      key
    );

    if (
      selected !== undefined &&
      selected !== null &&
      selected !== ""
    ) {
      return selected;
    }

    const defaultValue = getNestedValue(
      dictionaries[fallbackLanguage],
      key
    );

    if (
      defaultValue !== undefined &&
      defaultValue !== null &&
      defaultValue !== ""
    ) {
      return defaultValue;
    }

    return fallback || key;
  };

  const translatePage = () => {
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      const key = element.dataset.i18n;
      const value = translate(key);

      if (value !== key) {
        element.textContent = value;
      }
    });

    document.querySelectorAll("[data-i18n-attr]").forEach((element) => {
      const rules = element.dataset.i18nAttr
        .split(";")
        .map((rule) => rule.trim())
        .filter(Boolean);

      rules.forEach((rule) => {
        const separator = rule.indexOf(":");

        if (separator < 0) return;

        const attribute = rule.slice(0, separator).trim();
        const key = rule.slice(separator + 1).trim();

        if (!attribute || !key) return;

        const value = translate(key);

        if (value !== key) {
          element.setAttribute(attribute, value);
        }
      });
    });

    document.querySelectorAll("[data-language-option]").forEach((button) => {
      const active = button.dataset.languageOption === currentLanguage;

      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    document.dispatchEvent(
      new CustomEvent("house:languagechange", {
        detail: {
          language: currentLanguage,
          locale: getLanguageConfig(currentLanguage)?.locale || currentLanguage
        }
      })
    );
  };

  const setLanguage = async (code) => {
    const config = getLanguageConfig(code);

    if (!config) {
      console.warn(`Language "${code}" is not registered.`);
      return false;
    }

    try {
      await loadDictionary(code);
    } catch (error) {
      console.error("Language loading failed:", error);
      return false;
    }

    currentLanguage = code;

    document.documentElement.lang = config.code;
    document.documentElement.dir = config.direction || "ltr";

    document.body.dataset.language = code;

    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch (error) {
      // The language selector still works without local storage.
    }

    translatePage();

    return true;
  };

  const getSavedLanguage = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (saved) return saved;

      for (const key of LEGACY_KEYS) {
        const legacy = localStorage.getItem(key);

        if (legacy) {
          localStorage.setItem(STORAGE_KEY, legacy);
          return legacy;
        }
      }
    } catch (error) {
      // Continue with the default language.
    }

    return fallbackLanguage;
  };

  const getAvailableLanguages = () => {
    return registry?.languages || [];
  };

  const getCurrentLanguage = () => currentLanguage;

  const getLocale = () => {
    return getLanguageConfig(currentLanguage)?.locale || currentLanguage;
  };

  const init = async () => {
    if (initialized) return;

    try {
      registry = await loadJSON(
        makeURL(LOCALE_DIRECTORY + "languages.json")
      );

      fallbackLanguage = registry.default || "th";

      await loadDictionary(fallbackLanguage);

      const savedLanguage = getSavedLanguage();
      const selectedLanguage = getLanguageConfig(savedLanguage)
        ? savedLanguage
        : fallbackLanguage;

      await setLanguage(selectedLanguage);

      initialized = true;

      document.dispatchEvent(
        new CustomEvent("house:i18nready")
      );
    } catch (error) {
      console.error("Internationalisation setup failed:", error);

      document.documentElement.lang = fallbackLanguage;
    }
  };

  window.HouseI18n = {
    init,
    setLanguage,
    t: translate,
    getCurrentLanguage,
    getAvailableLanguages,
    getLocale
  };

  document.addEventListener("DOMContentLoaded", init);
})();
